import type { AssessmentResultHandoff } from '../pages/ReadingAssessmentPage';
import { MemoryHypothesis, voxtraceApi } from './api';

const RESULT_STORAGE_KEY = 'voxtrace_assessment_result';
const RECENT_RESULTS_KEY = 'voxtrace_recent_results';

export type ProgressMetric = 'pronunciation' | 'accuracy' | 'completeness';
export type ProgressTimeframe = '6h' | '24h' | '7d' | '15d';

export const TIMEFRAME_LABELS: Record<ProgressTimeframe, { short: string; long: string }> = {
  '6h': { short: '6H', long: 'Last 6 hours' },
  '24h': { short: '24H', long: 'Last 24 hours' },
  '7d': { short: '7D', long: 'Last 7 days' },
  '15d': { short: '15D', long: 'Last 15 days' },
};

/** Proposed backend contract: GET /api/v1/progress/overview */
export interface ProgressOverview {
  period_days: number;
  session_count: number;
  avg_pronunciation: number | null;
  avg_accuracy: number | null;
  avg_completeness: number | null;
}

/** Proposed backend contract: GET /api/v1/progress/score-trends?period=15d */
export interface ScoreTrendPoint {
  date_iso: string; // YYYY-MM-DD (or ISO timestamp for short windows)
  date_label: string; // e.g. DEC 28 or 9:30 PM
  day_index: number; // 0..14 within rolling 15-day window
  x_ratio?: number; // 0..1 normalized position along the active timeframe window
  pronunciation: number | null;
  accuracy: number | null;
  completeness: number | null;
  session_count: number;
}

/** Proposed backend contract: GET /api/v1/progress/sessions */
export interface ProgressSessionItem {
  id: string;
  date_iso: string;
  date_label: string;
  title: string;
  locale: string;
  language_label: string;
  difficulty: string;
  pronunciation: number | null;
  accuracy: number | null;
  completeness: number | null;
  fullResult: AssessmentResultHandoff | null;
}

/** Proposed backend contract: GET /api/v1/progress/weak-words */
export interface WeakWordItem {
  word: string;
  occurrences: number;
  avg_accuracy: number | null;
  error_types: string[];
  named_phonemes: string[];
  detail_note: string;
}

/** Proposed backend contract: GET /api/v1/progress/recurring-mistakes */
export interface RecurringMistakePattern {
  id: string;
  headline: string;
  detail: string;
  source: 'ama_hypothesis' | 'word_aggregation' | 'sample_preview';
  confidence?: string;
  evidence_count?: number;
  limitation?: string | null;
}

export interface PracticedLocaleOption {
  locale: string;
  label: string;
}

export interface ProgressDashboardData {
  source: 'real' | 'empty' | 'sample_preview';
  overview: ProgressOverview;
  trendPoints: ScoreTrendPoint[];
  windowStartLabel: string;
  windowEndLabel: string;
  recentSessions: ProgressSessionItem[];
  weakWords: WeakWordItem[];
  recurringPatterns: RecurringMistakePattern[];
  practicedLocales?: PracticedLocaleOption[];
  scoreMethod?: 'azure_speech' | 'voxtrace_derived';
  hasMixedScoreMethods?: boolean;
}

function formatShortDate(date: Date): string {
  return date
    .toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
    .toUpperCase();
}

function toLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatTimeShort(date: Date): string {
  return date
    .toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
    .toUpperCase();
}

function buildDayWindow(daysCount: number): Array<{ dateKey: string; label: string; dayIndex: number }> {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const days: Array<{ dateKey: string; label: string; dayIndex: number }> = [];
  for (let i = 0; i < daysCount; i++) {
    const d = new Date(today);
    d.setDate(today.getDate() - (daysCount - 1 - i));
    days.push({
      dateKey: toLocalDateKey(d),
      label: formatShortDate(d),
      dayIndex: i,
    });
  }
  return days;
}

function build15DayCalendar(): Array<{ dateKey: string; label: string; dayIndex: number }> {
  return buildDayWindow(15);
}

function avgOrNull(values: Array<number | null | undefined>): number | null {
  const valid = values.filter((v): v is number => typeof v === 'number' && !Number.isNaN(v));
  if (valid.length === 0) return null;
  return Math.round(valid.reduce((sum, v) => sum + v, 0) / valid.length);
}

export function loadLocalAssessmentResults(ownerId?: string): AssessmentResultHandoff[] {
  const collected: AssessmentResultHandoff[] = [];
  const seen = new Set<string>();

  const pushUnique = (item: AssessmentResultHandoff | null | undefined) => {
    if (!item?.assessment?.metrics || !item?.session?.session_id) return;
    if (ownerId && item.session.owner_id !== ownerId) return;
    const key = item.assessment.assessment_id || item.session.session_id;
    if (seen.has(key)) return;
    seen.add(key);
    collected.push(item);
  };

  try {
    const currentRaw = sessionStorage.getItem(RESULT_STORAGE_KEY);
    if (currentRaw) {
      pushUnique(JSON.parse(currentRaw) as AssessmentResultHandoff);
    }
  } catch {
    // ignore invalid sessionStorage JSON
  }

  try {
    const recentRaw = localStorage.getItem(RECENT_RESULTS_KEY);
    if (recentRaw) {
      const list = JSON.parse(recentRaw) as AssessmentResultHandoff[];
      if (Array.isArray(list)) {
        list.forEach(pushUnique);
      }
    }
  } catch {
    // ignore invalid localStorage JSON
  }

  collected.sort(
    (a, b) => new Date(b.submittedAt || 0).getTime() - new Date(a.submittedAt || 0).getTime()
  );
  return collected;
}

export async function loadProgressData(
  userId: string,
  selectedLocale = 'all',
  timeframe: ProgressTimeframe = '15d'
): Promise<ProgressDashboardData> {
  const isHourWindow = timeframe === '6h' || timeframe === '24h';
  const nowMs = Date.now();
  const windowHours = timeframe === '6h' ? 6 : 24;
  const windowDays = timeframe === '7d' ? 7 : 15;
  const windowStartMs = nowMs - windowHours * 3600 * 1000;
  const dayWindow = buildDayWindow(windowDays);
  const windowStartLabel = isHourWindow
    ? formatTimeShort(new Date(windowStartMs))
    : dayWindow[0].label;
  const windowEndLabel = isHourWindow
    ? formatTimeShort(new Date(nowMs))
    : dayWindow[dayWindow.length - 1].label;

  const localResults = loadLocalAssessmentResults(userId);
  const hypotheses: Array<MemoryHypothesis & { locale: string }> = [];
  const localeLabelMap = new Map<string, string>();
  const backendAssessments: Array<{
    assessment_id: string;
    session_id: string;
    locale: string;
    accuracy_score: number | null;
    completeness_score: number | null;
    pronunciation_score: number | null;
    score_method?: 'azure_speech' | 'voxtrace_derived';
    created_at: string;
  }> = [];

  // Query backend memory snapshots across all supported locales (non-fatal if backend offline)
  try {
    const { locales } = await voxtraceApi.getLocales(userId);
    const localesToCheck = new Set<string>(localResults.map((r) => r.locale));
    locales.forEach((l) => {
      localeLabelMap.set(l.locale, l.name);
      localesToCheck.add(l.locale);
    });

    const snapshots = await Promise.allSettled(
      Array.from(localesToCheck).map((loc) => voxtraceApi.getMemory(userId, loc, false))
    );

    snapshots.forEach((res) => {
      if (res.status !== 'fulfilled') return;
      const snap = res.value;
      snap.hypotheses.forEach((h) => {
        if (h.status !== 'invalidated') hypotheses.push({ ...h, locale: snap.locale });
      });
      snap.recent_assessments.forEach((a) => {
        backendAssessments.push({
          ...a,
          locale: snap.locale,
        });
      });
    });
  } catch {
    // Backend unavailable; proceed with local results only
  }

  const localIds = new Set(localResults.map((r) => r.assessment.assessment_id));

  interface NormalizedEntry {
    id: string;
    date: Date;
    title: string;
    locale: string;
    languageLabel: string;
    difficulty: string;
    pronunciation: number | null;
    accuracy: number | null;
    completeness: number | null;
    fullResult: AssessmentResultHandoff | null;
    scoreMethod: 'azure_speech' | 'voxtrace_derived';
  }

  const allEntries: NormalizedEntry[] = [];

  for (const r of localResults) {
    const d = r.submittedAt ? new Date(r.submittedAt) : new Date();
    allEntries.push({
      id: r.assessment.assessment_id,
      date: Number.isNaN(d.getTime()) ? new Date() : d,
      title:
        r.title ||
        (r.topic ? `${r.topic} · Reading Practice` : `${r.languageLabel} Reading Practice`),
      locale: r.locale,
      languageLabel: r.languageLabel,
      difficulty: r.difficulty,
      pronunciation: r.assessment.metrics.pronunciation,
      accuracy: r.assessment.metrics.accuracy,
      completeness: r.assessment.metrics.completeness,
      fullResult: r,
      scoreMethod: r.assessment.source?.config?.recognition_mode === 'continuous' ||
        Object.values(r.assessment.metric_sources ?? {}).includes('voxtrace_derived')
        ? 'voxtrace_derived' : 'azure_speech',
    });
  }

  for (const b of backendAssessments) {
    if (localIds.has(b.assessment_id)) continue;
    const d = new Date(b.created_at);
    if (Number.isNaN(d.getTime())) continue;
    const friendlyLabel = localeLabelMap.get(b.locale) ?? b.locale;
    allEntries.push({
      id: b.assessment_id,
      date: d,
      title: `${friendlyLabel} Assessment`,
      locale: b.locale,
      languageLabel: friendlyLabel,
      difficulty: 'session',
      pronunciation: b.pronunciation_score,
      accuracy: b.accuracy_score,
      completeness: b.completeness_score,
      fullResult: null,
      scoreMethod: b.score_method ?? 'azure_speech',
    });
  }

  allEntries.sort((a, b) => b.date.getTime() - a.date.getTime());

  // Collect every language the learner has actually practiced (unfiltered so dropdown stays complete).
  const practicedMap = new Map<string, string>();
  for (const e of allEntries) {
    if (!practicedMap.has(e.locale)) {
      practicedMap.set(e.locale, localeLabelMap.get(e.locale) ?? e.languageLabel ?? e.locale);
    }
  }
  for (const h of hypotheses) {
    if (!practicedMap.has(h.locale)) {
      practicedMap.set(h.locale, localeLabelMap.get(h.locale) ?? h.locale);
    }
  }
  const practicedLocales: PracticedLocaleOption[] = Array.from(practicedMap.entries())
    .map(([locale, label]) => ({ locale, label }))
    .sort((a, b) => a.label.localeCompare(b.label));

  const isFiltered = selectedLocale !== 'all';
  const scopedEntries = isFiltered
    ? allEntries.filter((e) => e.locale === selectedLocale)
    : allEntries;
  const scopedLocalResults = isFiltered
    ? localResults.filter((r) => r.locale === selectedLocale)
    : localResults;
  const scopedHypotheses = isFiltered
    ? hypotheses.filter((h) => h.locale === selectedLocale)
    : hypotheses;

  if (scopedEntries.length === 0) {
    return {
      source: 'empty',
      overview: {
        period_days: windowDays,
        session_count: 0,
        avg_pronunciation: null,
        avg_accuracy: null,
        avg_completeness: null,
      },
      trendPoints: [],
      windowStartLabel,
      windowEndLabel,
      recentSessions: [],
      weakWords: [],
      recurringPatterns: [],
      practicedLocales,
    };
  }

  // Keep score trends comparable after switching recognition modes. All sessions
  // remain in the history list, but averages and charts use the newest method.
  const scoreMethod = scopedEntries[0].scoreMethod;
  const scoreEntries = scopedEntries.filter((entry) => entry.scoreMethod === scoreMethod);
  const hasMixedScoreMethods = scoreEntries.length !== scopedEntries.length;
  const trendPoints: ScoreTrendPoint[] = [];
  let overviewSource: NormalizedEntry[];

  if (isHourWindow) {
    const entriesInHours = scoreEntries
      .filter((entry) => entry.date.getTime() >= windowStartMs && entry.date.getTime() <= nowMs)
      .sort((a, b) => a.date.getTime() - b.date.getTime());
    overviewSource = entriesInHours.length > 0 ? entriesInHours : scoreEntries;
    const spanMs = Math.max(1, nowMs - windowStartMs);

    if (timeframe === '6h') {
      entriesInHours.forEach((entry, idx) => {
        const ratio = Math.max(0, Math.min(1, (entry.date.getTime() - windowStartMs) / spanMs));
        trendPoints.push({
          date_iso: entry.date.toISOString(),
          date_label: formatTimeShort(entry.date),
          day_index: idx,
          x_ratio: ratio,
          pronunciation: entry.pronunciation !== null ? Math.round(entry.pronunciation) : null,
          accuracy: entry.accuracy !== null ? Math.round(entry.accuracy) : null,
          completeness: entry.completeness !== null ? Math.round(entry.completeness) : null,
          session_count: 1,
        });
      });
    } else {
      // 24h: group by local hour bucket for readability
      const byHour = new Map<string, NormalizedEntry[]>();
      for (const entry of entriesInHours) {
        const bucket = new Date(entry.date);
        bucket.setMinutes(0, 0, 0);
        const key = bucket.toISOString();
        const arr = byHour.get(key) ?? [];
        arr.push(entry);
        byHour.set(key, arr);
      }
      Array.from(byHour.entries())
        .sort((a, b) => new Date(a[0]).getTime() - new Date(b[0]).getTime())
        .forEach(([key, arr], idx) => {
          const dt = new Date(key);
          const ratio = Math.max(0, Math.min(1, (dt.getTime() - windowStartMs) / spanMs));
          trendPoints.push({
            date_iso: key,
            date_label: `${formatShortDate(dt)}, ${formatTimeShort(dt)}`,
            day_index: idx,
            x_ratio: ratio,
            pronunciation: avgOrNull(arr.map((e) => e.pronunciation)),
            accuracy: avgOrNull(arr.map((e) => e.accuracy)),
            completeness: avgOrNull(arr.map((e) => e.completeness)),
            session_count: arr.length,
          });
        });
    }
  } else {
    const calendarMap = new Map(dayWindow.map((c) => [c.dateKey, c]));
    const entriesInDays = scoreEntries.filter((entry) =>
      calendarMap.has(toLocalDateKey(entry.date))
    );
    overviewSource = entriesInDays.length > 0 ? entriesInDays : scoreEntries;

    const groupedByDay = new Map<string, NormalizedEntry[]>();
    for (const entry of entriesInDays) {
      const key = toLocalDateKey(entry.date);
      const arr = groupedByDay.get(key) ?? [];
      arr.push(entry);
      groupedByDay.set(key, arr);
    }

    const denom = Math.max(1, dayWindow.length - 1);
    for (const day of dayWindow) {
      const dayEntries = groupedByDay.get(day.dateKey);
      if (!dayEntries || dayEntries.length === 0) continue;
      trendPoints.push({
        date_iso: day.dateKey,
        date_label: day.label,
        day_index: day.dayIndex,
        x_ratio: day.dayIndex / denom,
        pronunciation: avgOrNull(dayEntries.map((e) => e.pronunciation)),
        accuracy: avgOrNull(dayEntries.map((e) => e.accuracy)),
        completeness: avgOrNull(dayEntries.map((e) => e.completeness)),
        session_count: dayEntries.length,
      });
    }
  }

  const overview: ProgressOverview = {
    period_days: windowDays,
    session_count: overviewSource.length,
    avg_pronunciation: avgOrNull(overviewSource.map((e) => e.pronunciation)),
    avg_accuracy: avgOrNull(overviewSource.map((e) => e.accuracy)),
    avg_completeness: avgOrNull(overviewSource.map((e) => e.completeness)),
  };

  const recentSessions: ProgressSessionItem[] = scopedEntries.slice(0, 5).map((e) => ({
    id: e.id,
    date_iso: toLocalDateKey(e.date),
    date_label: formatShortDate(e.date),
    title: e.scoreMethod === 'voxtrace_derived' ? `${e.title} · estimated scores` : e.title,
    locale: e.locale,
    language_label: e.languageLabel,
    difficulty: e.difficulty,
    pronunciation: e.pronunciation !== null ? Math.round(e.pronunciation) : null,
    accuracy: e.accuracy !== null ? Math.round(e.accuracy) : null,
    completeness: e.completeness !== null ? Math.round(e.completeness) : null,
    fullResult: e.fullResult,
  }));

  // Aggregate real weak words from stored assessment.words
  const wordStats = new Map<
    string,
    {
      display: string;
      occurrences: number;
      accuracies: number[];
      errors: Set<string>;
      phonemes: Set<string>;
    }
  >();

  for (const r of scopedLocalResults) {
    for (const w of r.assessment.words ?? []) {
      if (w.memory_eligible === false || w.error_type === 'Omission' || w.error_type === 'Insertion') continue;
      const err = w.error_type && w.error_type !== 'None' ? w.error_type : null;
      const isWeak = Boolean(err) || (w.accuracy !== null && w.accuracy < 75);
      if (!isWeak) continue;

      const key = (w.normalized || w.surface).toLowerCase();
      if (!key) continue;

      const existing = wordStats.get(key) ?? {
        display: w.surface.replace(/[.,!?;:]+$/g, '') || w.surface,
        occurrences: 0,
        accuracies: [],
        errors: new Set<string>(),
        phonemes: new Set<string>(),
      };

      existing.occurrences += 1;
      if (w.accuracy !== null) existing.accuracies.push(w.accuracy);
      if (err) existing.errors.add(err);
      for (const p of w.phonemes ?? []) {
        if (p.label && p.label.trim()) existing.phonemes.add(p.label.trim());
      }
      wordStats.set(key, existing);
    }
  }

  const weakWords: WeakWordItem[] = Array.from(wordStats.values())
    .sort((a, b) => b.occurrences - a.occurrences)
    .slice(0, 8)
    .map((item) => {
      const avgAcc =
        item.accuracies.length > 0
          ? Math.round(item.accuracies.reduce((s, v) => s + v, 0) / item.accuracies.length)
          : null;
      const errors = Array.from(item.errors);
      const phonemes = Array.from(item.phonemes);
      const parts: string[] = [];
      if (errors.length > 0) parts.push(`Flagged for ${errors.join(', ').toLowerCase()}.`);
      if (avgAcc !== null) parts.push(`Average word accuracy: ${avgAcc}%.`);
      if (phonemes.length > 0) {
        parts.push(`Observed phoneme labels: /${phonemes.join(' ')}/.`);
      } else {
        parts.push('No named phoneme labels were provided for this word.');
      }

      return {
        word: item.display,
        occurrences: item.occurrences,
        avg_accuracy: avgAcc,
        error_types: errors,
        named_phonemes: phonemes,
        detail_note: parts.join(' '),
      };
    });

  // Build recurring patterns from real AMA hypotheses first, then multi-session word patterns
  const recurringPatterns: RecurringMistakePattern[] = scopedHypotheses.slice(0, 3).map((h) => ({
    id: h.hypothesis_id,
    headline: h.summary,
    detail: `Status: ${h.status} · Confidence: ${h.confidence}${
      h.disputed ? ' (disputed by learner)' : ''
    }`,
    source: 'ama_hypothesis',
    confidence: h.confidence,
    evidence_count: h.support_evidence_ids.length,
    limitation: h.limitation,
  }));

  if (recurringPatterns.length === 0) {
    const multiOccurrenceWords = weakWords.filter((w) => w.occurrences >= 2);
    if (multiOccurrenceWords.length > 0) {
      recurringPatterns.push({
        id: 'word-pattern-1',
        headline: `Repeated difficulty observed on "${multiOccurrenceWords[0].word}" across ${multiOccurrenceWords[0].occurrences} attempts.`,
        detail:
          'Derived from completed word-level provider scores. Complete additional sessions for AMA pattern consolidation.',
        source: 'word_aggregation',
      });
    }
  }

  return {
    source: 'real',
    scoreMethod,
    hasMixedScoreMethods,
    overview,
    trendPoints,
    windowStartLabel,
    windowEndLabel,
    recentSessions,
    weakWords,
    recurringPatterns,
    practicedLocales,
  };
}

/**
 * Isolated illustrative sample dataset (matching voxtrace_progress.html)
 * used ONLY when the user explicitly clicks "Preview Sample Data".
 */
export function getIllustrativeSampleProgressData(): ProgressDashboardData {
  const calendar = build15DayCalendar();
  const sampleSpecs = [
    { dayIndex: 0, pron: 78, acc: 81, comp: 88 },
    { dayIndex: 2, pron: 80, acc: 83, comp: 90 },
    { dayIndex: 4, pron: 81, acc: 84, comp: 91 },
    { dayIndex: 5, pron: 83, acc: 85, comp: 92 },
    { dayIndex: 7, pron: 84, acc: 87, comp: 93 },
    { dayIndex: 9, pron: 86, acc: 89, comp: 94 },
    { dayIndex: 11, pron: 88, acc: 90, comp: 95 },
    { dayIndex: 12, pron: 89, acc: 92, comp: 95 },
    { dayIndex: 14, pron: 91, acc: 93, comp: 96 },
  ];

  const trendPoints: ScoreTrendPoint[] = sampleSpecs.map((s) => {
    const day = calendar[s.dayIndex];
    return {
      date_iso: day.dateKey,
      date_label: day.label,
      day_index: s.dayIndex,
      pronunciation: s.pron,
      accuracy: s.acc,
      completeness: s.comp,
      session_count: 1,
    };
  });

  const sampleTitles = [
    'Morning Rhythm at the Central Station',
    'Harbor Fog and Quiet Trains',
    'Notes from the Seminar Table',
    'Evening Light Over the Terrace',
    'A Measured Conversation at Noon',
  ];

  const recentSessions: ProgressSessionItem[] = sampleSpecs
    .slice(-5)
    .reverse()
    .map((s, idx) => {
      const day = calendar[s.dayIndex];
      return {
        id: `sample-${idx}`,
        date_iso: day.dateKey,
        date_label: day.label,
        title: sampleTitles[idx],
        locale: 'en-US',
        language_label: 'English (US)',
        difficulty: 'intermediate',
        pronunciation: s.pron,
        accuracy: s.acc,
        completeness: s.comp,
        fullResult: null,
      };
    });

  return {
    source: 'sample_preview',
    overview: {
      period_days: 15,
      session_count: sampleSpecs.length,
      avg_pronunciation: 91,
      avg_accuracy: 93,
      avg_completeness: 96,
    },
    trendPoints,
    windowStartLabel: calendar[0].label,
    windowEndLabel: calendar[calendar.length - 1].label,
    recentSessions,
    weakWords: [
      {
        word: 'steadily',
        occurrences: 4,
        avg_accuracy: 68,
        error_types: ['Mispronunciation'],
        named_phonemes: ['s', 't', 'ɛ', 'd', 'ə', 'l', 'i'],
        detail_note:
          "Sample preview: middle unstressed syllable is often clipped; soften the transition into '-ily'.",
      },
      {
        word: 'deliberate',
        occurrences: 3,
        avg_accuracy: 71,
        error_types: ['Mispronunciation'],
        named_phonemes: ['d', 'ɪ', 'l', 'ɪ', 'b', 'ər', 'ə', 't'],
        detail_note:
          "Sample preview: final '-ate' is occasionally over-stressed; reduce the ending to a light schwa.",
      },
      {
        word: 'subtle',
        occurrences: 3,
        avg_accuracy: 70,
        error_types: ['Mispronunciation'],
        named_phonemes: ['s', 'ʌ', 't', 'ə', 'l'],
        detail_note:
          "Sample preview: silent 'b' causes brief hesitation; move directly from /ʌ/ into /təl/.",
      },
      {
        word: 'travelers',
        occurrences: 2,
        avg_accuracy: 74,
        error_types: ['Mispronunciation'],
        named_phonemes: ['t', 'r', 'æ', 'v', 'ə', 'l', 'ər', 'z'],
        detail_note:
          'Sample preview: initial /tr/ cluster sounds slightly heavy; keep the tongue tip light before the vowel.',
      },
    ],
    recurringPatterns: [
      {
        id: 'sample-pattern-1',
        headline: 'Unstressed syllables remain your most frequent pronunciation challenge.',
        detail:
          'Illustrative sample pattern: stressed vowels and final voiced consonants stayed clear while multi-syllable words compressed their middle schwa.',
        source: 'sample_preview',
      },
    ],
  };
}
