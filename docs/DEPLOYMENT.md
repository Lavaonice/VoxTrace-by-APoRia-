# Localhost Configuration & Deferred Deployment — v0.5

[Index](README.md) · [Architecture](ARCHITECTURE.md) · [Agent design](AGENT_DESIGN.md) · [Privacy](SECURITY_AND_PRIVACY.md)

> **v0.5 status (`main` @ `397ceef`, 29 December 2026):** VoxTrace runs **local-first** (FastAPI + SQLite WAL + React/Vite) with **Supabase Auth** for JWT login/verification. Cloud hosting of the backend/DB (Hugging Face Spaces, PostgreSQL, Cloudflare Pages/R2, Redis, Azure VM + Ollama) remains deferred.

## 1. Exact Environment Variables (`backend/config.py` & `.env.example`)

All `_env_*` helpers in `backend/config.py:59-84` safely treat **blank/whitespace-only values** as unset and fall back to the defaults below (so `DATABASE_PATH=` never resolves to `Path(".")`).

| Variable | Default (`backend/config.py`) | Purpose |
| --- | --- | --- |
| `AZURE_SPEECH_KEY` | `None` | Azure Speech S0 key (required for live audio assessment) |
| `AZURE_SPEECH_REGION` | `"centralindia"` | Azure Speech region |
| `OPENROUTER_API_KEY` | `None` | Serves `AMA`, `FL`, and `PG` |
| `OPENROUTER_BASE_URL` | `"https://openrouter.ai/api/v1"` | OpenRouter API base URL |
| `OPENAI_API_KEY` | `None` | Serves `UMA` (reply job + 5-turn AI Tutor) |
| `OPENAI_BASE_URL` | `"https://api.openai.com/v1"` | OpenAI API base URL |
| `AMA_PROVIDER` | `"openrouter"` | Default provider for AMA |
| `AMA_MODEL` | `"nvidia/nemotron-3.5-super-vl:free"` | Default model for AMA |
| `UMA_PROVIDER` | `"openai"` | Default provider for UMA |
| `UMA_MODEL` | `"gpt-5.4-mini-2026-03-17"` | Default model for UMA |
| `FL_PROVIDER` | `"openrouter"` | Default provider for FL |
| `FL_MODEL` | `"nvidia/nemotron-3.5-super-vl:free"` | Default model for FL |
| `PG_PROVIDER` | `"openrouter"` | Default provider for PG |
| `PG_MODEL` | `"nvidia/nemotron-3.5-lightning:free"` | Primary model for PG |
| `PG_PAID_FALLBACK_MODEL` | `"google/gemma-4-26b-a4b-it"` | Single paid OpenRouter retry if `PG_MODEL` fails (if both fail → HTTP `503`) |
| `SUPABASE_URL` | `None` | Optional Supabase project URL (Auth JWT verification only) |
| `SUPABASE_ANON_KEY` | `None` | Optional Supabase public anon key (Auth JWT verification only) |
| `ALLOW_DEV_USER_HEADER` | `True` | Allows `X-User-Id` header for local demo/tests. **Set to `false` outside local dev** |
| `DEMO_API_TOKENS` | `{}` | Optional comma-separated `"tok1:alice,tok2:bob"` Bearer token map |
| `DATABASE_PATH` | `backend/voxtrace.db` | SQLite WAL file path |
| `MAX_AUDIO_BYTES` | `10485760` (10 MB) | Max WAV upload size |
| `MAX_MESSAGE_CHARS` | `2000` | Max reply length |
| `LLM_TIMEOUT_SECONDS` | `45.0` | `httpx` timeout per LLM request |
| `LLM_MAX_RETRIES` | `1` | Bounded retry count on `429`/`5xx`/`400` |
| `CORS_ORIGINS` | `"http://localhost:3000,http://localhost:5173,http://127.0.0.1:5173"` | Allowed CORS origins |

**Frontend (`frontend/.env.example` → `frontend/.env.local`):**
```dotenv
VITE_SUPABASE_URL=
VITE_SUPABASE_ANON_KEY=
```
Never put a Supabase `service_role` key, Azure key, OpenAI key, or OpenRouter key in `frontend/.env.local`.

## 2. Running Locally (Windows PowerShell)

```powershell
# 1. Backend
pip install -r backend/requirements.txt
Copy-Item .env.example .env   # fill in real keys locally
python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000

# 2. Frontend (separate terminal)
Set-Location frontend
npm install
Copy-Item .env.example .env.local   # fill in VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY
npm run dev -- --host 127.0.0.1 --port 5173
```

Health check: `GET http://127.0.0.1:8000/healthz` returns provider configuration booleans (no secrets) and active role defaults.

> **Existing DB caveat:** `model_configs` rows already saved in `backend/voxtrace.db` override `.env` defaults per user (`PATCH /api/v1/me/models` updates them). Also, `backend/db/database.py:311` still has legacy default `'google/gemma-4-26b-a4b-it:free'` in `_migrate_model_configs` for older DBs missing the `pg_model` column.

## 3. Upstream Model & Rate-Limit Observations

- **OpenRouter `:free` shared limits** (per OpenRouter docs, subject to change): 20 RPM; 50 RPD below \$10 lifetime purchases, 1,000 RPD at \$10+ lifetime purchases. Verify actual account quota via `GET https://openrouter.ai/api/v1/key`.
- **Observed upstream behavior (28–29 Dec 2026):**
  - `google/gemma-4-*-it:free` frequently returned upstream `429` rate limits.
  - `nvidia/nemotron-3-ultra-550b-a55b:free` returned `404` on OpenRouter.
  - `nvidia/nemotron-3.5-super-vl:free` (`AMA`/`FL`) and `nvidia/nemotron-3.5-lightning:free` (`PG`) worked reliably at `$0` **only after** adding `disable_reasoning=True` (`reasoning: {"enabled": false}`) so models stopped burning 500/500 completion tokens on hidden reasoning tokens.
  - However, `nvidia/nemotron-3.5-lightning:free` under-generates passage word counts (see [AGENT_DESIGN.md](AGENT_DESIGN.md#known-issue-observed-in-live-testing-2026-12-29)).
- **Call volume per practice cycle (ideal, no retries):** 1 PG + 1 FL + 1–2+ AMA (multi-step loop up to `max_steps=6`) + 1 UMA reply (or 1–5 `/coach/chat` turns).

## 4. Deferred Cloud Deployment Options (Post-Hackathon)

Not implemented or provisioned yet — kept as reference for post-localhost evaluation:
- **Backend / Worker:** Hugging Face Spaces or container host with TLS, `ALLOW_DEV_USER_HEADER=false`, managed secrets, and rate limiting.
- **Database:** PostgreSQL / Supabase Postgres with RLS (replacing single-file SQLite WAL for multi-instance deployment).
- **Frontend:** Cloudflare Pages / static host with `VITE_SUPABASE_URL` & `VITE_SUPABASE_ANON_KEY`.
- **Optional local AMA host:** 8 GiB Azure CPU VM (`Standard_D2s_v5`, approx \$73.73/month at 730 h) running loopback Ollama (`qwen3:4b-instruct`, ~2.5 GB artifact, `num_ctx=4096`). Confirm live pricing, remaining student credits, NSG rules (never expose port `11434`), and deallocated billing state before provisioning.
