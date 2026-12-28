from __future__ import annotations

from contextlib import asynccontextmanager
from typing import Any

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from backend.api.routes import router as v1_router
from backend.config import Settings, get_settings
from backend.db.database import Database
from backend.jobs.runner import JobRunner
from backend.llm.adapter import MultiProviderLLMClient
from backend.memory.service import MemoryService
from backend.speech.azure_adapter import AzureSpeechAdapter


def create_app(
    settings: Settings | None = None,
    *,
    speech_adapter: Any | None = None,
    llm_adapter: Any | None = None,
) -> FastAPI:
    cfg = settings or get_settings()
    db = Database(cfg.db_path)
    memory = MemoryService(db, cfg)
    speech = speech_adapter if speech_adapter is not None else AzureSpeechAdapter(cfg)
    llm = llm_adapter if llm_adapter is not None else MultiProviderLLMClient(cfg)
    jobs = JobRunner(db)

    @asynccontextmanager
    async def lifespan(_app: FastAPI):
        yield
        jobs.shutdown()

    app = FastAPI(
        title=cfg.app_name,
        version="0.4.0-mvp",
        description=(
            "VoxTrace P0 API (v0.4): Azure Speech normalization, persistent SQLite learner memory, "
            "AMA (OpenRouter Nemotron), UMA (OpenAI GPT-5.4 Mini), read-only FL (OpenRouter Gemma 4 31B), "
            "and stateless PG (OpenRouter Gemma 4 26B A4B)."
        ),
        lifespan=lifespan,
    )

    app.state.settings = cfg
    app.state.db = db
    app.state.memory = memory
    app.state.speech = speech
    app.state.llm = llm
    app.state.jobs = jobs

    app.add_middleware(
        CORSMiddleware,
        allow_origins=cfg.allowed_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.include_router(v1_router)

    @app.get("/healthz")
    def healthz() -> dict[str, Any]:
        return {
            "status": "ok",
            "service": "voxtrace-api",
            "version": "0.4.0-mvp",
            "azure_speech_configured": bool(cfg.azure_speech_key and cfg.azure_speech_region),
            "azure_region": cfg.azure_speech_region,
            "supabase_auth_configured": bool(cfg.supabase_url and cfg.supabase_anon_key),
            "openai_configured": bool(cfg.openai_api_key),
            "openrouter_configured": bool(cfg.openrouter_api_key),
            "roles": {
                "AMA": {"provider": cfg.ama_provider, "model": cfg.ama_model},
                "UMA": {"provider": cfg.uma_provider, "model": cfg.uma_model},
                "FL": {"provider": cfg.fl_provider, "model": cfg.fl_model},
                "PG": {"provider": cfg.pg_provider, "model": cfg.pg_model},
            },
            "db_path": cfg.db_path.name,
        }

    return app


app = create_app()
