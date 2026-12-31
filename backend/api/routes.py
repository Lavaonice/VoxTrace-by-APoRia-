from __future__ import annotations

import json
import uuid
from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, Depends, File, Header, HTTPException, Query, Request, UploadFile, status
from starlette.concurrency import run_in_threadpool

from backend.agents.ama import run_assessment_memory_agent
from backend.agents.fl import generate_feedback
from backend.agents.pg import PassageGenerationError, generate_adaptive_passage
from backend.agents.uma import CoachLLMError, run_uma_coach_turn, run_user_memory_agent
from backend.api.auth import get_current_auth_user, get_current_owner
from backend.api.schemas import (
    CoachChatRequest,
    CompleteSessionRequest,
    ConsentRequest,
    FeedbackRequest,
    MemoryItemEditRequest,
    ModelConfigUpdateRequest,
    PassageGenerateRequest,
    ReplyRequest,
    SessionCreateRequest,
)
from backend.db.database import utc_now_iso
from backend.memory.service import NotFoundError, RevisionConflictError
from backend.speech.azure_adapter import AzureSpeechError
from backend.speech.locales import LOCALE_CAPABILITIES, list_locales_payload, resolve_passage
from backend.speech.normalizer import normalize_azure_result

router = APIRouter(prefix="/api/v1")


def _new_id(prefix: str) -> str:
    return f"{prefix}-{uuid.uuid4().hex[:12]}"


def _parse_as_of(value: str | None) -> datetime | None:
    if not value:
        return None
    try:
        dt = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=f"Invalid as_of timestamp: {value!r}",
        ) from exc
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _get_session_or_404(request: Request, owner_id: str, session_id: str) -> dict[str, Any]:
    with request.app.state.db.read() as conn:
        row = conn.execute(
            "SELECT * FROM sessions WHERE session_id = ? AND owner_id = ?",
            (session_id, owner_id),
        ).fetchone()
    if row is None:
        raise HTTPException(status_code=404, detail="Session not found.")
    return dict(row)


def _load_session_assessments(request: Request, owner_id: str, session_id: str) -> list[dict[str, Any]]:
    with request.app.state.db.read() as conn:
        rows = conn.execute(
            """
            SELECT normalized_json FROM assessments
            WHERE session_id = ? AND owner_id = ?
            ORDER BY attempt_order ASC
            """,
            (session_id, owner_id),
        ).fetchall()
    return [json.loads(r["normalized_json"]) for r in rows]


@router.get("/auth/me")
def get_auth_me(
    auth_user: dict[str, Any] = Depends(get_current_auth_user),
) -> dict[str, Any]:
    return auth_user


@router.get("/locales")
def get_locales() -> dict[str, Any]:
    return {"locales": list_locales_payload()}


@router.post("/passages/generate")
def create_adaptive_passage(
    body: PassageGenerateRequest,
    request: Request,
    owner_id: str = Depends(get_current_owner),
) -> dict[str, Any]:
    if body.locale not in LOCALE_CAPABILITIES:
        raise HTTPException(status_code=400, detail=f"Unsupported locale: {body.locale}")

    as_of = _parse_as_of(body.as_of)
    memory = request.app.state.memory
    profile = memory.ensure_learner_and_profile(owner_id, body.locale, body.difficulty)
    models = memory.get_model_config(owner_id)
    report = memory.build_compact_report(owner_id, body.locale, as_of=as_of)

    try:
        generated = generate_adaptive_passage(
            llm=request.app.state.llm,
            locale=body.locale,
            difficulty=body.difficulty,
            target_length_words=body.target_length_words,
            topic=body.topic,
            style=body.style,
            provider=models["pg_provider"],
            model_id=models["pg_model"],
            paid_fallback_model=request.app.state.settings.pg_paid_fallback_model,
            historical_report=report,
        )
    except PassageGenerationError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="LLM connection is not working.",
        ) from exc

    passage_id = _new_id("pg")
    now = utc_now_iso()
    with request.app.state.db.transaction() as conn:
        conn.execute(
            """
            INSERT INTO generated_passages (
                passage_id, owner_id, profile_id, locale, difficulty, text,
                meaning_en, target_features_json, based_on_revision,
                referenced_memory_ids_json, provider, model_id, used_fallback, created_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                passage_id,
                owner_id,
                profile["profile_id"],
                body.locale,
                body.difficulty,
                generated["text"],
                generated.get("meaning_en"),
                json.dumps(generated["target_features"], ensure_ascii=False),
                generated["based_on_revision"],
                json.dumps(generated["referenced_memory_ids"]),
                generated["provider"],
                generated["model_id"],
                1 if generated["used_fallback"] else 0,
                now,
            ),
        )

    return {"passage_id": passage_id, "created_at": now, **generated}


@router.post("/coach/chat")
def coach_chat(
    body: CoachChatRequest,
    request: Request,
    owner_id: str = Depends(get_current_owner),
) -> dict[str, Any]:
    if body.locale not in LOCALE_CAPABILITIES:
        raise HTTPException(status_code=400, detail=f"Unsupported locale: {body.locale}")

    as_of = _parse_as_of(body.as_of)
    memory = request.app.state.memory
    memory.ensure_learner_and_profile(owner_id, body.locale)
    models = memory.get_model_config(owner_id)
    message_id = _new_id("coach")

    try:
        result = run_uma_coach_turn(
            memory=memory,
            llm=request.app.state.llm,
            owner_id=owner_id,
            locale=body.locale,
            provider=models["uma_provider"],
            model_id=models["uma_model"],
            message_text=body.message.strip(),
            history=[t.model_dump() for t in body.history],
            message_id=message_id,
            feedback_id=body.feedback_id,
            as_of=as_of,
        )
    except CoachLLMError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="LLM connection is not working.",
        ) from exc

    return result


@router.post("/sessions", status_code=status.HTTP_201_CREATED)
def create_session(
    body: SessionCreateRequest,
    request: Request,
    owner_id: str = Depends(get_current_owner),
) -> dict[str, Any]:
    memory = request.app.state.memory
    profile = memory.ensure_learner_and_profile(owner_id, body.locale, body.level) if body.locale in LOCALE_CAPABILITIES else None

    if body.generated_passage_id:
        with request.app.state.db.read() as conn:
            gp = conn.execute(
                "SELECT * FROM generated_passages WHERE passage_id = ? AND owner_id = ?",
                (body.generated_passage_id, owner_id),
            ).fetchone()
        if gp is None:
            raise HTTPException(status_code=404, detail="Generated passage not found.")
        if gp["locale"] != body.locale:
            raise HTTPException(status_code=400, detail="Generated passage locale mismatch.")
        passage_payload = {
            "passage_id": gp["passage_id"],
            "version": 1,
            "level": gp["difficulty"],
            "text": gp["text"],
            "meaning_en": gp["meaning_en"],
            "anchor_group": "pg-adaptive",
            "source": "pg_generated",
        }
    else:
        try:
            passage = resolve_passage(body.locale, body.exercise_id)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        passage_payload = {
            "passage_id": passage.passage_id,
            "version": passage.version,
            "level": passage.level,
            "text": passage.text,
            "meaning_en": passage.meaning_en,
            "anchor_group": passage.anchor_group,
            "source": "curated",
        }

    if profile is None:
        profile = memory.ensure_learner_and_profile(owner_id, body.locale, body.level)

    session_id = _new_id("sess")
    now = utc_now_iso()

    with request.app.state.db.transaction() as conn:
        conn.execute(
            """
            INSERT INTO sessions (
                session_id, owner_id, profile_id, locale, passage_id,
                passage_version, reference_text, status, snapshot_version, created_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, 'active', 0, ?)
            """,
            (
                session_id,
                owner_id,
                profile["profile_id"],
                body.locale,
                passage_payload["passage_id"],
                passage_payload["version"],
                passage_payload["text"],
                now,
            ),
        )

    return {
        "session_id": session_id,
        "owner_id": owner_id,
        "profile_id": profile["profile_id"],
        "locale": body.locale,
        "status": "active",
        "memory_revision": profile["memory_revision"],
        "passage": passage_payload,
        "created_at": now,
    }


@router.post("/sessions/{session_id}/attempts")
async def upload_attempt(
    session_id: str,
    request: Request,
    audio: UploadFile = File(...),
    passage_version: int = Query(default=1, ge=1),
    idempotency_key: str = Header(..., alias="Idempotency-Key", min_length=1, max_length=128),
    owner_id: str = Depends(get_current_owner),
) -> dict[str, Any]:
    session = _get_session_or_404(request, owner_id, session_id)
    if session["passage_version"] != passage_version:
        raise HTTPException(
            status_code=409,
            detail=f"Passage version mismatch: session uses v{session['passage_version']}.",
        )

    # Idempotency check before invoking Azure Speech
    with request.app.state.db.read() as conn:
        existing = conn.execute(
            """
            SELECT normalized_json FROM assessments
            WHERE owner_id = ? AND session_id = ? AND attempt_key = ?
            """,
            (owner_id, session_id, idempotency_key),
        ).fetchone()
    if existing is not None:
        return {
            "idempotent_replay": True,
            "assessment": json.loads(existing["normalized_json"]),
        }

    settings = request.app.state.settings
    audio_bytes = await audio.read()
    if len(audio_bytes) > settings.max_audio_bytes:
        raise HTTPException(
            status_code=413,
            detail=f"Audio exceeds limit ({settings.max_audio_bytes} bytes).",
        )

    assessment_id = _new_id("asmt")
    try:
        provider_resp = await run_in_threadpool(
            request.app.state.speech.assess_wav_bytes,
            audio_bytes=audio_bytes,
            locale=session["locale"],
            reference_text=session["reference_text"],
        )
    except AzureSpeechError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    normalized = normalize_azure_result(
        raw_json=provider_resp.get("raw_json"),
        assessment_id=assessment_id,
        session_id=session_id,
        locale=session["locale"],
        passage_id=session["passage_id"],
        passage_version=session["passage_version"],
        reference_text=session["reference_text"],
        provider_region=settings.azure_speech_region,
        capture_mode="live_audio",
        status_override=provider_resp.get("status") if provider_resp.get("status") != "succeeded" else None,
        error_message=provider_resp.get("error"),
    )

    now = utc_now_iso()
    metrics = normalized["metrics"]
    quality = normalized["quality"]

    with request.app.state.db.transaction() as conn:
        # The SDK now runs in a worker thread; recheck after recognition before insertion.
        existing = conn.execute(
            "SELECT normalized_json FROM assessments WHERE owner_id=? AND session_id=? AND attempt_key=?",
            (owner_id, session_id, idempotency_key),
        ).fetchone()
        if existing is not None:
            return {"idempotent_replay": True, "assessment": json.loads(existing["normalized_json"])}
        order_row = conn.execute(
            "SELECT COALESCE(MAX(attempt_order), 0) + 1 AS next_order FROM assessments WHERE session_id = ?",
            (session_id,),
        ).fetchone()
        attempt_order = int(order_row["next_order"])

        conn.execute(
            """
            INSERT INTO assessments (
                assessment_id, session_id, owner_id, profile_id, locale,
                passage_id, passage_version, attempt_key, attempt_order, status,
                provider, provider_region, capture_mode, recognized_text,
                accuracy_score, fluency_score, completeness_score,
                pronunciation_score, prosody_score, snr_db, asr_confidence,
                duration_ms, normalized_json, raw_snapshot_json, created_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                assessment_id,
                session_id,
                owner_id,
                session["profile_id"],
                session["locale"],
                session["passage_id"],
                session["passage_version"],
                idempotency_key,
                attempt_order,
                normalized["status"],
                "azure_speech",
                settings.azure_speech_region,
                "live_audio",
                normalized.get("recognized_text"),
                metrics.get("accuracy"),
                metrics.get("fluency"),
                metrics.get("completeness"),
                metrics.get("pronunciation"),
                metrics.get("prosody"),
                quality.get("snr_db"),
                quality.get("asr_confidence"),
                normalized.get("duration_ms"),
                json.dumps(normalized, ensure_ascii=False),
                json.dumps(provider_resp.get("raw_json"), ensure_ascii=False)
                if provider_resp.get("raw_json") is not None
                else None,
                now,
            ),
        )

        # Store word-level evidence units for deterministic cross-session retrieval.
        for w in normalized.get("words", []):
            # A transcript mismatch is not evidence of a persistent pronunciation weakness.
            if normalized["status"] != "succeeded" or not w.get("memory_eligible", True):
                continue
            norm_word = w["normalized"] or w["surface"]
            feature_key = f"{session['locale']}:word:{norm_word}"
            conn.execute(
                """
                INSERT INTO evidence_units (
                    evidence_id, assessment_id, owner_id, locale, unit_kind,
                    word_index, surface, normalized, accuracy_score, error_type,
                    offset_ms, duration_ms, label_source, feature_key, created_at
                )
                VALUES (?, ?, ?, ?, 'word', ?, ?, ?, ?, ?, ?, ?, 'provider_named', ?, ?)
                """,
                (
                    _new_id("ev"),
                    assessment_id,
                    owner_id,
                    session["locale"],
                    w["index"],
                    w["surface"],
                    norm_word,
                    w.get("accuracy"),
                    w.get("error_type"),
                    w.get("offset_ms"),
                    w.get("duration_ms"),
                    feature_key,
                    now,
                ),
            )

    return {"idempotent_replay": False, "assessment": normalized}


@router.get("/sessions/{session_id}")
def get_session(
    session_id: str,
    request: Request,
    owner_id: str = Depends(get_current_owner),
) -> dict[str, Any]:
    session = _get_session_or_404(request, owner_id, session_id)
    attempts = _load_session_assessments(request, owner_id, session_id)
    return {
        **session,
        "frozen_assessment_ids": (
            json.loads(session["frozen_assessment_ids_json"])
            if session.get("frozen_assessment_ids_json")
            else None
        ),
        "attempts": attempts,
    }


@router.post("/sessions/{session_id}/complete", status_code=status.HTTP_202_ACCEPTED)
def complete_session(
    session_id: str,
    request: Request,
    body: CompleteSessionRequest | None = None,
    owner_id: str = Depends(get_current_owner),
) -> dict[str, Any]:
    opts = body or CompleteSessionRequest()
    session = _get_session_or_404(request, owner_id, session_id)
    attempts = _load_session_assessments(request, owner_id, session_id)
    assessment_ids = [a["assessment_id"] for a in attempts if a["status"] == "succeeded"]
    now = utc_now_iso()
    snapshot_version = int(session["snapshot_version"]) + 1

    with request.app.state.db.transaction() as conn:
        conn.execute(
            """
            UPDATE sessions
            SET status = 'completed', snapshot_version = ?,
                frozen_assessment_ids_json = ?, completed_at = ?
            WHERE session_id = ?
            """,
            (snapshot_version, json.dumps(assessment_ids), now, session_id),
        )

    memory = request.app.state.memory
    profile = memory.ensure_learner_and_profile(owner_id, session["locale"])
    models = memory.get_model_config(owner_id)
    expected_rev = int(profile["memory_revision"])
    ama_provider = models["ama_provider"]
    ama_model = models["ama_model"]

    job = request.app.state.jobs.enqueue(
        owner_id=owner_id,
        profile_id=session["profile_id"],
        locale=session["locale"],
        role="AMA",
        model_id=ama_model,
        expected_revision=expected_rev,
        session_id=session_id,
        idempotency_key=f"ama:{session_id}:v{snapshot_version}",
        run_sync=opts.run_sync,
        task_fn=lambda: run_assessment_memory_agent(
            memory=memory,
            llm=request.app.state.llm,
            owner_id=owner_id,
            locale=session["locale"],
            provider=ama_provider,
            model_id=ama_model,
            expected_revision=expected_rev,
            session_id=session_id,
            assessment_ids=assessment_ids,
        ),
    )

    return {
        "session_id": session_id,
        "status": "completed",
        "snapshot_version": snapshot_version,
        "frozen_assessment_ids": assessment_ids,
        "ama_job": job,
    }


@router.post("/sessions/{session_id}/feedback")
def create_feedback(
    session_id: str,
    request: Request,
    body: FeedbackRequest | None = None,
    owner_id: str = Depends(get_current_owner),
) -> dict[str, Any]:
    opts = body or FeedbackRequest()
    as_of = _parse_as_of(opts.as_of)
    session = _get_session_or_404(request, owner_id, session_id)
    attempts = [
        a for a in _load_session_assessments(request, owner_id, session_id)
        if a["status"] == "succeeded"
    ]

    memory = request.app.state.memory
    models = memory.get_model_config(owner_id)
    fl_provider = models["fl_provider"]
    fl_model = models["fl_model"]

    historical_report = (
        None
        if opts.mode == "no_memory"
        else memory.build_compact_report(owner_id, session["locale"], as_of=as_of)
    )

    generated = generate_feedback(
        llm=request.app.state.llm,
        locale=session["locale"],
        provider=fl_provider,
        model_id=fl_model,
        current_attempts=attempts,
        historical_report=historical_report,
        mode=opts.mode,
    )

    feedback_id = _new_id("fb")
    now = utc_now_iso()
    with request.app.state.db.transaction() as conn:
        conn.execute(
            """
            INSERT INTO feedbacks (
                feedback_id, session_id, owner_id, profile_id, locale,
                model_id, provider, mode, based_on_revision,
                assessment_ids_json, referenced_memory_ids_json,
                feedback_text, limitations_json, next_suggestion,
                status, invalidated, created_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
            """,
            (
                feedback_id,
                session_id,
                owner_id,
                session["profile_id"],
                session["locale"],
                generated["model_id"],
                generated["provider"],
                opts.mode,
                generated["based_on_revision"],
                json.dumps(generated["assessment_ids"]),
                json.dumps(generated["referenced_memory_ids"]),
                generated["feedback_text"],
                json.dumps(generated["limitations"], ensure_ascii=False),
                generated.get("next_suggestion"),
                generated["status"],
                now,
            ),
        )

    return {"feedback_id": feedback_id, "session_id": session_id, "created_at": now, **generated}


@router.get("/feedback/{feedback_id}")
def get_feedback(
    feedback_id: str,
    request: Request,
    owner_id: str = Depends(get_current_owner),
) -> dict[str, Any]:
    with request.app.state.db.read() as conn:
        row = conn.execute(
            "SELECT * FROM feedbacks WHERE feedback_id = ? AND owner_id = ?",
            (feedback_id, owner_id),
        ).fetchone()
    if row is None:
        raise HTTPException(status_code=404, detail="Feedback not found.")
    item = dict(row)
    item["assessment_ids"] = json.loads(item.pop("assessment_ids_json"))
    item["referenced_memory_ids"] = json.loads(item.pop("referenced_memory_ids_json"))
    item["limitations"] = json.loads(item.pop("limitations_json"))
    item["invalidated"] = bool(item["invalidated"])
    if item["invalidated"]:
        item["feedback_text"] = "This feedback referenced deleted memory and has been invalidated."
        item["referenced_memory_ids"] = []
        item["next_suggestion"] = None
    return item


@router.post("/feedback/{feedback_id}/reply", status_code=status.HTTP_202_ACCEPTED)
def reply_to_feedback(
    feedback_id: str,
    body: ReplyRequest,
    request: Request,
    owner_id: str = Depends(get_current_owner),
) -> dict[str, Any]:
    settings = request.app.state.settings
    if len(body.message) > settings.max_message_chars:
        raise HTTPException(
            status_code=413,
            detail=f"Reply exceeds max length ({settings.max_message_chars} chars).",
        )
    as_of = _parse_as_of(body.as_of)

    with request.app.state.db.read() as conn:
        fb = conn.execute(
            "SELECT * FROM feedbacks WHERE feedback_id = ? AND owner_id = ?",
            (feedback_id, owner_id),
        ).fetchone()
    if fb is None:
        raise HTTPException(status_code=404, detail="Feedback not found.")

    now = utc_now_iso()
    with request.app.state.db.transaction() as conn:
        existing_msg = conn.execute(
            """
            SELECT * FROM learner_replies
            WHERE owner_id = ? AND feedback_id = ? AND client_message_id = ?
            """,
            (owner_id, feedback_id, body.client_message_id),
        ).fetchone()
        if existing_msg is not None:
            message_id = existing_msg["message_id"]
        else:
            message_id = _new_id("msg")
            conn.execute(
                """
                INSERT INTO learner_replies (
                    message_id, feedback_id, owner_id, profile_id, locale,
                    client_message_id, message_text, status, received_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, 'received', ?)
                """,
                (
                    message_id,
                    feedback_id,
                    owner_id,
                    fb["profile_id"],
                    fb["locale"],
                    body.client_message_id,
                    body.message,
                    now,
                ),
            )

    memory = request.app.state.memory
    profile = memory.ensure_learner_and_profile(owner_id, fb["locale"])
    models = memory.get_model_config(owner_id)
    uma_provider = models["uma_provider"]
    uma_model = models["uma_model"]
    expected_rev = int(profile["memory_revision"])

    job = request.app.state.jobs.enqueue(
        owner_id=owner_id,
        profile_id=fb["profile_id"],
        locale=fb["locale"],
        role="UMA",
        model_id=uma_model,
        expected_revision=expected_rev,
        session_id=fb["session_id"],
        feedback_id=feedback_id,
        message_id=message_id,
        idempotency_key=f"uma:{feedback_id}:{body.client_message_id}",
        run_sync=body.run_sync,
        task_fn=lambda: run_user_memory_agent(
            memory=memory,
            llm=request.app.state.llm,
            owner_id=owner_id,
            locale=fb["locale"],
            provider=uma_provider,
            model_id=uma_model,
            expected_revision=expected_rev,
            message_id=message_id,
            message_text=body.message,
            feedback_id=feedback_id,
            as_of=as_of,
        ),
    )

    return {
        "message_id": message_id,
        "job_id": job["job_id"],
        "status": job["status"],
        "job": job,
    }


@router.get("/jobs/{job_id}")
def get_job(
    job_id: str,
    request: Request,
    owner_id: str = Depends(get_current_owner),
) -> dict[str, Any]:
    job = request.app.state.jobs.get_job(owner_id, job_id)
    if job is None:
        raise HTTPException(status_code=404, detail="Job not found.")
    return job


@router.get("/me/memory/{locale}")
def get_my_memory(
    locale: str,
    request: Request,
    include_expired: bool = Query(default=False),
    include_superseded: bool = Query(default=False),
    as_of: str | None = Query(default=None),
    owner_id: str = Depends(get_current_owner),
) -> dict[str, Any]:
    parsed_as_of = _parse_as_of(as_of)
    memory = request.app.state.memory
    snap = memory.get_memory_snapshot(
        owner_id,
        locale,
        include_expired=include_expired,
        include_superseded=include_superseded,
        as_of=parsed_as_of,
    )
    snap["compact_report"] = memory.build_compact_report(
        owner_id, locale, as_of=parsed_as_of
    )
    return snap


@router.patch("/me/memory/{locale}/items/{item_id}")
def patch_memory_item(
    locale: str,
    item_id: str,
    body: MemoryItemEditRequest,
    request: Request,
    owner_id: str = Depends(get_current_owner),
) -> dict[str, Any]:
    try:
        return request.app.state.memory.edit_memory_item(
            owner_id=owner_id,
            locale=locale,
            item_id=item_id,
            expected_revision=body.expected_revision,
            value=body.value,
            status=body.status,
            reason=body.reason,
        )
    except RevisionConflictError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except NotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.delete("/me/memory/{locale}/items/{item_id}")
def delete_memory_item(
    locale: str,
    item_id: str,
    request: Request,
    expected_revision: int | None = Query(default=None, ge=0),
    owner_id: str = Depends(get_current_owner),
) -> dict[str, Any]:
    try:
        return request.app.state.memory.delete_memory_item(
            owner_id=owner_id,
            locale=locale,
            item_id=item_id,
            expected_revision=expected_revision,
        )
    except RevisionConflictError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except NotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.get("/me/models")
def get_my_models(
    request: Request,
    owner_id: str = Depends(get_current_owner),
) -> dict[str, Any]:
    return request.app.state.memory.get_model_config(owner_id)


@router.patch("/me/models")
def update_my_models(
    body: ModelConfigUpdateRequest,
    request: Request,
    owner_id: str = Depends(get_current_owner),
) -> dict[str, Any]:
    try:
        return request.app.state.memory.update_model_config(
            owner_id,
            ama_provider=body.ama_provider,
            ama_model=body.ama_model,
            uma_provider=body.uma_provider,
            uma_model=body.uma_model,
            fl_provider=body.fl_provider,
            fl_model=body.fl_model,
            pg_provider=body.pg_provider,
            pg_model=body.pg_model,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/me/consent")
def record_consent(
    body: ConsentRequest,
    request: Request,
    owner_id: str = Depends(get_current_owner),
) -> dict[str, Any]:
    return request.app.state.memory.record_consent(
        owner_id,
        purpose=body.purpose,
        granted=body.granted,
        consent_version=body.consent_version,
    )


@router.delete("/me/account")
def delete_account(
    request: Request,
    owner_id: str = Depends(get_current_owner),
) -> dict[str, Any]:
    return request.app.state.memory.delete_account(owner_id)
