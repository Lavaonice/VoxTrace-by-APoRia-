from __future__ import annotations

from typing import Any

from backend.db.database import Database


def retrieve_evidence(
    db: Database,
    *,
    owner_id: str,
    locale: str,
    feature_key: str | None = None,
    limit: int = 12,
    low_score_threshold: float = 75.0,
    high_score_threshold: float = 85.0,
) -> dict[str, Any]:
    """
    Deterministic scoped evidence retrieval returning both supporting
    (low-score / error) and refuting (high-score) evidence IDs.
    """
    bounded_limit = max(1, min(limit, 50))
    with db.read() as conn:
        if feature_key:
            rows = conn.execute(
                """
                SELECT e.evidence_id, e.assessment_id, a.session_id, e.feature_key,
                       e.surface, e.normalized, e.accuracy_score, e.error_type,
                       e.label_source, e.created_at
                FROM evidence_units e
                JOIN assessments a ON a.assessment_id = e.assessment_id
                WHERE e.owner_id = ? AND e.locale = ? AND e.feature_key = ?
                  AND a.status = 'succeeded' AND (e.error_type IS NULL OR e.error_type NOT IN ('Omission', 'Insertion'))
                ORDER BY e.created_at DESC
                LIMIT ?
                """,
                (owner_id, locale, feature_key, bounded_limit),
            ).fetchall()
        else:
            rows = conn.execute(
                """
                SELECT e.evidence_id, e.assessment_id, a.session_id, e.feature_key,
                       e.surface, e.normalized, e.accuracy_score, e.error_type,
                       e.label_source, e.created_at
                FROM evidence_units e
                JOIN assessments a ON a.assessment_id = e.assessment_id
                WHERE e.owner_id = ? AND e.locale = ?
                  AND a.status = 'succeeded' AND (e.error_type IS NULL OR e.error_type NOT IN ('Omission', 'Insertion'))
                  AND (e.error_type IS NOT NULL AND e.error_type != 'None'
                       OR e.accuracy_score < ?)
                ORDER BY e.created_at DESC
                LIMIT ?
                """,
                (owner_id, locale, low_score_threshold, bounded_limit),
            ).fetchall()

    items = [dict(r) for r in rows]
    support_ids: list[str] = []
    refute_ids: list[str] = []
    distinct_sessions: set[str] = set()
    by_feature: dict[str, list[dict[str, Any]]] = {}

    for item in items:
        distinct_sessions.add(item["session_id"])
        by_feature.setdefault(item["feature_key"], []).append(item)
        score = item.get("accuracy_score")
        err = item.get("error_type")
        if (err and err != "None") or (score is not None and score < low_score_threshold):
            support_ids.append(item["evidence_id"])
        elif score is not None and score >= high_score_threshold:
            refute_ids.append(item["evidence_id"])

    return {
        "owner_id": owner_id,
        "locale": locale,
        "feature_key": feature_key,
        "count": len(items),
        "distinct_session_count": len(distinct_sessions),
        "support_evidence_ids": support_ids,
        "refute_evidence_ids": refute_ids,
        "feature_counts": {k: len(v) for k, v in by_feature.items()},
        "items": items,
    }


def find_recurring_word_patterns(
    db: Database,
    *,
    owner_id: str,
    locale: str,
    low_score_threshold: float = 75.0,
    high_score_threshold: float = 85.0,
    min_observations: int = 2,
) -> list[dict[str, Any]]:
    """
    Group word-level evidence across sessions deterministically, retaining both
    supporting (weak/errored) and refuting (strong) evidence IDs.
    """
    with db.read() as conn:
        rows = conn.execute(
            """
            SELECT e.evidence_id, e.assessment_id, a.session_id, e.feature_key,
                   e.surface, e.normalized, e.accuracy_score, e.error_type,
                   e.created_at
            FROM evidence_units e
            JOIN assessments a ON a.assessment_id = e.assessment_id
            WHERE e.owner_id = ? AND e.locale = ? AND e.unit_kind = 'word'
              AND a.status = 'succeeded' AND (e.error_type IS NULL OR e.error_type NOT IN ('Omission', 'Insertion'))
            ORDER BY e.created_at DESC
            """,
            (owner_id, locale),
        ).fetchall()

    grouped: dict[str, list[dict[str, Any]]] = {}
    for r in rows:
        grouped.setdefault(r["feature_key"], []).append(dict(r))

    patterns: list[dict[str, Any]] = []
    for fkey, items in grouped.items():
        support = [
            it["evidence_id"]
            for it in items
            if (it.get("error_type") and it["error_type"] != "None")
            or (it.get("accuracy_score") is not None and it["accuracy_score"] < low_score_threshold)
        ]
        refute = [
            it["evidence_id"]
            for it in items
            if (it.get("error_type") in (None, "None"))
            and (it.get("accuracy_score") is not None and it["accuracy_score"] >= high_score_threshold)
        ]
        if len(support) < min_observations:
            continue
        scores = [it["accuracy_score"] for it in items if it.get("accuracy_score") is not None]
        sessions = {it["session_id"] for it in items}
        patterns.append(
            {
                "feature_key": fkey,
                "surface": items[0]["surface"],
                "total_count": len(items),
                "support_count": len(support),
                "refute_count": len(refute),
                "distinct_sessions": len(sessions),
                "mean_accuracy": round(sum(scores) / len(scores), 1) if scores else None,
                "support_evidence_ids": support,
                "refute_evidence_ids": refute,
            }
        )

    patterns.sort(key=lambda p: (p["support_count"], p["distinct_sessions"]), reverse=True)
    return patterns
