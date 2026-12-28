import { MemoryFact, MemoryHypothesis, MemorySnapshot, voxtraceApi } from './api';
import {
  FALLBACK_SUPPORTED_LOCALES,
  loadOnboardingPreferences,
  loadPracticePreferences,
} from './userPreferences';
import type {
  LearningProfileSectionKey,
  LearningProfileState,
  ProfileUmaObservation,
  ProfileUserItem,
} from '../types/aiCoach';

const LOCAL_PROFILE_STORAGE_PREFIX = 'voxtrace.ai_coach.profile.v1';

function profileStorageKey(userId: string): string {
  return `${LOCAL_PROFILE_STORAGE_PREFIX}.${userId}`;
}

interface LocalProfileOverrides {
  userItemsByLocale: Record<string, ProfileUserItem[]>;
  confirmedHypothesesByLocale: Record<string, Record<string, { summary: string; detail: string; updatedAt: string }>>;
  dismissedHypothesesByLocale: Record<string, string[]>;
  lastUpdatedByLocale: Record<string, string>;
}

function readLocalOverrides(userId: string): LocalProfileOverrides {
  try {
    const raw = localStorage.getItem(profileStorageKey(userId));
    if (!raw) {
      return {
        userItemsByLocale: {},
        confirmedHypothesesByLocale: {},
        dismissedHypothesesByLocale: {},
        lastUpdatedByLocale: {},
      };
    }
    const parsed = JSON.parse(raw) as Partial<LocalProfileOverrides>;
    return {
      userItemsByLocale: parsed.userItemsByLocale || {},
      confirmedHypothesesByLocale: parsed.confirmedHypothesesByLocale || {},
      dismissedHypothesesByLocale: parsed.dismissedHypothesesByLocale || {},
      lastUpdatedByLocale: parsed.lastUpdatedByLocale || {},
    };
  } catch {
    return {
      userItemsByLocale: {},
      confirmedHypothesesByLocale: {},
      dismissedHypothesesByLocale: {},
      lastUpdatedByLocale: {},
    };
  }
}

function writeLocalOverrides(userId: string, data: LocalProfileOverrides) {
  try {
    localStorage.setItem(profileStorageKey(userId), JSON.stringify(data));
  } catch {
    // ignore storage quota failures
  }
}

function mapFactToSection(fact: MemoryFact): LearningProfileSectionKey {
  const key = (fact.canonical_key || '').toLowerCase();
  const type = (fact.fact_type || '').toLowerCase();
  if (type === 'goal' || key.includes('goal') || key.includes('motivation')) {
    return 'learning_goals';
  }
  if (key.includes('topic') || key.includes('interest')) {
    return 'interests_topics';
  }
  if (
    key.includes('focus') ||
    key.includes('pronunciation') ||
    key.includes('phoneme') ||
    key.includes('sound')
  ) {
    return 'pronunciation_focus';
  }
  return 'practice_preferences';
}

function mapHypothesisToSection(hyp: MemoryHypothesis): LearningProfileSectionKey {
  const key = (hyp.feature_key || '').toLowerCase();
  if (key.includes('topic') || key.includes('interest')) return 'interests_topics';
  if (key.includes('goal')) return 'learning_goals';
  if (key.includes('tone') || key.includes('style') || key.includes('pace') || key.includes('cadence')) {
    return 'practice_preferences';
  }
  return 'pronunciation_focus';
}

function formatFactValue(fact: MemoryFact): string {
  const val = fact.value;
  if (typeof val === 'string') return val;
  if (Array.isArray(val)) return val.map(String).join(', ');
  if (val && typeof val === 'object') return JSON.stringify(val);
  return String(val ?? '');
}

function formatFactLabel(canonicalKey: string): string {
  return canonicalKey
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function getLocaleLabel(locale: string): string {
  return FALLBACK_SUPPORTED_LOCALES.find((l) => l.locale === locale)?.label || locale;
}

export function buildProfileFromContext(
  userId: string,
  locale: string,
  snapshot: MemorySnapshot | null,
  backendReachable: boolean
): LearningProfileState {
  const overrides = readLocalOverrides(userId);
  const onboarding = loadOnboardingPreferences();
  const practicePrefs = loadPracticePreferences();
  const nowIso = overrides.lastUpdatedByLocale[locale] || null;

  const userItems: ProfileUserItem[] = [];
  const observations: ProfileUmaObservation[] = [];

  // 1. Real backend User Facts (from GET /api/v1/me/memory/{locale})
  if (snapshot) {
    snapshot.facts
      .filter((f) => f.effective_status === 'active')
      .forEach((fact) => {
        const valueText = formatFactValue(fact);
        userItems.push({
          id: `fact:${fact.fact_id}`,
          section: mapFactToSection(fact),
          summary: `${formatFactLabel(fact.canonical_key)}: ${valueText}`,
          detail: `Shared via UMA memory (${fact.fact_type}, rev ${fact.revision}).`,
          canonicalKey: fact.canonical_key,
          source: 'backend_fact',
          syncStatus: 'backend_synced',
          backendFactId: fact.fact_id,
          updatedAt: nowIso || new Date().toISOString(),
        });
      });
  }

  // 2. Real Onboarding & Practice Preferences (stored locally in browser)
  const localCustomItems = overrides.userItemsByLocale[locale] || [];
  const hasLocalForSection = (sec: LearningProfileSectionKey) =>
    localCustomItems.some((item) => item.section === sec) ||
    userItems.some((item) => item.section === sec);

  if (onboarding) {
    const motivations = Array.isArray(onboarding.learningMotivation)
      ? onboarding.learningMotivation
      : [];
    const skills = Array.isArray(onboarding.skillsToImprove)
      ? onboarding.skillsToImprove
      : [];
    const topics = Array.isArray(onboarding.interestingTopics)
      ? onboarding.interestingTopics
      : [];
    const explainLang = onboarding.explanationLanguage?.[0] ?? null;
    const style = onboarding.learningStyle?.[0] ?? null;
    const frequency = onboarding.studyFrequency?.[0] ?? null;

    if (motivations.length > 0 && !hasLocalForSection('learning_goals')) {
      userItems.push({
        id: 'onboarding:goals',
        section: 'learning_goals',
        summary: motivations.join(' · '),
        detail: 'From your saved Learning Preferences (stored locally in browser).',
        source: 'onboarding',
        syncStatus: 'local_only',
        updatedAt: nowIso || new Date().toISOString(),
      });
    }
    if (skills.length > 0 && !hasLocalForSection('pronunciation_focus')) {
      userItems.push({
        id: 'onboarding:skills',
        section: 'pronunciation_focus',
        summary: skills.join(' · '),
        detail: 'Selected focus skills from Learning Preferences (local browser state).',
        source: 'onboarding',
        syncStatus: 'local_only',
        updatedAt: nowIso || new Date().toISOString(),
      });
    }
    if ((style || explainLang || frequency) && !hasLocalForSection('practice_preferences')) {
      const parts = [
        style,
        explainLang ? `Explanations in ${explainLang}` : null,
        frequency,
        practicePrefs.difficulty ? `Level: ${practicePrefs.difficulty}` : null,
      ].filter(Boolean);
      userItems.push({
        id: 'onboarding:prefs',
        section: 'practice_preferences',
        summary: parts.join(' · '),
        detail: 'Saved locally in Practice Setup & Learning Preferences.',
        source: 'onboarding',
        syncStatus: 'local_only',
        updatedAt: nowIso || new Date().toISOString(),
      });
    }
    if (topics.length > 0 && !hasLocalForSection('interests_topics')) {
      userItems.push({
        id: 'onboarding:topics',
        section: 'interests_topics',
        summary: topics.join(', '),
        detail: 'Topics from Learning Preferences (stored locally in browser).',
        source: 'onboarding',
        syncStatus: 'local_only',
        updatedAt: nowIso || new Date().toISOString(),
      });
    }
  }

  // Merge user-edited local items for this locale
  localCustomItems.forEach((item) => {
    userItems.push(item);
  });

  // 3. Real backend UMA/AMA Hypotheses -> Noticed by UMA
  const confirmedMap = overrides.confirmedHypothesesByLocale[locale] || {};
  const dismissedIds = new Set(overrides.dismissedHypothesesByLocale[locale] || []);

  if (snapshot) {
    snapshot.hypotheses.forEach((hyp) => {
      if (hyp.status === 'invalidated' || hyp.disputed || dismissedIds.has(hyp.hypothesis_id)) {
        return;
      }
      const confirmedEntry = confirmedMap[hyp.hypothesis_id];
      if (confirmedEntry) {
        // Confirmed observations appear under Shared by you (locally confirmed unless synced via reply)
        userItems.push({
          id: `confirmed:${hyp.hypothesis_id}`,
          section: mapHypothesisToSection(hyp),
          summary: confirmedEntry.summary,
          detail: confirmedEntry.detail,
          source: 'local_profile',
          syncStatus: 'local_only',
          updatedAt: confirmedEntry.updatedAt,
        });
        return;
      }

      observations.push({
        id: `hyp:${hyp.hypothesis_id}`,
        section: mapHypothesisToSection(hyp),
        summary: hyp.summary,
        detail: `Noticed by UMA (${hyp.confidence || 'candidate'} confidence${
          hyp.support_evidence_ids.length > 0
            ? `, ${hyp.support_evidence_ids.length} supporting attempt(s)`
            : ''
        }).${hyp.limitation ? ` Note: ${hyp.limitation}` : ''}`,
        confidence: hyp.confidence,
        disputed: hyp.disputed,
        status: 'pending',
        source: 'backend_hypothesis',
        backendHypothesisId: hyp.hypothesis_id,
        limitation: hyp.limitation,
        updatedAt: nowIso || new Date().toISOString(),
      });
    });
  }

  return {
    locale,
    languageLabel: getLocaleLabel(locale),
    lastUpdatedIso: nowIso,
    memoryRevision: snapshot ? snapshot.revision : null,
    backendReachable,
    userItems,
    observations,
  };
}

export async function loadLearningProfile(
  userId: string,
  locale: string
): Promise<{ profile: LearningProfileState; snapshot: MemorySnapshot | null }> {
  try {
    const snapshot = await voxtraceApi.getMemory(userId, locale, false);
    return {
      profile: buildProfileFromContext(userId, locale, snapshot, true),
      snapshot,
    };
  } catch {
    return {
      profile: buildProfileFromContext(userId, locale, null, false),
      snapshot: null,
    };
  }
}

export async function saveUserProfileItem(params: {
  userId: string;
  locale: string;
  memoryRevision: number | null;
  section: LearningProfileSectionKey;
  existingItem: ProfileUserItem | null;
  summary: string;
  detail: string;
}): Promise<{ syncedToBackend: boolean; message: string }> {
  const { userId, locale, memoryRevision, section, existingItem, summary, detail } = params;
  const trimmedSummary = summary.trim();
  if (!trimmedSummary) {
    throw new Error('Preference text cannot be empty.');
  }

  const nowIso = new Date().toISOString();

  // If editing an existing real backend user_fact -> call PATCH /me/memory/{locale}/items/{item_id}
  if (
    existingItem?.source === 'backend_fact' &&
    existingItem.backendFactId &&
    typeof memoryRevision === 'number'
  ) {
    // Strip prefix "Key Label: " if user kept it so backend stores clean value
    const prefix = existingItem.canonicalKey
      ? `${formatFactLabel(existingItem.canonicalKey)}: `
      : '';
    const rawValue =
      prefix && trimmedSummary.startsWith(prefix)
        ? trimmedSummary.slice(prefix.length).trim()
        : trimmedSummary;

    const result = await voxtraceApi.patchMemoryItem(
      userId,
      locale,
      existingItem.backendFactId,
      {
        expected_revision: memoryRevision,
        value: rawValue,
        reason: 'Updated by learner in AI Coach Learning Profile',
      }
    );
    const overrides = readLocalOverrides(userId);
    overrides.lastUpdatedByLocale[locale] = nowIso;
    writeLocalOverrides(userId, overrides);

    return {
      syncedToBackend: true,
      message: `Saved to UMA memory (revision ${result.committed_revision}).`,
    };
  }

  // Otherwise save cleanly in isolated local profile storage (without claiming server sync)
  const overrides = readLocalOverrides(userId);
  const list = [...(overrides.userItemsByLocale[locale] || [])];
  const nextItem: ProfileUserItem = {
    id: existingItem?.id || `local:${section}:${Date.now()}`,
    section,
    summary: trimmedSummary,
    detail:
      detail.trim() ||
      'Saved locally in browser (use a session reply to sync durable preferences with UMA backend).',
    source: 'local_profile',
    syncStatus: 'local_only',
    updatedAt: nowIso,
  };

  const existingIdx = list.findIndex((i) => i.id === nextItem.id);
  if (existingIdx >= 0) {
    list[existingIdx] = nextItem;
  } else {
    list.push(nextItem);
  }

  overrides.userItemsByLocale[locale] = list;
  overrides.lastUpdatedByLocale[locale] = nowIso;
  writeLocalOverrides(userId, overrides);

  return {
    syncedToBackend: false,
    message: 'Saved locally in this browser (not synced to backend server).',
  };
}

export async function removeUserProfileItem(params: {
  userId: string;
  locale: string;
  memoryRevision: number | null;
  item: ProfileUserItem;
}): Promise<{ syncedToBackend: boolean; message: string }> {
  const { userId, locale, memoryRevision, item } = params;
  const nowIso = new Date().toISOString();

  if (item.source === 'backend_fact' && item.backendFactId) {
    const result = await voxtraceApi.deleteMemoryItem(
      userId,
      locale,
      item.backendFactId,
      typeof memoryRevision === 'number' ? memoryRevision : undefined
    );
    const overrides = readLocalOverrides(userId);
    overrides.lastUpdatedByLocale[locale] = nowIso;
    writeLocalOverrides(userId, overrides);

    return {
      syncedToBackend: true,
      message: `Removed from UMA memory (revision ${result.committed_revision}).`,
    };
  }

  const overrides = readLocalOverrides(userId);
  overrides.userItemsByLocale[locale] = (overrides.userItemsByLocale[locale] || []).filter(
    (entry) => entry.id !== item.id
  );
  // If it was a confirmed hypothesis promoted locally, dismiss local confirmation too
  if (item.id.startsWith('confirmed:')) {
    const hypId = item.id.slice('confirmed:'.length);
    const conf = { ...(overrides.confirmedHypothesesByLocale[locale] || {}) };
    delete conf[hypId];
    overrides.confirmedHypothesesByLocale[locale] = conf;
  }
  overrides.lastUpdatedByLocale[locale] = nowIso;
  writeLocalOverrides(userId, overrides);

  return {
    syncedToBackend: false,
    message: 'Removed from local profile.',
  };
}

export async function confirmUmaObservation(params: {
  userId: string;
  locale: string;
  observation: ProfileUmaObservation;
  editedSummary?: string;
}): Promise<{ syncedToBackend: boolean; message: string }> {
  const { userId, locale, observation, editedSummary } = params;
  const finalSummary = (editedSummary ?? observation.summary).trim();
  if (!finalSummary) {
    throw new Error('Confirmed preference cannot be empty.');
  }

  const nowIso = new Date().toISOString();
  const overrides = readLocalOverrides(userId);
  const key = observation.backendHypothesisId || observation.id;
  const confMap = { ...(overrides.confirmedHypothesesByLocale[locale] || {}) };
  confMap[key] = {
    summary: finalSummary,
    detail:
      'Confirmed by you from a UMA observation (stored locally; backend hypothesis API supports dispute/dismiss only).',
    updatedAt: nowIso,
  };
  overrides.confirmedHypothesesByLocale[locale] = confMap;
  overrides.lastUpdatedByLocale[locale] = nowIso;
  writeLocalOverrides(userId, overrides);

  return {
    syncedToBackend: false,
    message:
      'Confirmed under "Shared by you" locally (backend hypothesis endpoint does not yet expose a separate confirmed state).',
  };
}

export async function dismissUmaObservation(params: {
  userId: string;
  locale: string;
  memoryRevision: number | null;
  observation: ProfileUmaObservation;
}): Promise<{ syncedToBackend: boolean; message: string }> {
  const { userId, locale, memoryRevision, observation } = params;
  const nowIso = new Date().toISOString();

  if (
    observation.source === 'backend_hypothesis' &&
    observation.backendHypothesisId &&
    typeof memoryRevision === 'number'
  ) {
    const result = await voxtraceApi.patchMemoryItem(
      userId,
      locale,
      observation.backendHypothesisId,
      {
        expected_revision: memoryRevision,
        status: 'invalidated',
        reason: 'Dismissed by learner in AI Coach Learning Profile',
      }
    );
    const overrides = readLocalOverrides(userId);
    overrides.lastUpdatedByLocale[locale] = nowIso;
    writeLocalOverrides(userId, overrides);

    return {
      syncedToBackend: true,
      message: `Observation dismissed in UMA memory (revision ${result.committed_revision}).`,
    };
  }

  const overrides = readLocalOverrides(userId);
  const dismissed = new Set(overrides.dismissedHypothesesByLocale[locale] || []);
  dismissed.add(observation.backendHypothesisId || observation.id);
  overrides.dismissedHypothesesByLocale[locale] = Array.from(dismissed);
  overrides.lastUpdatedByLocale[locale] = nowIso;
  writeLocalOverrides(userId, overrides);

  return {
    syncedToBackend: false,
    message: 'Observation dismissed locally.',
  };
}
