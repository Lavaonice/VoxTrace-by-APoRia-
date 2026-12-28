# VoxTrace — Landing, Authentication & Passage Generation Diagnostic Report

**Date:** 2026-12-28  
**Branch:** `frontend/Anant`  
**Mode:** Strictly Read-Only Diagnostic Audit (no application, backend, route, or database changes made)

---

## 1. Executive Summary

This diagnostic audit traced three interconnected areas of VoxTrace: Landing Page globe CTA navigation, Authentication & route protection/redirects, and Practice Setup → Passage Generation → Reading Assessment handoff across English (`en-US`), Hindi (`hi-IN`), Spanish (`es-ES`), and French (`fr-FR`).

### Key Findings
1. **Landing Page Language Selection Is Dropped on Every CTA (Frontend Bug — High):** `LandingPage.tsx` updates the hero button label (`Practice {activeLang.name}`), but its Hero CTA (`#L449`), Bottom CTA (`#L964`), and `SlideOutDrawer` CTA (`#L223`) all link statically to `/assess` with no `?lang=`/`?locale=` parameter, no router `state`, and no `savePracticePreferences()` write. Unauthenticated and authenticated users clicking `Practice Hindi` or `Practice Spanish` always land on `/assess` in `en-US` (`English (US)`).
2. **No Route Protection or Post-Auth Redirect Restoration (Frontend Architecture Gap — High):** `App.tsx` (`#L16-L31`) registers `/dashboard`, `/practice`, `/assess`, `/results`, `/progress`, `/ai-coach`, and `/onboarding` without any route guard. Unauthenticated users bypass `/sign-in` completely (`effectiveUserId` falls back to `'local-demo-user'`), and `SignInPage.tsx` (`#L80`) / `RegisterPage.tsx` (`#L106`) always hard-redirect to `/dashboard` or `/onboarding` without restoring intended destinations or language choices.
3. **Passage Generation Works Live When LLM Succeeds, But Free OpenRouter Rate Limits (HTTP 429) Trigger English Fallback for Spanish & French (Backend Bug — High):**
   - When OpenRouter (`google/gemma-4-26b-a4b-it:free`) succeeds (observed in Chrome on `/practice`), `en-US`, `hi-IN`, `es-ES`, and `fr-FR` all generate authentic target-language passages, and `/practice` → `/assess` handoff preserves `locale`, `difficulty`, `passage_id`, `text`, and `meaning_en` accurately.
   - However, when OpenRouter rate-limits (`openrouter HTTP 429: Provider returned error`, observed in live API probes), `backend/agents/pg.py` (`_FALLBACK_PASSAGES`, `#L22-L56`) only contains entries for `en-US`, `ko-KR`, `zh-CN`, `ja-JP`, and `hi-IN`. Because `es-ES` and `fr-FR` are missing, `.get(locale, _FALLBACK_PASSAGES["en-US"])` silently returns **English** text under `locale: "es-ES"` or `"fr-FR"`.
4. **Backend Permits Unauthenticated `X-User-Id` by Default (Backend Config — Medium):** In `backend/api/auth.py` (`#L76-L152`), `ALLOW_DEV_USER_HEADER` is unset in `.env` and defaults to enabled, allowing `X-User-Id: local-demo-user` requests to return HTTP 200 even when Supabase Auth is configured.

---

## 2. Architecture & Data Flow

```text
[LandingPage.tsx]
  ├─ Globe language wheel (activeLang: 'english' | 'hindi' | 'spanish' | 'french' | ...)
  ├─ Hero CTA:   <Link to="/assess">Practice {activeLang.name}</Link>   (drops activeLang, skips /practice)
  ├─ Bottom CTA: <Link to="/assess">Start Practicing</Link>              (drops activeLang, skips /practice)
  └─ Header:     <Link to="/sign-in">Login</Link> / <Link to="/register">Register</Link>

[AuthContext.tsx]
  ├─ session = supabase.auth.getSession() / onAuthStateChange()
  ├─ isAuthenticated = Boolean(user)
  ├─ effectiveUserId = user?.id ?? 'local-demo-user'
  └─ setAuthContext(accessToken, userId) -> api.ts attaches Bearer JWT OR X-User-Id

[App.tsx] (no ProtectedRoute wrapper)
  ├─ /sign-in   -> SignInPage.tsx   -> always navigate('/dashboard')
  ├─ /register  -> RegisterPage.tsx -> always navigate('/onboarding') (or email confirmation notice)
  ├─ /practice  -> PracticeSetupPage.tsx -> POST /api/v1/passages/generate -> sessionStorage + router state -> /assess
  └─ /assess    -> ReadingAssessmentPage.tsx -> reads router state / sessionStorage / ?locale=&lang= -> POST /sessions
```

---

## 3. Confirmed Issues (Detailed)

### Issue 1: Landing Page CTAs Discard Selected Globe Language & Bypass `/practice`
- **Severity:** High
- **Owner:** Frontend
- **Location:** `frontend/src/pages/LandingPage.tsx` (`#L223`, `#L448-L457`, `#L963-L971`)
- **Current Behavior:** Selecting a language on the globe updates `activeLang` and the button text (`Practice Hindi`, `Practice Spanish`), but clicking the Hero CTA, Bottom CTA (`Start Practicing`), or `SlideOutDrawer` CTA navigates statically to `/assess` with no query string, no `state`, and no `savePracticePreferences()` call.
- **Expected Behavior:** Selecting a language on the landing globe should carry that language (`?lang=...` / `?locale=...` and `savePracticePreferences()`) into Practice Setup (`/practice`) or Reading Assessment (`/assess`).
- **Root Cause:** Static `<Link to="/assess">` targets instead of passing `activeLang` state/query parameters.
- **Evidence:** Chrome Journeys A & B both landed on `http://localhost:5174/assess` displaying `ENGLISH (US) · INTERMEDIATE · PASSAGE 01` (`"Artificial intelligence is transforming education."`) after selecting Hindi and Spanish on `/`.
- **Recommended Fix:** Map `activeLang.id` to `locale`, persist via `savePracticePreferences()`, and link Hero/Bottom/Drawer CTAs to `/practice?locale=...` (or `/assess?lang=${activeLang.id}` if direct assessment is intended).
- **Backend Changes Required:** No.

### Issue 2: `/practice`, `/assess`, and App Routes Have No Authentication Guard or Redirect Restoration
- **Severity:** High
- **Owner:** Frontend
- **Location:**
  - `frontend/src/App.tsx` (`#L16-L31`)
  - `frontend/src/context/AuthContext.tsx` (`#L14`, `#L157-L169`)
  - `frontend/src/pages/SignInPage.tsx` (`#L79-L80`, `#L277-L282`)
  - `frontend/src/pages/RegisterPage.tsx` (`#L105-L106`)
- **Current Behavior:**
  - Genuine authentication is identified in `AuthContext.tsx` via `isAuthenticated = Boolean(user)` (backed by Supabase `session` and verified server-side by `backend/api/auth.py` `verify_supabase_token()`).
  - Demo mode is **not** confused inside `AuthContext` (`isAuthenticated: false`, `effectiveUserId: 'local-demo-user'`), and `SignInPage.tsx` explicitly labels `"Continue in demo mode →"`.
  - However, `/practice`, `/assess`, `/dashboard`, `/progress`, `/results`, and `/ai-coach` have **no route protection**. Any unauthenticated user can open `/practice` or `/assess` directly without signing in, silently using `local-demo-user`.
  - When a user *does* go through `/sign-in` or `/register`, `SignInPage.tsx` (`#L80`) hardcodes `navigate('/dashboard', { replace: true })` and `RegisterPage.tsx` (`#L106`) hardcodes `navigate('/onboarding', { replace: true })`. Neither reads `location.state?.from`, `?redirect=`, or preserves any previously selected language.
- **Expected Behavior:** Decide which routes require authentication (e.g. wrap `/practice`, `/assess`, `/dashboard`, etc. in a `RequireAuth` guard unless Demo Mode is explicitly entered), redirect unauthenticated visitors to `/sign-in` with `state={{ from: location }}`, and restore the destination (and selected language) after sign-in.
- **Root Cause:** No `RequireAuth` wrapper in `App.tsx`, and hardcoded navigation targets in `SignInPage.tsx` / `RegisterPage.tsx`.
- **Evidence:** Chrome Journey E navigated directly to `http://localhost:5174/practice` in a fresh unauthenticated context (`isolatedContext=diag-5174`) with zero redirect to `/sign-in`.
- **Recommended Fix:** Add a `RequireAuth` route wrapper (with an explicit opt-in demo session flag if demo access remains supported) and preserve `location.pathname + location.search` across `/sign-in`.
- **Backend Changes Required:** No (optionally set `ALLOW_DEV_USER_HEADER=false` in production `.env`).

### Issue 3: Passage Generator Falls Back to English Text for Spanish (`es-ES`) and French (`fr-FR`) on OpenRouter HTTP 429
- **Severity:** High
- **Owner:** Backend
- **Location:** `backend/agents/pg.py` (`#L22-L56`, `#L100-L148`), `backend/config.py`
- **Current Behavior:** The default PG model `google/gemma-4-26b-a4b-it:free` on OpenRouter intermittently returns `HTTP 429: Provider returned error`. When that happens, `generate_adaptive_passage()` invokes `_fallback_passage()`. `_FALLBACK_PASSAGES` only defines `en-US`, `ko-KR`, `zh-CN`, `ja-JP`, and `hi-IN`. Calling `.get(locale, _FALLBACK_PASSAGES["en-US"])` causes `es-ES` and `fr-FR` requests to return **English text** while reporting `locale: "es-ES"` / `"fr-FR"` and HTTP 200.
- **Expected Behavior:** Every supported locale in `LOCALE_CAPABILITIES` (including `es-ES` and `fr-FR`) should have a native-language fallback passage in `_FALLBACK_PASSAGES` (or fall back to `resolve_passage(locale)` from `backend/speech/locales.py`), and PG should avoid heavily rate-limited free-tier default models when paid/reliable models are configured.
- **Root Cause:** Incomplete `_FALLBACK_PASSAGES` dictionary in `backend/agents/pg.py` (`#L22-L43`) combined with OpenRouter free-tier `429` rate limits.
- **Evidence:** Live API probe (`probe_passages.py`) recorded `llm_error: "openrouter HTTP 429: Provider returned error"` and English fallback text for `es-ES` and `fr-FR` (see Section 6).
- **Recommended Fix:** Add native fallback passages for all 12 supported locales in `backend/agents/pg.py` (or reuse `locales.py` curated passages) and configure a non-429 default PG model.
- **Backend Changes Required:** **Yes** (`backend/agents/pg.py`).

### Issue 4: `PracticeSetupPage.tsx` Shows Fallback Notice via `rationale` Only, Hiding `llm_error`
- **Severity:** Low
- **Owner:** Frontend
- **Location:** `frontend/src/pages/PracticeSetupPage.tsx` (`#L473-L478`, `#L565-L569`)
- **Current Behavior:** When `used_fallback` is `true`, the UI appends `· FALLBACK` to the eyebrow and renders `rationale` (`"Default practice passage (no live LLM response available)."`), but does not surface `llm_error` (e.g., OpenRouter HTTP 429) or warn the user if the fallback text language doesn't match the requested language.
- **Expected Behavior:** Clearly indicate when fallback occurred and why (without breaking layout), and if a language mismatch occurs, prompt the user to retry.
- **Recommended Fix:** Display a concise, non-intrusive notice when `generatedPassage.used_fallback && generatedPassage.llm_error` is present.
- **Backend Changes Required:** No.

### Issue 5: Minor Missing `/favicon.ico` 404 on Initial Load
- **Severity:** Low
- **Owner:** Frontend
- **Location:** `frontend/index.html` / `frontend/public/`
- **Current Behavior:** Browser logs `GET http://localhost:5174/favicon.ico [404 (Not Found)]` console error.
- **Recommended Fix:** Add a favicon asset or inline SVG `<link rel="icon">` in `frontend/index.html`.
- **Backend Changes Required:** No.

---

## 4. Shared Root Causes

1. **Disjoint Language State:** `LandingPage` holds `activeLang` (`'english' | 'hindi' | ...`) locally in React state (`useState`), whereas `DashboardPage`, `PracticeSetupPage`, and `ReadingAssessmentPage` read/write `localStorage['voxtrace.practice_prefs.v1']` (`'en-US' | 'hi-IN' | ...`) via `userPreferences.ts`. There is no shared helper mapping landing globe IDs to BCP-47 locales on CTA click.
2. **Permissive Auth Boundary:** Because `App.tsx` lacks route guards and `backend/api/auth.py` allows `X-User-Id` by default (`ALLOW_DEV_USER_HEADER` unset), unauthenticated journeys never hit `/sign-in`, hiding the missing redirect-restoration logic.
3. **Silent LLM Fallback Mismatch:** `backend/agents/pg.py` returns HTTP 200 even on upstream LLM `429`, masking rate-limit failures behind `_FALLBACK_PASSAGES` which lacks `es-ES` and `fr-FR`.

---

## 5. Results of All Six User Journeys

| Journey | Scenario | Status | Exact Observed Behavior |
|---|---|---|---|
| **A** | Unauthenticated Hindi selection → Hero CTA → Sign In → Practice Setup | **FAILED** (Design/Integration Bug) | Clicking `Practice Hindi` on `/` went directly to `http://localhost:5174/assess` (did **not** redirect to `/sign-in` and skipped `/practice`). Destination displayed `ENGLISH (US) · INTERMEDIATE · PASSAGE 01` (`"Artificial intelligence is transforming education."`). |
| **B** | Unauthenticated Spanish selection → Bottom CTA → Sign In → Practice Setup | **FAILED** (Design/Integration Bug) | Clicking `Start Practicing` (`#cta`) on `/` after selecting Spanish went directly to `http://localhost:5174/assess` (no `/sign-in` redirect). Destination displayed `ENGLISH (US) · INTERMEDIATE · PASSAGE 01`. |
| **C** | Authenticated Hindi selection → Hero CTA → Practice Setup | **BLOCKED** (by genuine-auth test constraint) + **Code-Confirmed Fail** | Live Supabase user creation was not executed to avoid polluting production auth; however, by code inspection (`LandingPage.tsx#L449`), `<Link to="/assess">` is static regardless of `isAuthenticated`, so authenticated users experience the exact same bug as Journey A. |
| **D** | Authenticated French selection → Bottom CTA → Practice Setup | **BLOCKED** (by genuine-auth test constraint) + **Code-Confirmed Fail** | Same as Journey C: `LandingPage.tsx#L964` statically links to `/assess` without `activeLang` regardless of auth state. |
| **E** | Practice Setup → Change language → Generate passage → Verify actual text | **PASSED (Live LLM)** / **FAILED ON FALLBACK** | In Chrome when OpenRouter succeeded, all 4 languages generated genuine target-language passages (`en-US`, `hi-IN`, `es-ES`, `fr-FR`). In API probe when OpenRouter returned `429`, `es-ES` and `fr-FR` fell back to **English** text. |
| **F** | Practice Setup → Start assessment → Verify passage & metadata preservation | **PASSED** | From generated French preview on `/practice`, clicking `Start Practice with Passage` navigated to `/assess?locale=fr-FR&difficulty=intermediate&passage_id=pg-aad75f325eff`, preserving exact French text, translation, `FRENCH · INTERMEDIATE · PASSAGE 01` header, and `0 / 35 WORDS RECOGNIZED`. |

---

## 6. Language-Specific Passage Generation Evidence (4 Languages)

### 6A. Live Chrome `/practice` Test (Upstream LLM Succeeded — `used_fallback: false`)
All 4 tested at `Intermediate`, `Medium`, no topic:
- **English (`en-US`):** `"The weather is quite pleasant today, but the wind is a bit chilly. It is important to wear a light jacket if you go outside. Life is much better when you are prepared."`
- **Hindi (`hi-IN`):** `"आजकल के समय में तकनीक हमारे जीवन का एक महत्वपूर्ण हिस्सा बन गई है। इसके बिना दैनिक कार्यों को पूरा करना बहुत कठिन हो गया है। हमें इसका सही और संतुलित उपयोग करना सीखना चाहिए।"` (Target Hindi Devanagari + English translation)
- **Spanish (`es-ES`):** `"El próximo verano, viajaré a las montañas para disfrutar del aire puro. Espero encontrar senderos interesantes y ver paisajes espectaculares, aunque el clima sea un poco impredecible durante la temporada."` (Target Spanish + English translation)
- **French (`fr-FR`):** `"Chaque matin, je marche dans le parc pour profiter du calme. L'air est frais et les oiseaux chantent joyeusement dans les arbres verts. C'est un moment de paix avant de commencer ma journée de travail."` (Target French + English translation)

### 6B. Live Backend API Probe (`POST /api/v1/passages/generate`, Upstream OpenRouter Returned `429` — `used_fallback: true`)
Request payload template:
```json
{"locale": "<locale>", "difficulty": "intermediate", "target_length_words": 36, "topic": "Travel"}
```
Actual responses observed (`HTTP 200` on all 4, `model_id: "google/gemma-4-26b-a4b-it:free"`, `llm_error: "openrouter HTTP 429: Provider returned error"`):
- **`en-US`** (`pg-4c48942a2ebf`): `"Clear communication grows through steady daily reading and thoughtful pauses between key ideas."` (English fallback — **13 words**, ignores `target_length_words: 36` & `topic: "Travel"`)
- **`hi-IN`** (`pg-c48b3246f2a5`): `"हर दिन धीरे और स्पष्ट रूप से पढ़ने से उच्चारण और प्रवाह दोनों बेहतर होते हैं।"` (Hindi fallback — **15 words**, ignores `target_length_words: 36` & `topic: "Travel"`)
- **`es-ES`** (`pg-3da95af48d08`): `"Clear communication grows through steady daily reading and thoughtful pauses between key ideas."` (**BUG: English text returned for `es-ES`**)
- **`fr-FR`** (`pg-8af7f340ad3d`): `"Clear communication grows through steady daily reading and thoughtful pauses between key ideas."` (**BUG: English text returned for `fr-FR`**)

---

## 7. Prioritized Recommended Fixes & Backend Dependencies

| Priority | Item | Side | Backend Dependency? |
|---|---|---|---|
| **P0** | Pass selected globe language (`locale` + `savePracticePreferences()`) from `LandingPage.tsx` Hero, Bottom, and Drawer CTAs into `/practice` (or `/assess`). | Frontend | No |
| **P0** | Add native fallback passages for `es-ES`, `fr-FR`, and all remaining locales in `backend/agents/pg.py` `_FALLBACK_PASSAGES` (or fall back to `locales.py` curated passages) and use a reliable default PG model. | Backend | **Yes** (`backend/agents/pg.py`) |
| **P1** | Add route protection (`RequireAuth`) for authenticated workspace routes in `App.tsx` (with explicit Demo Mode handling) and restore `location.state.from` + language context after `/sign-in` and `/register`. | Frontend | No |
| **P2** | Surface `llm_error` clearly in `PracticeSetupPage.tsx` when `used_fallback` is true so rate-limit fallbacks are transparent. | Frontend | No |
| **P3** | Add a favicon in `frontend/index.html` / `frontend/public/` to eliminate the `/favicon.ico` 404 console error. | Frontend | No |
