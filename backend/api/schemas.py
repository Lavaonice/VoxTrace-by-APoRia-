from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field


class SessionCreateRequest(BaseModel):
    locale: str = Field(..., min_length=2, max_length=16)
    level: str = Field(default="beginner", max_length=32)
    exercise_id: str | None = Field(default=None, max_length=64)
    generated_passage_id: str | None = Field(default=None, max_length=64)


class PassageGenerateRequest(BaseModel):
    locale: str = Field(..., min_length=2, max_length=16)
    difficulty: Literal["beginner", "intermediate", "advanced"] = "beginner"
    target_length_words: int = Field(default=24, ge=6, le=200)
    topic: str | None = Field(default=None, max_length=120)
    style: Literal["passage", "tongue_twister"] = "passage"
    as_of: str | None = Field(default=None)


class FeedbackRequest(BaseModel):
    mode: Literal["memory_backed", "no_memory"] = "memory_backed"
    as_of: str | None = Field(
        default=None,
        description="Optional ISO-8601 UTC timestamp for deterministic expiry testing.",
    )


class ReplyRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=2000)
    client_message_id: str = Field(..., min_length=1, max_length=128)
    as_of: str | None = Field(
        default=None,
        description="Optional ISO-8601 UTC timestamp for deterministic expiry testing.",
    )
    run_sync: bool = Field(
        default=False,
        description="Wait for UMA job completion before responding (useful for tests/CLI).",
    )


class CompleteSessionRequest(BaseModel):
    run_sync: bool = Field(
        default=False,
        description="Wait for AMA job completion before responding (useful for tests/CLI).",
    )


class MemoryItemEditRequest(BaseModel):
    expected_revision: int = Field(..., ge=0)
    value: Any | None = None
    status: str | None = None
    reason: str | None = Field(default=None, max_length=500)


class ModelConfigUpdateRequest(BaseModel):
    ama_provider: str | None = None
    ama_model: str | None = None
    uma_provider: str | None = None
    uma_model: str | None = None
    fl_provider: str | None = None
    fl_model: str | None = None
    pg_provider: str | None = None
    pg_model: str | None = None


class ConsentRequest(BaseModel):
    purpose: str = Field(..., min_length=1, max_length=64)
    granted: bool
    consent_version: str = Field(default="v1", max_length=32)


class CoachChatTurn(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(..., min_length=1, max_length=2000)


class CoachChatRequest(BaseModel):
    locale: str = Field(..., min_length=2, max_length=16)
    message: str = Field(..., min_length=1, max_length=2000)
    history: list[CoachChatTurn] = Field(default_factory=list, max_length=12)
    feedback_id: str | None = Field(default=None, max_length=64)
    as_of: str | None = Field(default=None)
