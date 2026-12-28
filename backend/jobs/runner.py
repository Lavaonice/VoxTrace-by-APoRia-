from __future__ import annotations

import json
import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from typing import Any, Callable

from backend.db.database import Database, utc_now_iso


def _new_job_id() -> str:
    return f"job-{uuid.uuid4().hex[:12]}"


class JobRunner:
    """
    Lightweight persisted task table + bounded executor.
    Transitions: queued -> processing -> succeeded | clarification | noop | deferred | failed | canceled.
    """

    def __init__(self, db: Database, max_workers: int = 2) -> None:
        self.db = db
        self._executor = ThreadPoolExecutor(max_workers=max_workers, thread_name_prefix="voxtrace-job")

    def enqueue(
        self,
        *,
        owner_id: str,
        profile_id: str,
        locale: str,
        role: str,
        model_id: str,
        expected_revision: int,
        idempotency_key: str,
        task_fn: Callable[[], dict[str, Any]],
        session_id: str | None = None,
        feedback_id: str | None = None,
        message_id: str | None = None,
        run_sync: bool = False,
    ) -> dict[str, Any]:
        now = utc_now_iso()
        with self.db.transaction() as conn:
            existing = conn.execute(
                "SELECT * FROM agent_jobs WHERE owner_id = ? AND idempotency_key = ?",
                (owner_id, idempotency_key),
            ).fetchone()
            if existing is not None:
                return self._format_row(existing)

            job_id = _new_job_id()
            conn.execute(
                """
                INSERT INTO agent_jobs (
                    job_id, owner_id, profile_id, locale, role, session_id,
                    feedback_id, message_id, model_id, expected_revision,
                    committed_revision, status, idempotency_key, result_json,
                    error_message, attempts, created_at, updated_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 'queued', ?, NULL, NULL, 0, ?, ?)
                """,
                (
                    job_id,
                    owner_id,
                    profile_id,
                    locale,
                    role,
                    session_id,
                    feedback_id,
                    message_id,
                    model_id,
                    expected_revision,
                    idempotency_key,
                    now,
                    now,
                ),
            )
            row = conn.execute(
                "SELECT * FROM agent_jobs WHERE job_id = ?", (job_id,)
            ).fetchone()

        if run_sync:
            self._execute(job_id, task_fn)
            return self.get_job(owner_id, job_id) or self._format_row(row)

        self._executor.submit(self._execute, job_id, task_fn)
        return self._format_row(row)

    def _execute(self, job_id: str, task_fn: Callable[[], dict[str, Any]]) -> None:
        now = utc_now_iso()
        with self.db.transaction() as conn:
            row = conn.execute(
                "SELECT status FROM agent_jobs WHERE job_id = ?", (job_id,)
            ).fetchone()
            if row is None or row["status"] == "canceled":
                return
            conn.execute(
                """
                UPDATE agent_jobs
                SET status = 'processing', attempts = attempts + 1, updated_at = ?
                WHERE job_id = ?
                """,
                (now, job_id),
            )

        try:
            outcome = task_fn()
            status = str(outcome.get("status", "succeeded"))
            if status not in (
                "succeeded",
                "clarification",
                "noop",
                "deferred",
                "failed",
                "canceled",
            ):
                status = "succeeded"
            committed_rev = outcome.get("committed_revision")
            err = outcome.get("error")
        except Exception as exc:
            outcome = {"status": "failed", "error": f"{type(exc).__name__}: {exc}"}
            status = "failed"
            committed_rev = None
            err = outcome["error"]

        done_at = utc_now_iso()
        with self.db.transaction() as conn:
            row = conn.execute(
                "SELECT status FROM agent_jobs WHERE job_id = ?", (job_id,)
            ).fetchone()
            # Never overwrite a cancellation issued while the job was running.
            if row is None or row["status"] == "canceled":
                return
            conn.execute(
                """
                UPDATE agent_jobs
                SET status = ?, committed_revision = ?, result_json = ?,
                    error_message = ?, updated_at = ?
                WHERE job_id = ?
                """,
                (
                    status,
                    committed_rev,
                    json.dumps(outcome, ensure_ascii=False),
                    err,
                    done_at,
                    job_id,
                ),
            )

    def get_job(self, owner_id: str, job_id: str) -> dict[str, Any] | None:
        with self.db.read() as conn:
            row = conn.execute(
                "SELECT * FROM agent_jobs WHERE job_id = ? AND owner_id = ?",
                (job_id, owner_id),
            ).fetchone()
        return self._format_row(row) if row else None

    @staticmethod
    def _format_row(row: Any) -> dict[str, Any]:
        item = dict(row)
        raw_res = item.pop("result_json", None)
        item["result"] = json.loads(raw_res) if raw_res else None
        return item

    def shutdown(self) -> None:
        self._executor.shutdown(wait=False)
