# VoxTrace — Preview Toggle Removal & All-Locale Language Diagnostic

**Date:** 2026-12-28  
**Branch:** `frontend/Anant`  
**Scope:** Removed all First-Time / Returning-User development preview toggles from the frontend, verified whether preview state interfered with language/passage generation, and tested passage generation across all 12 backend-supported locales. Zero backend files or API contracts were modified.

---

## 1. Preview Toggles Discovered & Removed

A recursive search across `frontend/src/` identified two development-only First-Time / Returning-User preview toggle groups and their supporting state:

1. **Dashboard Header Preview Toggle (`Returning` / `First-Time`):**
   - `frontend/src/components/dashboard/DashboardHeader.tsx`: `#mode-returning-btn` and `#mode-firsttime-btn` rendered under `import.meta.env.DEV`, plus `devModeOverride`, `onDevModeChange`, and `isFirstTimeView` props.
   - `frontend/src/pages/DashboardPage.tsx`: `devModeOverride` state (`'auto' | 'returning' | 'first-time'`) overriding `isFirstTimeView`.
2. **AI Coach Header Preview Toggle (`Returning` / `First-Time`):**
   - `frontend/src/components/ai-coach/AiCoachHeader.tsx`: `#state-returning-btn` and `#state-first-time-btn` rendered under `import.meta.env.DEV`, plus `devModeOverride`, `onDevModeChange`, and `isFirstTimeView` props.
   - `frontend/src/hooks/useUMAConversation.ts`: `devModeOverride` state and `DEV`-only `buildDevSampleConversation()` fallback messages.
   - `frontend/src/pages/AiCoachPage.tsx`: Props passing `uma.devModeOverride` / `uma.setDevModeOverride` to `AiCoachHeader` and `isFirstTimePreview` to `LearningProfilePanel`.
   - `frontend/src/components/ai-coach/LearningProfilePanel.tsx`: `isFirstTimePreview` override on `isEmpty`.

### Files Modified
- [DashboardHeader.tsx](file:///e:/Anant/Aiproject/VoxTrace-by-APoRia-/frontend/src/components/dashboard/DashboardHeader.tsx)
- [DashboardPage.tsx](file:///e:/Anant/Aiproject/VoxTrace-by-APoRia-/frontend/src/pages/DashboardPage.tsx)
- [AiCoachHeader.tsx](file:///e:/Anant/Aiproject/VoxTrace-by-APoRia-/frontend/src/components/ai-coach/AiCoachHeader.tsx)
- [useUMAConversation.ts](file:///e:/Anant/Aiproject/VoxTrace-by-APoRia-/frontend/src/hooks/useUMAConversation.ts)
- [AiCoachPage.tsx](file:///e:/Anant/Aiproject/VoxTrace-by-APoRia-/frontend/src/pages/AiCoachPage.tsx)
- [LearningProfilePanel.tsx](file:///e:/Anant/Aiproject/VoxTrace-by-APoRia-/frontend/src/components/ai-coach/LearningProfilePanel.tsx)

### Genuine First-Time & Returning-User Logic Preserved
- **Dashboard (`DashboardPage.tsx`):** `isFirstTimeView` is now derived strictly from real data (`!isLoadingData && !hasRealHistory`, where `hasRealHistory` checks `progressData.source === 'real' && progressData.recentSessions.length > 0`).
- **AI Coach (`useUMAConversation.ts`):** `isFirstTimeView` is derived strictly from real conversation history (`history.activeConversation?.messages.length`) and `context.isReturning` (actual local assessment results or real backend `getMemory()` facts/hypotheses/assessments).
- **Learning Profile (`LearningProfilePanel.tsx`):** Empty state (`NO PREFERENCES RECORDED YET`) appears naturally only when `userItems.length === 0 && observations.length === 0 && editingTarget === null`.

---

## 2. Interference Analysis: Did Preview State Affect Language or Passage Generation?

**Conclusion: No.** Code inspection and runtime verification confirmed that `devModeOverride` did **not** cause the language-generation or passage-fallback issues:

- `devModeOverride` existed solely as local React `useState` in `DashboardPage` and `useUMAConversation`.
- It never wrote to or cleared `voxtrace.practice_prefs.v1`, never modified `activeLang` on `LandingPage`, never altered `sessionStorage['voxtrace_practice_handoff']`, and never intercepted `voxtraceApi.generatePassage()`.
- On `DashboardPage`, toggling `First-Time` only swapped `DashboardGreetingSelectors` (dropdown) for `FirstTimeDashboard` (inline 6-language pill selector), both calling the same `handleSelectLocale()` -> `savePracticePreferences()`.
- The actual root cause of non-English English-text responses is strictly **backend `HTTP 429` rate limits on OpenRouter combined with missing locales in `backend/agents/pg.py`'s `_FALLBACK_PASSAGES`**.

---

## 3. All 12 Backend-Supported Locales: Passage Generation Test Results

Tested all 12 locales returned by `GET /api/v1/locales` against `POST /api/v1/passages/generate` (`difficulty: "intermediate"`, `target_length_words: 28`, `topic: "Travel"`):

| Locale | Language Name | HTTP | `status` | `used_fallback` | `llm_error` | Returned Passage Language & Verification |
|---|---|---|---|---|---|---|
| `en-US` | English (US) | 200 | `fallback` | `True` | `openrouter HTTP 429: Provider returned error` | **English** (`"Clear communication grows through steady daily reading..."`) — native fallback |
| `ko-KR` | Korean | 200 | `fallback` | `True` | `openrouter HTTP 429: Provider returned error` | **Korean** (`"오늘도 천천히 또박또박 문장을 읽으며..."`) — native fallback |
| `zh-CN` | Chinese (Simplified) | 200 | `fallback` | `True` | `openrouter HTTP 429: Provider returned error` | **Chinese** (`"每天坚持朗读短文，可以帮助我们提高发音和语调的自然度。"`) — native fallback |
| `ja-JP` | Japanese | 200 | `fallback` | `True` | `openrouter HTTP 429: Provider returned error` | **Japanese** (`"毎日少しずつ声に出して読むと、自然なリズムと発音が身につきます。"`) — native fallback |
| `hi-IN` | Hindi | 200 | `fallback` | `True` | `openrouter HTTP 429: Provider returned error` | **Hindi** (`"हर दिन धीरे और स्पष्ट रूप से पढ़ने से..."`) — native fallback (also verified live Devanagari passage in Chrome) |
| `ru-RU` | Russian | 200 | `succeeded` | `False` | `None` | **Russian** (`"В прошлом году я путешествовал по России..."`) — live LLM success |
| `fr-FR` | French | 200 | `fallback` | `True` | `openrouter HTTP 429: Provider returned error` | **BUG — English fallback** (`"Clear communication grows through steady daily reading..."`) |
| `de-DE` | German | 200 | `fallback` | `True` | `openrouter HTTP 429: Provider returned error` | **BUG — English fallback** (`"Clear communication grows through steady daily reading..."`) |
| `es-ES` | Spanish (Spain) | 200 | `fallback` | `True` | `openrouter HTTP 429: Provider returned error` | **BUG — English fallback** (`"Clear communication grows through steady daily reading..."`) |
| `fa-IR` | Persian | 200 | `fallback` | `True` | `openrouter HTTP 429: Provider returned error` | **BUG — English fallback** (`"Clear communication grows through steady daily reading..."`) |
| `ar-SA` | Arabic (Saudi Arabia) | 200 | `fallback` | `True` | `openrouter HTTP 429: Provider returned error` | **BUG — English fallback** (`"Clear communication grows through steady daily reading..."`) |
| `ps-AF` | Pashto | 200 | `fallback` | `True` | `openrouter HTTP 429: Provider returned error` | **BUG — English fallback** (`"Clear communication grows through steady daily reading..."`) |

*(Note: In live Chrome testing when OpenRouter did not return `429`, `en-US`, `hi-IN`, `es-ES`, and `fr-FR` all generated genuine target-language text and handed off cleanly to `/assess`.)*

---

## 4. Automated Build & Chrome Browser Verification

- **`cd frontend && npm run typecheck`:** Passed (`tsc --noEmit`, 0 errors).
- **`cd frontend && npm run build`:** Passed (`vite build` succeeded in `5.45s`, 593 modules transformed).
- **Chrome Verification (`http://localhost:5176/`, fresh `isolatedContext`):**
  - **Preview toggles removed:** Confirmed zero `Returning` / `First-Time` toggle buttons exist in `/dashboard` or `/ai-coach` headers.
  - **Data-driven state preserved:** `/dashboard` automatically showed Returning state due to real prior `local-demo-user` assessments in backend DB; `/ai-coach` automatically showed First-Time welcome (`Hello. Let's find your rhythm.`) and empty Learning Profile (`HINDI · UMA REV 0`) for `hi-IN`, with `ADD A LEARNING GOAL` opening all 4 sections cleanly.
  - **Language & Passage Handoff:** Selected `Hindi` on `/` -> `/sign-in` -> `CONTINUE IN DEMO MODE →` -> `/dashboard` (`Hindi` preselected) -> `/practice` (`Hindi` preselected) -> generated live 33-word Hindi passage (`pg-06ec25da4364`) -> `Start Practice with Passage` -> `/assess?locale=hi-IN&difficulty=intermediate&passage_id=pg-06ec25da4364` displayed the exact Hindi passage, translation, and `HINDI · INTERMEDIATE · PASSAGE 01` metadata.
  - **Console / Network:** Zero application console errors; all API calls returned HTTP `200` (only pre-existing `GET /favicon.ico [404]` notice).

---

## 5. Remaining Issues

1. **Backend Fallback Coverage (`backend/agents/pg.py` — High):** `_FALLBACK_PASSAGES` must add native fallback passages for `fr-FR`, `de-DE`, `es-ES`, `fa-IR`, `ar-SA`, and `ps-AF` (or fall back to `resolve_passage(locale)` in `backend/speech/locales.py`), and PG should avoid heavily rate-limited free-tier default models.
2. **Practice Setup Fallback Error Visibility (`PracticeSetupPage.tsx` — Low):** Surface `llm_error` clearly when `used_fallback` is true.
3. **Favicon (`frontend/index.html` — Low):** Add a favicon to eliminate the `/favicon.ico` 404 console error.
