# Agent Roles, Read-Only Services & Exact Behavior — v0.5

[Index](README.md) · [Architecture](ARCHITECTURE.md) · [Memory](MEMORY_DESIGN.md)

> **v0.5 code-verified reference (`main` @ `397ceef`):** Documents the exact prompts, token budgets, tool loops, allowlists, fallbacks, and observed runtime issues in `backend/agents/` and `backend/config.py`.

## 0. Current Role Allocation (`backend/config.py`)

| Role | File | Provider Default | Model Default | `max_tokens` | `disable_reasoning` | Memory Access | Fallback on LLM failure |
| --- | --- | --- | --- | ---: | :---: | --- | --- |
| **AMA** | `backend/agents/ama.py` | `openrouter` | `nvidia/nemotron-3.5-super-vl:free` | `1500` | `True` | Scoped read (`evidence_units`, `report`); commits `candidate` hypotheses | `_fallback_decision()` (deterministic pattern summary or `defer`) |
| **UMA** (reply job) | `backend/agents/uma.py` (`run_user_memory_agent`) | `openai` | `gpt-5.4-mini-2026-03-17` | `700` | `False` | Scoped read (`report`, non-invalidated `feedback_text`); commits facts/disputes | `_fallback_parse_reply()` (regex extractor + clarification/noop) |
| **UMA** (AI Tutor) | `backend/agents/uma.py` (`run_uma_coach_turn`) | `openai` | `gpt-5.4-mini-2026-03-17` | `700` | `False` | Scoped read (`report`, non-invalidated `feedback_text`); silently commits facts/disputes | **None** — raises `CoachLLMError` → HTTP `503 "LLM connection is not working."` |
| **FL** | `backend/agents/fl.py` | `openrouter` | `nvidia/nemotron-3.5-super-vl:free` | `900` | `True` | Read-only (no `MemoryService` or DB handle) | `_deterministic_feedback()` |
| **PG** | `backend/agents/pg.py` | `openrouter` | `nvidia/nemotron-3.5-lightning:free` (paid retry: `google/gemma-4-26b-a4b-it`) | `500` | `True` | Read-only stateless (no `MemoryService` or DB handle) | Single retry on `PG_PAID_FALLBACK_MODEL`; **no hardcoded passage** → HTTP `503 "LLM connection is not working."` |

> **Allowlisted models (`PROVIDER_MODEL_ALLOWLIST` in `backend/config.py:14-35`):**
> - `openrouter`: `nvidia/nemotron-3.5-super-vl:free`, `nvidia/nemotron-3.5-lightning:free`, `nvidia/nemotron-3-ultra-550b-a55b`, `nvidia/nemotron-3-ultra-550b-a55b:free`, `google/gemma-4-31b-it`, `google/gemma-4-31b-it:free`, `google/gemma-4-26b-a4b-it`, `google/gemma-4-26b-a4b-it:free`, `nvidia/nemotron-3-super-120b-a12b`, `openai/gpt-4o-mini`, `google/gemini-2.0-flash-001`
> - `openai`: `gpt-5.4-mini-2026-03-17`, `gpt-5.4-mini`
> - `fallback`: `deterministic/fallback`

`MultiProviderLLMClient.complete_json()` (`backend/llm/adapter.py`) automatically uses `max_completion_tokens` (and omits `temperature`) for OpenAI `gpt-5*` models, sends `reasoning: {"enabled": false}` on OpenRouter when `disable_reasoning=True`, retries once on HTTP `429`/`500`/`502`/`503`/`504`, and strips `reasoning` or `response_format` on HTTP `400` retry.

---

## 1. AMA — Assessment Memory Agent (`backend/agents/ama.py`)

**Trigger:** `POST /api/v1/sessions/{session_id}/complete` enqueues one job (`idempotency_key = ama:{session_id}:v{snapshot_version}`).

**Pre-loop retrieval (deterministic):**
1. Reads `memory.build_compact_report(owner_id, locale)` (including UMA's `active_goals` → bidirectional sharing, recorded in `trace["read_user_goal_ids"]`).
2. Calls `find_recurring_word_patterns(memory.db, owner_id=owner_id, locale=locale, min_observations=2)` (`low_score_threshold=75.0`, `high_score_threshold=85.0`).
3. Sets `has_named_phonemes = locale in ("en-US", "zh-CN")`.

**Bounded inspect-then-decide loop (`run_ama_loop`):**
- Runs only if provider is configured, `model_id != "deterministic/fallback"`, and `patterns` is non-empty.
- Up to `max_steps = 6` JSON calls; accumulates `latency_ms` and `usage` (`prompt_tokens`, `completion_tokens`, `total_tokens`).
- Exposes **only the top 5 candidates** (`feature_key`, `surface`, `support_count`, `refute_count`) + `active_goals` + `steps_so_far`.
- Two allowlisted read tools (executed server-side inside `(owner_id, locale)` scope):
  - `get_history`: returns up to 20 rows from `evidence_units` (`evidence_id`, `accuracy_score`, `error_type`, `created_at`) for the requested `feature_key` and records them in `seen[key]`.
  - `get_hypothesis`: returns matching entries from `report["active_hypotheses"]`.
- Final actions: `upsert_candidate`, `defer`, or `noop`.
- **Grounding enforcement (`ama.py:124-131`):** `upsert_candidate` is **rejected inside the loop** unless `support_evidence_ids` is non-empty AND `(support | refute) <= seen[key]`. The model cannot fabricate or cite uninspected evidence IDs.
- Commits via `memory.apply_assessment_hypothesis(..., status="candidate")` with optimistic CAS (`expected_revision`). `RevisionConflictError` returns `status: "canceled"`.

**Note:** AMA currently writes only `status="candidate"` (not `invalidated`). User deletion/invalidation goes through `MemoryService`.

---

## 2. UMA — User Memory Agent (`backend/agents/uma.py`)

UMA serves **two endpoints** over the same shared `MemoryService`:

### 2A. Post-feedback reply job (`run_user_memory_agent`)
**Trigger:** `POST /api/v1/feedback/{feedback_id}/reply` (`idempotency_key = uma:{feedback_id}:{client_message_id}`).

- Reads `memory.build_compact_report(owner_id, locale, as_of=as_of)` (recording `read_hypothesis_ids` in `trace` — bidirectional sharing).
- Fetches `feedback_text` strictly with **`AND invalidated = 0`** (`uma.py:255`) so deleted memory referenced by an invalidated feedback artifact is never fed back to the LLM.
- Allowed canonical keys enforced in Python (`uma.py:365-370`):
  - `explanation_language` (ISO 639-1)
  - `practice_focus` (`fluency`, `accuracy`, `completeness`, `pronunciation`, `pacing`)
  - `feedback_tone` (`concise`, `encouraging`, `detailed`)
  - `difficulty_preference` (`beginner`, `intermediate`, `advanced`)
- Actions: `propose_fact_changes`, `dispute_hypothesis`, `clarification`, `noop`. Invalid/unlisted keys are filtered out; if none remain, returns `clarification` (`"What would you like me to remember?"`).
- **Deterministic fallback (`_fallback_parse_reply`):**
  - Incidental chatter (`thanks`, `ok`, `hi`, etc.) → `noop`.
  - Prompt injection / cross-user phrases (`_INJECTION_RE`) → `noop`.
  - `forget`/`delete`/`remove`/`erase` → `clarification` (never guesses destructive deletes).
  - Dispute phrases (`_DISPUTE_RE`): disputes directly if exactly 1 active hypothesis; asks `clarification` listing up to 5 `feature_key` options if multiple (or none).
  - Extracts `explanation_language` + `practice_focus` (with relative day/week durations converted to `duration_days`).

### 2B. Live 5-turn AI Tutor (`run_uma_coach_turn`)
**Trigger:** `POST /api/v1/coach/chat` (powers `/ai-coach`).

- Hard cap: **`UMA_COACH_MAX_TURNS = 5`** learner turns per conversation (enforced server-side from `history`; returns `turn_limit_reached: true` without invoking the LLM once 5 user turns already exist).
- Reads `compact_report` + optional `latest_feedback_text` (also guarded by **`AND invalidated = 0`** at `uma.py:519`).
- Sends `history[-10:]`, `turn_number`, `max_turns`, `learner_message`, and `private_learner_context` (`explanation_language`, `active_preferences`, `active_goals`, up to 5 `active_observations`).
- **Privacy/UX rules in prompt:** natural 1–4 sentence reply; never mention JSON, internal IDs, revision numbers, model names, or "I saved X to memory".
- **Response schema:** returns **only** `{ reply, turns_used, max_turns, turn_limit_reached, memory_updated }` — no `model_id`, no `revision`, no raw memory payload.
- **Silent memory extraction:** unless `_INJECTION_RE` matches `message_text`, validates `memory_changes` against the same 4 `allowed_keys` and persists via `memory.apply_user_fact_changes()`; validates `dispute_hypothesis_id` against `valid_hyp_ids` and persists via `memory.record_dispute()`. CAS/validation exceptions inside the silent write are swallowed so the coaching reply still succeeds.
- **No fake reply:** if provider is unconfigured, `model_id == "deterministic/fallback"`, JSON parsing fails, or `reply` is empty → raises `CoachLLMError` → HTTP `503 "LLM connection is not working."`.

---

## 3. FL — Feedback Layer (`backend/agents/fl.py`)

- Strictly read-only: receives `llm`, `locale`, `provider`, `model_id`, `current_attempts`, `historical_report`, and `mode` (`"memory_backed"` or `"no_memory"`). Has **no** DB or `MemoryService` reference.
- In `no_memory` mode, `effective_report = None`, `based_on_revision = 0`, `referenced_memory_ids = []`.
- Sends `feedback-context/1` with **`coverage_mode: "full_normalized_session"`**, `attempt_count`, full `current_session_attempts`, and `historical_report`.
- `max_tokens=900`, `disable_reasoning=True` (prevents hidden reasoning tokens from exhausting the completion budget on OpenRouter Nemotron 3.5).
- Returns `feedback/1` with `feedback_text`, `limitations`, `next_suggestion`, `provider`, `model_id`, `latency_ms`, `usage`, `used_fallback`, `status`, and `llm_error`.
- **Fallback (`_deterministic_feedback`):** builds a factual summary from `pronunciation`/`fluency` averages, missing-phoneme / transcript-alignment warnings, `explanation_language`, `active_goals`, and top hypothesis (noting `(disputed by learner)` when `disputed` is true).
- **Important note on context chunking:** `fl.py` does not currently implement automatic session chunking/rollup if a very large session exceeds model context.

---

## 4. PG — Passage Generator (`backend/agents/pg.py`)

- Strictly read-only stateless content generator: receives `llm`, `locale`, `difficulty`, `target_length_words`, `topic`, `provider`, `model_id`, `paid_fallback_model`, and `historical_report`.
- Clamps `target_length_words` to **`[6, 80]`** (`pg.py:89`).
- Calls `_try_generate()` with `max_tokens=500`, `temperature=0.4`, `disable_reasoning=True`.
- **Retry policy (no hardcoded passages):**
  1. Try primary `(provider, model_id)` (`nvidia/nemotron-3.5-lightning:free`).
  2. If that fails (unconfigured, `used_fallback`, invalid JSON, or empty `text`) and `paid_fallback_model` differs from `model_id`, retry **once** with `paid_fallback_model` (`google/gemma-4-26b-a4b-it`).
  3. If both fail, raise `PassageGenerationError("LLM connection is not working.")` → FastAPI returns HTTP `503`.
- Returns `generated-passage/1` including `used_fallback: False` and `used_paid_fallback: bool`.

### Known Issue Observed in Live Testing (`2026-12-29`)
- `PG_SYSTEM_PROMPT` (`pg.py:12`) only gives weak guidance (*"Match the requested target length (approximate number of words or sentences)."*), and `pg.py` performs **no post-generation word-count validation or retry**.
- In `backend/voxtrace.db`, `nvidia/nemotron-3.5-lightning:free` (`n=12`) averaged **`15.8` words** (min `9`, max `39`) vs. `google/gemma-4-26b-a4b-it` (`n=19`, avg `23.3`, max `65`), and collapsed into short single sentences repeating committed hypothesis words (e.g., 5/6 `en-US` passages starting with `"The integrity of the structure..."` and short repetitive Hindi clauses).
- In a clean live test without memory hypotheses, `nemotron-3.5-lightning:free` returned `14` words for `target=18`, `18` words for `target=36`, and `62` words for `target=64`.
- `max_tokens=500` is also tight when generating longer passages in non-Latin scripts alongside `meaning_en`, `target_features`, and `rationale` JSON.
