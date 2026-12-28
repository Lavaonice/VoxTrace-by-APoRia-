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


@dataclass(frozen=True)
class Settings:
    app_name: str = "VoxTrace API"
    api_prefix: str = "/api/v1"
    db_path: Path = field(
        default_factory=lambda: Path(
            os.getenv("DATABASE_PATH", str(ROOT_DIR / "backend" / "voxtrace.db"))
        )
    )
    azure_speech_key: str | None = field(
        default_factory=lambda: os.getenv("AZURE_SPEECH_KEY") or None
    )
    azure_speech_region: str = field(
        default_factory=lambda: os.getenv("AZURE_SPEECH_REGION", "centralindia")
    )
    openai_api_key: str | None = field(
        default_factory=lambda: os.getenv("OPENAI_API_KEY") or None
    )
    openai_base_url: str = field(
        default_factory=lambda: os.getenv(
            "OPENAI_BASE_URL", "https://api.openai.com/v1"
        ).rstrip("/")
    )
    openrouter_api_key: str | None = field(
        default_factory=lambda: os.getenv("OPENROUTER_API_KEY") or None
    )
    openrouter_base_url: str = field(
        default_factory=lambda: os.getenv(
            "OPENROUTER_BASE_URL", "https://openrouter.ai/api/v1"
        ).rstrip("/")
    )

    # Per-role provider + model defaults (v0.4)
    ama_provider: str = field(
        default_factory=lambda: os.getenv("AMA_PROVIDER", "openrouter").strip().lower()
    )
    ama_model: str = field(
        default_factory=lambda: os.getenv(
            "AMA_MODEL", "nvidia/nemotron-3-ultra-550b-a55b:free"
        ).strip()
    )
    uma_provider: str = field(
        default_factory=lambda: os.getenv("UMA_PROVIDER", "openai").strip().lower()
    )
    uma_model: str = field(
        default_factory=lambda: os.getenv(
            "UMA_MODEL", "gpt-5.4-mini-2026-03-17"
        ).strip()
    )
    fl_provider: str = field(
        default_factory=lambda: os.getenv("FL_PROVIDER", "openrouter").strip().lower()
    )
    fl_model: str = field(
        default_factory=lambda: os.getenv(
            "FL_MODEL", "google/gemma-4-31b-it:free"
        ).strip()
    )
    pg_provider: str = field(
        default_factory=lambda: os.getenv("PG_PROVIDER", "openrouter").strip().lower()
    )
    pg_model: str = field(
        default_factory=lambda: os.getenv(
            "PG_MODEL", "google/gemma-4-26b-a4b-it:free"
        ).strip()
    )

    max_audio_bytes: int = field(
        default_factory=lambda: int(os.getenv("MAX_AUDIO_BYTES", str(10 * 1024 * 1024)))
    )
    max_message_chars: int = field(
        default_factory=lambda: int(os.getenv("MAX_MESSAGE_CHARS", "2000"))
    )
    llm_timeout_seconds: float = field(
        default_factory=lambda: float(os.getenv("LLM_TIMEOUT_SECONDS", "45"))
    )
    llm_max_retries: int = field(
        default_factory=lambda: int(os.getenv("LLM_MAX_RETRIES", "1"))
    )
    allowed_origins: list[str] = field(
        default_factory=lambda: [
            o.strip()
            for o in os.getenv(
                "CORS_ORIGINS",
                "http://localhost:3000,http://localhost:5173,http://127.0.0.1:5173",
            ).split(",")
            if o.strip()
        ]
    )
    provider_allowlist: dict[str, list[str]] = field(
        default_factory=lambda: {k: list(v) for k, v in PROVIDER_MODEL_ALLOWLIST.items()}
    )
    # Optional Supabase Auth (login/JWT verification only; learner memory stays in SQLite)
    supabase_url: str | None = field(
        default_factory=lambda: os.getenv("SUPABASE_URL", "").strip().rstrip("/") or None
    )
    supabase_anon_key: str | None = field(
        default_factory=lambda: os.getenv("SUPABASE_ANON_KEY", "").strip() or None
    )
    allow_dev_user_header: bool = field(
        default_factory=lambda: os.getenv("ALLOW_DEV_USER_HEADER", "true").lower() == "true"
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
