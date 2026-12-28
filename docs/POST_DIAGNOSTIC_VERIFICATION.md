# VoxTrace — Post-Diagnostic Verification Report

**Date:** 2026-12-28  
**Branch:** `frontend/Anant` (`HEAD` at `fa499d7`)  
**Scope:** Strictly read-only verification of the current workspace against [LANDING_AUTH_AND_PASSAGE_GENERATION_DIAGNOSTIC.md](file:///e:/Anant/Aiproject/VoxTrace-by-APoRia-/docs/LANDING_AUTH_AND_PASSAGE_GENERATION_DIAGNOSTIC.md). Zero application or backend files were modified.

---

## 1. Git History & Workspace Diff Check

- **`git log -n 5 --oneline`:**
  - `fa499d7` — `auth: integrate Supabase Auth across backend and frontend with per-user cache isolation` (current `HEAD`)
  - `ff0a252` — `Merge pull request #5 from Lavaonice/trial/backend-first-run`
  - `b19d61c` — `Merge remote-tracking branch 'origin/frontend/Anant' into trial/backend-first-run`
  - `a531e13` — `Merge remote-tracking branch 'origin/frontend/Anant' into trial/backend-first-run`
  - `515761c` — `Merge pull request #4 from Lavaonice/trial/backend-first-run`
- **`git status -s`:**
  - No commits or source edits occurred after `docs/LANDING_AUTH_AND_PASSAGE_GENERATION_DIAGNOSTIC.md` was created.
  - Modified tracked files (`M`) remain strictly the 8 frontend integration-fix files from the prior audit (`PracticeSetupPage.tsx`, `ReadingAssessmentPage.tsx`, `SpeechAssessmentResultsPage.tsx`, `SignInPage.tsx`, `RegisterPage.tsx`, `AiCoachPage.tsx`, `useLearningProfile.ts`, `learningProfileService.ts`), none of which alter `LandingPage.tsx`, `App.tsx`, or `backend/agents/pg.py`.
  - **Explanation of why the app "appeared to work":** When OpenRouter's free-tier model (`google/gemma-4-26b-a4b-it:free`) did not rate-limit during a single Chrome session on `/practice`, `en-US`, `hi-IN`, `es-ES`, and `fr-FR` returned live target-language passages. Re-testing in two subsequent rounds immediately reproduced `HTTP 429` and the English fallback bug.

---

## 2. Finding-by-Finding Verification Matrix

| # | Original Diagnostic Finding | Current Status | Evidence Summary |
|---|---|---|---|
| **1** | Landing Page CTAs (`Practice {activeLang.name}`, Bottom `Start Practicing`, Drawer `Start Practicing`) link statically to `/assess`, dropping selected globe language and skipping `/practice`. | **STILL PRESENT** | `LandingPage.tsx` `#L223`, `#L449`, `#L964` still hardcode `to="/assess"` / `primaryCtaTo="/assess"`. Chrome Journeys A & B landed on `/assess` with `ENGLISH (US)`. |
| **2a** | `/practice`, `/assess`, and app workspace routes have no route protection (`RequireAuth`). | **STILL PRESENT** | `App.tsx` `#L16-L31` renders all routes directly with no auth wrapper; Chrome opened `/practice` unauthenticated without redirect. |
| **2b** | `SignInPage.tsx` / `RegisterPage.tsx` do not restore intended destination or selected language after auth. | **STILL PRESENT** | `SignInPage.tsx#L80` hardcodes `navigate('/dashboard', { replace: true })`; `RegisterPage.tsx#L106` hardcodes `navigate('/onboarding', { replace: true })`. |
| **2c** | Authenticated journeys C & D (Hindi Hero CTA, French Bottom CTA after genuine Supabase login). | **UNVERIFIED IN LIVE CHROME (BLOCKED)** / **STILL PRESENT BY CODE** | Genuine Supabase user creation/login was not executed in Chrome; however, `LandingPage.tsx#L449` and `#L964` are static links independent of `isAuthenticated`, so the exact same bug applies. |
| **3** | `POST /api/v1/passages/generate` falls back to English text for `es-ES` and `fr-FR` when OpenRouter returns HTTP 429 (`_FALLBACK_PASSAGES` missing Spanish & French). | **STILL PRESENT (INTERMITTENT ON LIVE LLM, 100% REPRODUCIBLE ON FALLBACK)** | `backend/agents/pg.py#L22-L56` still lacks `es-ES` and `fr-FR` in `_FALLBACK_PASSAGES`. Live API Rounds 1 & 2 both hit `openrouter HTTP 429` and returned English text for `es-ES` and `fr-FR`; `deterministic/fallback` reproduced it 100%. |
| **4** | `PracticeSetupPage.tsx` does not surface `llm_error` when `used_fallback` is true. | **STILL PRESENT** | `PracticeSetupPage.tsx#L473-L478`, `#L565-L569` render `· FALLBACK` and `rationale`, not `llm_error`. |
| **5** | Missing `/favicon.ico` causes a 404 console error. | **STILL PRESENT** | Observed `GET http://localhost:5174/favicon.ico [404]` in Chrome console. |

---

## 3. Current Source-Code Evidence

1. **All Three Landing-Page CTAs (`frontend/src/pages/LandingPage.tsx`):**
   - **SlideOutDrawer CTA (`#L223`):** `primaryCtaTo="/assess"` (does not pass `activeLang` or route to `/practice`).
   - **Hero CTA (`#L448-L457`):** `<Link to="/assess">` wrapping `<span>Practice {activeLang.name}</span>` (does not pass `?lang=`, `?locale=`, router `state`, or call `savePracticePreferences()`).
   - **Bottom CTA (`#L963-L971`):** `<Link to="/assess">` wrapping `<span>Start Practicing</span>` (does not pass `activeLang` or route to `/practice`).
2. **Route Protection & Auth Redirects:**
   - **`frontend/src/App.tsx` (`#L16-L31`):** All routes (`/dashboard`, `/practice`, `/assess`, `/results`, `/progress`, `/ai-coach`, `/onboarding`) are direct `<Route>` elements without an auth guard.
   - **`frontend/src/pages/SignInPage.tsx` (`#L79-L80`):** Hardcodes `navigate('/dashboard', { replace: true })` (no `location.state?.from` or language restoration).
   - **`frontend/src/pages/RegisterPage.tsx` (`#L105-L106`):** Hardcodes `navigate('/onboarding', { replace: true })`.
3. **Passage Generator Fallback Dictionary (`backend/agents/pg.py`):**
   - **`#L22-L43` (`_FALLBACK_PASSAGES`):** Defines keys `"en-US"`, `"ko-KR"`, `"zh-CN"`, `"ja-JP"`, and `"hi-IN"` only.
   - **`#L52` (`_fallback_passage`):** `base = _FALLBACK_PASSAGES.get(locale, _FALLBACK_PASSAGES["en-US"])` silently defaults `"es-ES"` and `"fr-FR"` to English.

---

## 4. Live Multi-Round Passage Generation & Chrome Results

### 4A. Multi-Round Live API Verification (`POST /api/v1/passages/generate`)
Tested on `127.0.0.1:8013` with payload `{"locale": "<loc>", "difficulty": "intermediate", "target_length_words": 30, "topic": "Travel"}`:

- **Round 1 & Round 2 (all 8 calls):** All 8 calls returned `HTTP 200` with `status: "fallback"`, `used_fallback: true`, and `llm_error: "openrouter HTTP 429: Provider returned error"`:
  - `en-US`: `'Clear communication grows through steady daily reading and thoughtful '` (English)
  - `hi-IN`: `'हर दिन धीरे और स्पष्ट रूप से पढ़ने से उच्चारण और प्रवाह दोनों बेहतर हो'` (Hindi)
  - `es-ES`: `'Clear communication grows through steady daily reading and thoughtful '` (**English text returned for `es-ES`**)
  - `fr-FR`: `'Clear communication grows through steady daily reading and thoughtful '` (**English text returned for `fr-FR`**)

### 4B. Reproducible Deterministic Fallback Verification (`provider="fallback"`, `model_id="deterministic/fallback"`)
Calling `generate_adaptive_passage()` directly reproduced the exact same bug:
- `en-US` → English fallback text
- `hi-IN` → Hindi fallback text
- `es-ES` → English fallback text (`"Clear communication grows through steady daily reading and thoughtful pauses between key ideas."`)
- `fr-FR` → English fallback text (`"Clear communication grows through steady daily reading and thoughtful pauses between key ideas."`)

### 4C. Chrome Browser Verification (`http://localhost:5174/`, fresh unauthenticated context)
- **Landing → Hero CTA (`Practice Hindi`):** Landed on `/assess` with `ENGLISH (US) · INTERMEDIATE · PASSAGE 01` (`"Artificial intelligence is transforming education."`).
- **Landing → Bottom CTA (`Start Practicing` after selecting Spanish):** Landed on `/assess` with `ENGLISH (US) · INTERMEDIATE · PASSAGE 01`.
- **Direct `/practice` access:** Allowed without authentication. During that Chrome window when OpenRouter did not return `429`, `en-US`, `hi-IN`, `es-ES`, and `fr-FR` generated native passages, and `Start Practice with Passage` carried `fr-FR` (`pg-aad75f325eff`) cleanly to `/assess?locale=fr-FR&difficulty=intermediate&passage_id=pg-aad75f325eff`.

---

## 5. Remaining Issues & Recommended Next Steps

1. **Fix Landing Page CTAs (`frontend/src/pages/LandingPage.tsx`) [P0 — Frontend]:** Map `activeLang.id` to BCP-47 locale, call `savePracticePreferences()`, and link Hero, Bottom, and Drawer CTAs to `/practice?locale=...` (or `/assess?lang=...` if direct assessment is desired).
2. **Fix Backend Passage Fallback Coverage (`backend/agents/pg.py`) [P0 — Backend]:** Add native fallback passages for `es-ES`, `fr-FR`, and all other supported locales in `_FALLBACK_PASSAGES` (or fall back to `resolve_passage(locale)` in `backend/speech/locales.py`) and switch away from rate-limited free-tier default models.
3. **Implement Route Protection & Post-Auth Redirect Restoration (`App.tsx`, `SignInPage.tsx`, `RegisterPage.tsx`) [P1 — Frontend]:** Add a `RequireAuth` wrapper (preserving explicit Demo Mode opt-in if desired) and restore `location.state.from` + selected language after authentication.
4. **Surface `llm_error` in Practice Setup Preview (`PracticeSetupPage.tsx`) [P2 — Frontend]:** Display an informative retry notice when `used_fallback && llm_error` is present.
5. **Add Favicon (`frontend/index.html` / `frontend/public/`) [P3 — Frontend]:** Resolve the `/favicon.ico` 404 console error.
