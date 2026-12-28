from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path

from dotenv import load_dotenv

ROOT_DIR = Path(__file__).resolve().parent.parent
load_dotenv(ROOT_DIR / ".env")

ALLOWED_PROVIDERS: tuple[str, ...] = ("openrouter", "openai", "fallback")

PROVIDER_MODEL_ALLOWLIST: dict[str, list[str]] = {
    "openrouter": [
        "nvidia/nemotron-3.5-super-vl:free",
        "nvidia/nemotron-3.5-lightning:free",
        "nvidia/nemotron-3-ultra-550b-a55b",
        "nvidia/nemotron-3-ultra-550b-a55b:free",
        "google/gemma-4-31b-it",
        "google/gemma-4-31b-it:free",
        "google/gemma-4-26b-a4b-it",
        "google/gemma-4-26b-a4b-it:free",
        "nvidia/nemotron-3-super-120b-a12b",
        "openai/gpt-4o-mini",
        "google/gemini-2.0-flash-001",
    ],
    "openai": [
        "gpt-5.4-mini-2026-03-17",
        "gpt-5.4-mini",
    ],
    "fallback": [
        "deterministic/fallback",
    ],
}


def all_allowlisted_models() -> list[str]:
    seen: list[str] = []
    for models in PROVIDER_MODEL_ALLOWLIST.values():
        for m in models:
            if m not in seen:
                seen.append(m)
    return seen


DEFAULT_AMA_PROVIDER = "openrouter"
DEFAULT_AMA_MODEL = "nvidia/nemotron-3.5-super-vl:free"
DEFAULT_UMA_PROVIDER = "openai"
DEFAULT_UMA_MODEL = "gpt-5.4-mini-2026-03-17"
DEFAULT_FL_PROVIDER = "openrouter"
DEFAULT_FL_MODEL = "nvidia/nemotron-3.5-super-vl:free"
DEFAULT_PG_PROVIDER = "openrouter"
DEFAULT_PG_MODEL = "nvidia/nemotron-3.5-lightning:free"
DEFAULT_PG_PAID_FALLBACK_MODEL = "google/gemma-4-26b-a4b-it"
DEFAULT_CORS_ORIGINS = "http://localhost:3000,http://localhost:5173,http://127.0.0.1:5173"


def _env_str(name: str, default: str) -> str:
    value = os.getenv(name)
    if value is None or not value.strip():
        return default
    return value.strip()


def _env_int(name: str, default: int) -> int:
    value = os.getenv(name)
    if value is None or not value.strip():
        return default
    return int(value.strip())


def _env_float(name: str, default: float) -> float:
    value = os.getenv(name)
    if value is None or not value.strip():
        return default
    return float(value.strip())


def _env_bool(name: str, default: bool) -> bool:
    value = os.getenv(name)
    if value is None or not value.strip():
        return default
    return value.strip().lower() in ("1", "true", "yes", "on")


@dataclass(frozen=True)
class Settings:
    app_name: str = "VoxTrace API"
    api_prefix: str = "/api/v1"
    db_path: Path = field(
        default_factory=lambda: Path(
            _env_str("DATABASE_PATH", str(ROOT_DIR / "backend" / "voxtrace.db"))
        )
    )
    azure_speech_key: str | None = field(
        default_factory=lambda: _env_str("AZURE_SPEECH_KEY", "") or None
    )
    azure_speech_region: str = field(
        default_factory=lambda: _env_str("AZURE_SPEECH_REGION", "centralindia")
    )
    openai_api_key: str | None = field(
        default_factory=lambda: _env_str("OPENAI_API_KEY", "") or None
    )
    openai_base_url: str = field(
        default_factory=lambda: _env_str(
            "OPENAI_BASE_URL", "https://api.openai.com/v1"
        ).rstrip("/")
    )
    openrouter_api_key: str | None = field(
        default_factory=lambda: _env_str("OPENROUTER_API_KEY", "") or None
    )
    openrouter_base_url: str = field(
        default_factory=lambda: _env_str(
            "OPENROUTER_BASE_URL", "https://openrouter.ai/api/v1"
        ).rstrip("/")
    )

    # Per-role provider + model defaults (synced with .env.example and README.md)
    ama_provider: str = field(
        default_factory=lambda: _env_str("AMA_PROVIDER", DEFAULT_AMA_PROVIDER).lower()
    )
    ama_model: str = field(
        default_factory=lambda: _env_str("AMA_MODEL", DEFAULT_AMA_MODEL)
    )
    uma_provider: str = field(
        default_factory=lambda: _env_str("UMA_PROVIDER", DEFAULT_UMA_PROVIDER).lower()
    )
    uma_model: str = field(
        default_factory=lambda: _env_str("UMA_MODEL", DEFAULT_UMA_MODEL)
    )
    fl_provider: str = field(
        default_factory=lambda: _env_str("FL_PROVIDER", DEFAULT_FL_PROVIDER).lower()
    )
    fl_model: str = field(
        default_factory=lambda: _env_str("FL_MODEL", DEFAULT_FL_MODEL)
    )
    pg_provider: str = field(
        default_factory=lambda: _env_str("PG_PROVIDER", DEFAULT_PG_PROVIDER).lower()
    )
    pg_model: str = field(
        default_factory=lambda: _env_str("PG_MODEL", DEFAULT_PG_MODEL)
    )
    pg_paid_fallback_model: str = field(
        default_factory=lambda: _env_str(
            "PG_PAID_FALLBACK_MODEL", DEFAULT_PG_PAID_FALLBACK_MODEL
        )
    )

    max_audio_bytes: int = field(
        default_factory=lambda: _env_int("MAX_AUDIO_BYTES", 10 * 1024 * 1024)
    )
    max_message_chars: int = field(
        default_factory=lambda: _env_int("MAX_MESSAGE_CHARS", 2000)
    )
    llm_timeout_seconds: float = field(
        default_factory=lambda: _env_float("LLM_TIMEOUT_SECONDS", 45.0)
    )
    llm_max_retries: int = field(
        default_factory=lambda: _env_int("LLM_MAX_RETRIES", 1)
    )
    allowed_origins: list[str] = field(
        default_factory=lambda: [
            o.strip()
            for o in _env_str("CORS_ORIGINS", DEFAULT_CORS_ORIGINS).split(",")
            if o.strip()
        ]
    )
    provider_allowlist: dict[str, list[str]] = field(
        default_factory=lambda: {k: list(v) for k, v in PROVIDER_MODEL_ALLOWLIST.items()}
    )
    # Optional Supabase Auth (login/JWT verification only; learner memory stays in SQLite)
    supabase_url: str | None = field(
        default_factory=lambda: _env_str("SUPABASE_URL", "").rstrip("/") or None
    )
    supabase_anon_key: str | None = field(
        default_factory=lambda: _env_str("SUPABASE_ANON_KEY", "") or None
    )
    allow_dev_user_header: bool = field(
        default_factory=lambda: _env_bool("ALLOW_DEV_USER_HEADER", True)
    )
    # Comma-separated override: "tok1:alice,tok2:bob"
    demo_api_tokens: dict[str, str] = field(default_factory=dict)

    def __post_init__(self) -> None:
        raw = os.getenv("DEMO_API_TOKENS", "").strip()
        if raw and not self.demo_api_tokens:
            parsed: dict[str, str] = {}
            for pair in raw.split(","):
                if ":" in pair:
                    tok, uid = pair.split(":", 1)
                    if tok.strip() and uid.strip():
                        parsed[tok.strip()] = uid.strip()
            object.__setattr__(self, "demo_api_tokens", parsed)


def get_settings() -> Settings:
    return Settings()
