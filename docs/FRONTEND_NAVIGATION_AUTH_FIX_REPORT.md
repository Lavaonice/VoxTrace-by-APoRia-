# VoxTrace — Fix 1: Landing Page Navigation, Authentication & Language Persistence Report

**Date:** 2026-12-28  
**Branch:** `frontend/Anant`  
**Scope:** Frontend-only repair of landing-page CTA navigation, globe language persistence, route protection, and explicit Demo Mode separation. Zero backend files, API schemas, or database schemas were modified.

---

## 1. Root Causes Fixed

1. **Landing-Page CTAs Bypassed `/practice` and Dropped Globe Language:**
   - All three landing-page practice CTAs (`Practice {activeLang.name}` hero button, bottom `Start Practicing` button, and `SlideOutDrawer` `Start Practicing` button) previously used static `<Link to="/assess">` targets without persisting `activeLang` or checking authentication.
2. **Unprotected Workspace Routes & Implicit Demo Fallback:**
   - `App.tsx` previously rendered `/dashboard`, `/practice`, `/assess`, `/results`, `/progress`, `/ai-coach`, and `/onboarding` with no authentication guard, allowing unauthenticated visitors to bypass `/sign-in` silently into `'local-demo-user'`.
   - Demo Mode had no explicit opt-in session state separate from genuine Supabase authentication.

---

## 2. Files Created & Modified

| File | Role of Change |
|---|---|
| [userPreferences.ts](file:///e:/Anant/Aiproject/VoxTrace-by-APoRia-/frontend/src/services/userPreferences.ts#L28-L55) | Added `GLOBE_LANG_TO_LOCALE`, `resolveLocaleFromGlobeLang()`, and `saveSelectedPracticeLocale()` to map landing globe language IDs to backend BCP-47 locales (`en-US`, `hi-IN`, `es-ES`, `fr-FR`, `de-DE`, `ja-JP`, `ko-KR`, `zh-CN`, `ar-SA`, `ru-RU`, with safe `en-US` fallback for unconfigured locales) and persist into `voxtrace.practice_prefs.v1` without overwriting difficulty. |
| [AuthContext.tsx](file:///e:/Anant/Aiproject/VoxTrace-by-APoRia-/frontend/src/context/AuthContext.tsx#L15-L185) | Added explicit `isDemoMode` state backed by `sessionStorage['voxtrace.demo_mode.v1']` (`enterDemoMode()`, `exitDemoMode()`), automatically cleared on genuine Supabase sign-in or sign-out so Demo Mode is never confused with `isAuthenticated`. |
| [ProtectedRoute.tsx](file:///e:/Anant/Aiproject/VoxTrace-by-APoRia-/frontend/src/components/auth/ProtectedRoute.tsx) *(new)* | Route guard protecting workspace routes (`/onboarding`, `/dashboard`, `/practice`, `/assess`, `/results`, `/progress`, `/ai-coach`). Respects `authLoading` before deciding, allows access when `isAuthenticated || isDemoMode`, and redirects otherwise to `/sign-in`. |
| [App.tsx](file:///e:/Anant/Aiproject/VoxTrace-by-APoRia-/frontend/src/App.tsx) | Wrapped protected workspace routes in `<ProtectedRoute>`, keeping `/`, `/sign-in`, `/register`, and `/legacy-assess` accessible as intended. |
| [SignInPage.tsx](file:///e:/Anant/Aiproject/VoxTrace-by-APoRia-/frontend/src/pages/SignInPage.tsx) | Preserved unconditional `/dashboard` redirect on real sign-in, and wired explicit `Continue in demo mode →` and `Open Demo Dashboard →` buttons to `enterDemoMode()` before navigating to `/dashboard`. |
| [SlideOutDrawer.tsx](file:///e:/Anant/Aiproject/VoxTrace-by-APoRia-/frontend/src/components/layout/SlideOutDrawer.tsx) | Added optional `onPrimaryCtaClick` callback so the landing-page drawer `Start Practicing` CTA executes the unified practice-entry flow. |
| [LandingPage.tsx](file:///e:/Anant/Aiproject/VoxTrace-by-APoRia-/frontend/src/pages/LandingPage.tsx) | Added `handlePracticeEntry()` (`saveSelectedPracticeLocale(resolveLocaleFromGlobeLang(activeLang.id))`, then `navigate('/practice', { state: { locale } })` if `isAuthenticated` else `navigate('/sign-in')`) and wired all three CTAs (Hero, Bottom, and `SlideOutDrawer`) to it. |
| [PracticeSetupPage.tsx](file:///e:/Anant/Aiproject/VoxTrace-by-APoRia-/frontend/src/pages/PracticeSetupPage.tsx#L126-L134) | Added `location.search` (`?locale=`) and `location.state?.locale` precedence ahead of `loadPracticePreferences()` so direct authenticated arrival or Dashboard navigation preselects the selected language reliably. |

---

## 3. Language Mapping & Persistence Behavior

- Selecting a language on the landing globe updates `activeLang` without altering existing globe animations or styling.
- Clicking any of the three Practice CTAs resolves `activeLang.id` via `resolveLocaleFromGlobeLang()` and calls `saveSelectedPracticeLocale(targetLocale)` (`localStorage['voxtrace.practice_prefs.v1']`).
- **Unauthenticated flow:** Navigates to `/sign-in`. After sign-in (or explicit Demo Mode entry), `/dashboard` reads `loadPracticePreferences()` and displays the saved language; clicking `Start Practicing` opens `/practice` with that language preselected.
- **Authenticated flow:** Navigates directly to `/practice` with `{ state: { locale: targetLocale } }` and persisted `voxtrace.practice_prefs.v1`.
- Changing the language manually inside `/practice` continues to update `savePracticePreferences({ locale: selectedLocale, difficulty })`.

---

## 4. Authentication Behavior: Before vs. After

| Aspect | Before Fix 1 | After Fix 1 |
|---|---|---|
| Landing Practice CTAs (unauthenticated) | Navigated directly to `/assess` in `en-US`. | Persist selected globe locale and navigate to `/sign-in`. |
| Landing Practice CTAs (authenticated) | Navigated to `/assess` without selected language. | Persist selected globe locale and navigate to `/practice` with preselected language. |
| Direct visit to `/practice`, `/assess`, `/dashboard` (unauthenticated) | Allowed full access silently using `local-demo-user`. | Redirects to `/sign-in` once `authLoading` resolves. |
| Sign-in destination | `/dashboard` | Preserved: always `/dashboard` (with selected language intact). |
| Demo Mode | Implicit fallback without explicit opt-in boundary. | Explicit opt-in (`sessionStorage['voxtrace.demo_mode.v1']`) via `Continue in demo mode →`, automatically cleared on real Supabase sign-in/sign-out. |

---

## 5. TypeScript, Build & Chrome Verification Results

### Automated Checks
- **`cd frontend && npm run typecheck`:** Passed (`tsc --noEmit`, 0 errors).
- **`cd frontend && npm run build`:** Passed (`vite build` succeeded in `5.36s`, `593` modules transformed).

### Real Chrome Browser Verification (`http://localhost:5175/`, fresh isolated contexts)
- **Test A — Unauthenticated Hero CTA (Hindi):** **PASSED (Demo Mode survival)**  
  Selected `Hindi` -> clicked `Practice Hindi` -> navigated to `/sign-in` -> clicked `CONTINUE IN DEMO MODE →` -> `/dashboard` displayed `Hindi` -> `Start Practicing` -> `/practice` preselected `Hindi` (`HINDI · INTERMEDIATE · MEDIUM`). *(Note: Demo Mode was used after `/sign-in` redirect; genuine Supabase sign-in was not executed.)*
- **Test B — Unauthenticated Bottom CTA (Spanish) + Drawer CTA (French):** **PASSED (Demo Mode survival)**  
  Selected `Spanish` -> clicked Bottom `Start Practicing` -> `/sign-in` -> `CONTINUE IN DEMO MODE →` -> `/dashboard` (`Spanish (Spain)`) -> `Start Practicing` -> `/practice` (`SPANISH (SPAIN) · INTERMEDIATE · MEDIUM`). Drawer `Start Practicing` after selecting `French` also navigated to `/sign-in`.
- **Test E — Direct Protected-Route Access:** **PASSED**  
  Direct navigation to `/practice`, `/assess`, and `/dashboard` in a fresh unauthenticated context all redirected immediately to `/sign-in` until `CONTINUE IN DEMO MODE →` was clicked.
- **Tests C & D — Authenticated Hero & Bottom CTAs (French):** **BLOCKED (Live Chrome)**  
  Not executed in Chrome with a genuine Supabase session because no test account credentials were provided (code inspection confirms `isAuthenticated` routes directly to `/practice` with `state: { locale }`).
- **Console & Network Observations:**  
  - Zero application console errors; all `/api/v1/locales` and `/api/v1/me/memory/...` requests returned HTTP 200.
  - Pre-existing `GET /favicon.ico [404]` console notice remains out of scope for Fix 1.

---

## 6. Remaining Issues & Next Steps

1. **Verify Genuine Supabase Authenticated Journeys (Tests C & D):** Run a live browser test with a disposable Supabase test user to confirm real login redirects to `/dashboard`, preserves the landing-selected language, and routes authenticated landing CTAs directly to `/practice`.
2. **Backend Passage Fallback Fix (Out of Scope for Fix 1):** Spanish (`es-ES`) and French (`fr-FR`) fallback passages in `backend/agents/pg.py` (`_FALLBACK_PASSAGES`) still fall back to English text when OpenRouter returns HTTP 429 (tracked separately for the backend fix phase).
