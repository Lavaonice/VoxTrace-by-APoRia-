import type { LanguageOption } from '../components/practice/LanguageDropdown';

export type DifficultyLevel = 'beginner' | 'intermediate' | 'advanced';

export interface PracticePreferences {
  locale: string;
  difficulty: DifficultyLevel;
}

const PREFS_STORAGE_KEY = 'voxtrace.practice_prefs.v1';
const ONBOARDING_STORAGE_KEY = 'voxtrace.onboarding.v1';

export const FALLBACK_SUPPORTED_LOCALES: LanguageOption[] = [
  { locale: 'en-US', label: 'English (US)' },
  { locale: 'en-GB', label: 'English (UK)' },
  { locale: 'en-IN', label: 'English (India)' },
  { locale: 'es-ES', label: 'Spanish (Spain)' },
  { locale: 'fr-FR', label: 'French' },
  { locale: 'de-DE', label: 'German' },
  { locale: 'ko-KR', label: 'Korean' },
  { locale: 'zh-CN', label: 'Chinese (Simplified)' },
  { locale: 'ja-JP', label: 'Japanese' },
  { locale: 'hi-IN', label: 'Hindi' },
  { locale: 'ar-SA', label: 'Arabic (Saudi Arabia)' },
  { locale: 'ru-RU', label: 'Russian' },
  { locale: 'fa-IR', label: 'Persian', experimental: true },
  { locale: 'ps-AF', label: 'Pashto', experimental: true },
];

/** Maps LandingPage globe language IDs to supported backend BCP-47 locales. */
export const GLOBE_LANG_TO_LOCALE: Record<string, string> = {
  english: 'en-US',
  'english-us': 'en-US',
  'english-uk': 'en-GB',
  'english-india': 'en-IN',
  hindi: 'hi-IN',
  spanish: 'es-ES',
  french: 'fr-FR',
  german: 'de-DE',
  japanese: 'ja-JP',
  korean: 'ko-KR',
  mandarin: 'zh-CN',
  arabic: 'ar-SA',
  russian: 'ru-RU',
};

export function resolveLocaleFromGlobeLang(langId: string): string {
  const normalized = langId.trim().toLowerCase();
  return GLOBE_LANG_TO_LOCALE[normalized] ?? 'en-US';
}

export function saveSelectedPracticeLocale(locale: string): PracticePreferences {
  const current = loadPracticePreferences();
  const next: PracticePreferences = {
    locale,
    difficulty: current.difficulty,
  };
  savePracticePreferences(next);
  return next;
}

function mapOnboardingLevelToDifficulty(rawLevel: string | undefined): DifficultyLevel {
  if (!rawLevel) return 'intermediate';
  const normalized = rawLevel.toLowerCase();
  if (normalized === 'beginner') return 'beginner';
  if (normalized === 'upper-intermediate' || normalized === 'advanced') return 'advanced';
  return 'intermediate';
}

export function loadPracticePreferences(): PracticePreferences {
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PracticePreferences>;
      const validDifficulty: DifficultyLevel =
        parsed.difficulty === 'beginner' ||
        parsed.difficulty === 'intermediate' ||
        parsed.difficulty === 'advanced'
          ? parsed.difficulty
          : 'intermediate';
      const validLocale =
        typeof parsed.locale === 'string' && parsed.locale.length >= 2
          ? parsed.locale
          : 'en-US';
      return { locale: validLocale, difficulty: validDifficulty };
    }
  } catch {
    // ignore storage errors
  }

  // Fall back to onboarding proficiency level if set
  try {
    const obRaw = localStorage.getItem(ONBOARDING_STORAGE_KEY);
    if (obRaw) {
      const ob = JSON.parse(obRaw) as {
        answers?: { proficiencyLevel?: string[] };
      };
      const obLevel = ob?.answers?.proficiencyLevel?.[0];
      return {
        locale: 'en-US',
        difficulty: mapOnboardingLevelToDifficulty(obLevel),
      };
    }
  } catch {
    // ignore
  }

  return { locale: 'en-US', difficulty: 'intermediate' };
}

export function savePracticePreferences(prefs: PracticePreferences): void {
  try {
    localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage quota errors
  }
}

export function formatDifficultyLabel(difficulty: DifficultyLevel): string {
  return difficulty.charAt(0).toUpperCase() + difficulty.slice(1);
}

export interface StoredOnboardingAnswers {
  explanationLanguage?: string[];
  proficiencyLevel?: string[];
  learningMotivation?: string[];
  skillsToImprove?: string[];
  interestingTopics?: string[];
  learningStyle?: string[];
  studyFrequency?: string[];
}

export function loadOnboardingPreferences(): StoredOnboardingAnswers | null {
  try {
    const raw = localStorage.getItem(ONBOARDING_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { answers?: StoredOnboardingAnswers };
    return parsed?.answers || null;
  } catch {
    return null;
  }
}
