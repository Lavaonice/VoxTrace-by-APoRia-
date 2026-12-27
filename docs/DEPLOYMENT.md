# Localhost-first configuration and deferred deployment — v0.4

[Index](README.md) · [Architecture](ARCHITECTURE.md) · [Agent design](AGENT_DESIGN.md) · [Privacy](SECURITY_AND_PRIVACY.md)

> **v0.4 decision (27 December 2026):** **Postpone all cloud deployment, PostgreSQL migration, Redis, GPU/VM hosting, self-hosted models, and distributed workers.** The immediate goal is a complete, working, integrated **localhost** demonstration using **OpenAI direct** (UMA) + **OpenRouter** (AMA, FL, PG) + **Azure Speech** (`centralindia`) + **SQLite WAL**. After localhost is stable, evaluate deployment using **Hugging Face Spaces**, **Supabase Auth**, **Cloudflare Pages**, and **Cloudflare R2**.

## 0. v0.4 Environment Variables

```dotenv
AZURE_SPEECH_KEY=
AZURE_SPEECH_REGION=centralindia

OPENAI_API_KEY=
OPENROUTER_API_KEY=

AMA_PROVIDER=openrouter
AMA_MODEL=

UMA_PROVIDER=openai
UMA_MODEL=gpt-5.4-mini-2026-03-17

FL_PROVIDER=openrouter
FL_MODEL=

PG_PROVIDER=openrouter
PG_MODEL=
```

- `OPENAI_API_KEY` is used exclusively for **UMA** initially.
- `OPENROUTER_API_KEY` serves **AMA**, **FL**, and **PG**.
- Commit only `.env.example` with empty placeholders; never expose API keys to the frontend or repository.
- OpenAI data-sharing incentive may be used **only** for synthetic demo/evaluation traffic if the API organization qualifies — do not enable research data sharing for real learner records without explicit consent.

---

## 1. Earlier v0.3 deployment notes (deferred reference)

Do not make local Qwen or a new Azure VM a dependency for the 27 December submission. Azure Speech already reportedly works; integrate a small Python API, durable DB and hosted OpenRouter model adapters for all three roles. FL is the critical response path; AMA and UMA can be handled separately without requiring the user to wait for speech scores. Once validated, selectively host AMA on Azure later for privacy, cost or independence. The backend still needs a host (an existing authorized service or local demo is fine if honestly labeled). OpenRouter hosts model inference, not FastAPI or the database. The exact backend host is not confirmed; check availability/cost/time before choosing it. A functioning local demo with persistent database is preferable to a misleading claim of cloud deployment.

## 2. Hosted topology

```mermaid
flowchart TD
    B[Learner browser] -->|HTTPS or local demo| A[FastAPI]
    A --> S[Azure Speech S0]
    A --> D[(PostgreSQL shared memory)]
    A --> F[Feedback LLM adapter]
    A --> Q[Bounded background tasks]
    Q --> C[AMA assessment adapter]
    Q --> U[UMA user memory adapter]
    F --> R[OpenRouter allowlisted models]
    C --> R
    U --> R
    Q --> V[Memory validation service]
    V --> D
    C -. optional later .-> L[Azure CPU VM Ollama Qwen]
```

Single backend and database suffice for P0. Separate foreground timing/priority from background processing, even if both use same provider and key. A static frontend alone cannot own secrets or perform scoped memory writes. On public host use TLS, authentication, server-side secrets, restrictive firewall, protected database. Public repo is separate from public application endpoint and private data.

## 3. OpenRouter free-tier capacity (checked official documentation)

For variants with IDs ending :free, OpenRouter documents the following shared platform limits (service policy may change):

| Lifetime credits purchased | Requests/minute | Requests/day |
|---|---:|---:|
| Below $10 | 20 | 50 |
| At least $10 | 20 | 1,000 |

Docs currently mention a rounding/fees allowance starting at nine purchased credits, but do not design around it: confirm actual key tier. User reported more than $10 in OpenRouter balance/credits; qualification is based on lifetime **purchases**, not simply value shown from arbitrary credits. Actual account, key limit and provider capacity are not verified. Verify via server-side GET /api/v1/key, particularly free_model_daily_requests; current actual provider limits may differ, and other zero-price endpoints can have separate limits. Free variants can rate limit, be unavailable or have context restrictions. Failed attempts can count against daily cap. Creating multiple API keys/model IDs does not create independent platform allowance. Paid variants may avoid platform free-model ceiling but provider limits, new-account rules and configured key credit caps still apply. Eligibility is not a guarantee of availability or throughput.

### Calls and foreground priority

Model call estimation per session must account for the three roles, actual loops and reply frequency:

| Workload example | FL | AMA | UMA | Total requests per session | Theoretical 1,000/day |
|---|---:|---:|---:|---:|---:|
| Session FL once; AMA once; no reply | 1 | 1 | 0 | 2 | 500 |
| FL once; AMA once; user reply once | 1 | 1 | 1 | 3 | 333 complete |
| 1 FL, 2 AMA calls incl tool result, 2 UMA calls | 1 | 2 | 2 | 5 | 200 |
| 20 per-attempt FL calls + 2 AMA + 2 UMA | 20 | 2 | 2 | 24 | 41 complete |

These are ideal counts, no retries/other requests, not capacity promises. At 20 RPM a burst of 10 three-call sessions could exceed a minute's platform cap even if daily balance is high. Reserve room for retries and tests. Suggested MVP cap: use once-per-session FL default, background AMA/UMA per meaningful event, one global provider rate limiter shared by roles below documented max (e.g. target 12–15 free requests/minute, tune actual), prioritize FL over background tasks, per-user caps, bounded backlog (e.g. 20 pending) and idempotent dedup. When actual capacity unavailable or rate-limited, immediate Azure scores remain functional; show honest fallback or deferred model result. Honor Retry-After, jitter/backoff, no infinite retries; if request exceeds context/limit, fix input not blindly retry. Before paid fallback explicitly authorize cost, set key-level cap, log and respect privacy/model policy. A shared key is a common billing and rate resource, not per-user resource.

### Model selection and smoke tests

No final model IDs are locked. Select and pin actual available roles after checking model catalog and response quality:
- FL: low latency, sufficient tested context for full bounded normalized session + compact report, multilingual explanation quality, stable output and price.
- AMA: bounded tool or action selection, evidence retrieval/structured proposals, uncertainty reasoning.
- UMA: robust natural-language extraction, schema fidelity, multilingual statements and conflicting preference/expiry handling.
- Use two actual tested model IDs (or more) for portability demo, not just a selector. One provider may serve multiple roles; don't present fixed model calls as autonomous agents. A paid inexpensive fallback should be configured only if allowed; verify exact current price and privacy settings. Free endpoints may not support all parameters. Avoid automatic random free routing for reproducible evaluation unless model/provider actually selected is logged.

## 4. Environment and hosted API integration

Proposed variables (real names depend on code; placeholders only):
```dotenv
AZURE_SPEECH_REGION=centralindia
AZURE_SPEECH_KEY=replace_on_server
DATABASE_URL=replace_on_server
AUTH_ISSUER=replace_on_server
AUTH_AUDIENCE=replace_on_server
OPENROUTER_API_KEY=replace_on_server
OPENROUTER_BASE_URL=https://openrouter.ai/api/v1
ASSESSMENT_MEMORY_MODEL=choose_tested_model_id
FEEDBACK_MODEL=choose_tested_fast_model_id
USER_MEMORY_MODEL=choose_tested_model_id
ALLOW_PAID_FALLBACK=false
FALLBACK_MODEL=choose_verified_model_if_enabled
# Optional later only:
OLLAMA_BASE_URL=http://127.0.0.1:11434
ASSESSMENT_MEMORY_LOCAL_MODEL=qwen3:4b-instruct
```

Configure server environment/secret manager and .env.example without real credentials. Create limited API key for project; keep scope/credit cap, verify usage. Never include key in browser JS or screenshots. Ensure auth/database service credentials remain separate. Install repository's pinned dependencies, migrate database, validate configuration, test Azure and each hosted role on synthetic data. Model adapter should call chat-completions (or other tested compatible endpoint) through one server-side client:
- model ID, schema/tool declarations if supported, context caps, timeout, max output;
- parse JSON, validate before any state mutation;
- handle 429/402/provider errors and rate limiting without unlimited retry; use safe labeled fallback;
- log model/provider actually used, response/queue duration, token totals, schema success and job outcome; no secret/raw private prompts in logs.

For operator only, check key quota from server shell with environment variable already securely loaded:
```bash
curl -s https://openrouter.ai/api/v1/key -H "Authorization: Bearer ${OPENROUTER_API_KEY}"
```
Do not paste outputs with sensitive account/key details into public repo. Public link availability, CORS, TLS and database network should be tested separately. Avoid sending learner data to hosted providers without informed consent and approved policy; use synthetic/developer fixtures for demo.

## 5. Concurrency design

- Use separate logical call priorities and bounded concurrency; Azure SDK blocking calls in bounded executor when needed.
- Immediate metrics available per recording; one FL per completed bounded session by default, based on historical memory snapshot before/independently of AMA. User replies schedule UMA with selected feedback ID; acknowledge receipt quickly and show actual committed status.
- P0 simple persisted tasks and one worker or bounded async executor with explicit recovery/manual retry; no need for Redis/complex queue overnight. Advanced lease/transactional claim, multiple workers, retry scheduling and independent service instances later.
- Both memory agents use short transactional revision checks. Do not hold locks during model request. If two agents read same revision, one commits and the other reloads plus re-evaluates; scopes differ but report must be consistent.
- A background queue reduces user-facing delay, not resource consumption. If 30 seconds/job and one worker, ten simultaneous jobs ideally take up to 300s completion, not measured. Prioritize FL and avoid waiting indefinitely for newest consolidation. Show prior committed memory revision used and "update pending". Re-run FL on explicit request after committed updates using available budget.
- 100 registered users != 100 concurrent speech requests != 100 inference requests. Benchmark 1/5/10/20 clients; do not advertise unmeasured capacity.

## 6. Future Azure VM option — not a submission prerequisite

The earlier portal screenshot showed these monthly compute estimates (not live quotes or actual provisioned VM):

| Candidate | vCPU | RAM | USD/month | Approx hourly at 730h |
|---|---:|---:|---:|---:|
| Standard_D2s_v5 | 2 | 8 GiB | 73.73 | 0.1010 |
| Standard_D4s_v5 | 4 | 16 GiB | 147.46 | 0.2020 |
| Standard_E2s_v5 | 2 | 16 GiB | 94.90 | 0.1300 |

The user reported $100 Azure for Students credits; exact balance/currency and actual eligibility are not verified. Start with D2s_v5 candidate for future **AMA** benchmarking only, no GPU needed for small quantized model. Choose cheaper available CPU alternative if adequate; burstable VMs may throttle sustained compute. Qwen3-4B Instruct Q4 model artifact ~2.5 GB, plus runtime/KV/cache/OS memory; fit and latency unverified. Start with 4096 context and one parallel inference/one model loaded, bounded output, benchmark 8K only if stable. If too slow or memory-bound, try tested 1.7B model or upgrade after measured need. FL stays fast hosted, UMA hosted initially. Background processing doesn't eliminate slow jobs, so plan resource limits and monitor queue time.

### Provision after approval/budget review
1. Student subscription, separate compute RG voxtrace-compute-rg; don't delete existing voxtrace-rg speech resource.
2. Ubuntu Server 24.04 LTS x64 Gen2, Central India if offered, Trusted Launch compatible, Spot off for reliable demos. No GPU assumption. Choose disk, network and availability based on actual portal; SSH public key restricted to approved admin source, private key kept local.
3. Azure Network Security Group allow SSH from approved IPs, only HTTPS public app as needed. No external port 11434, DB or raw app dev port. Host/API TLS. Provision only after confirming quota and full meter estimate.
4. Connect via actual SSH key and public IP (if approved):
```powershell
ssh -i "$HOME\Downloads\voxtrace-ssh-key.pem" azureuser@YOUR_PUBLIC_IP
```
5. Follow official Ollama Linux instructions, inspect/install from trusted source, verify version then pull candidate. No continuous fine-tuning:
```bash
curl -fsSL https://ollama.com/install.sh | sh
ollama pull qwen3:4b-instruct
ollama list
```
Loopback bind. One resident model/one parallel inference; set num_ctx and output cap per call, verify runtime settings. Keep API/worker services and external DB durable with protected TLS. Test actual model adapter through loopback; never expose Ollama unauthenticated. Example local test:
```bash
curl -s http://127.0.0.1:11434/api/chat -H 'Content-Type: application/json' -d '{"model":"qwen3:4b-instruct","messages":[{"role":"user","content":"Return a short test acknowledgment."}],"stream":false,"options":{"num_ctx":4096,"num_predict":64}}'
```
6. Benchmark cold/warm, tokens/sec, actual RAM peak/CPU, average job time and queue, quality of structured proposals, retry/restart. Only then route AMA to local adapter. FL and UMA still use shared memory with scoped permissions. No raw personal data sharing beyond approved providers.

### Cost illustration
At approx $0.101/h D2s_v5: 24 h $2.42, 8 h/day × 30 $24.24, 4 h/day × 30 $12.12, 24 h/day × 30 $72.72; 730 h $73.73. $100 ≈ 990 compute hours **before** other Azure costs. VM compute, disk/IP/network, speech/TTS minutes, DB/monitoring and hosted fallback bills are separate. If actual budget is smaller use scheduled trial windows, not continuous VM. VM compute stops on confirmed Stopped (Deallocated); disk/network can still bill; guest shutdown may remain allocated. No guarantee of free credits or spending hard stop; check cost alerts and remaining credit. OpenRouter funded balance is a separate resource. Avoid deleting existing speech RG accidentally.

## 7. Capacity and deployment validation

- Measure actual number of completed normalized attempts/session, payload tokens including history, context overflow, quality, FL latency, AMA/UMA time and queue.
- Mixed load with synthetic mocks then cost-limited live tests at 1,5,10,20 clients; record p50/p95 API-only vs speech vs FL separately, model calls/session/role, 429s, retries, queue delays, memory revision conflicts, fallback rates, DB saturation, RAM/CPU, costs.
- Two users concurrently, verify strict ownership in HTTP, report/job and all tools; zero leaks. Try a stale job and user deletion, confirm no resurrection; restart and read persisted state.
- Test shared quota pressure and rate-limit recovery; no fake model responses presented as successful.
- Real research only with privacy approvals and monitored budget. Add bigger machine or worker replicas only from measured performance. Use independent AMA capacity for long-term scaling; FL route must respect feedback usability and model limits.

