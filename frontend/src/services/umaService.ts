import { MemorySnapshot, voxtraceApi } from './api';
import { loadLocalAssessmentResults } from './progressService';
import {
  FALLBACK_SUPPORTED_LOCALES,
  loadOnboardingPreferences,
  loadPracticePreferences,
} from './userPreferences';
import type {
  CoachMessage,
  CoachRichBlock,
  CoachStarter,
  UmaCoachContext,
} from '../types/aiCoach';
import type { AssessmentResultHandoff } from '../pages/ReadingAssessmentPage';

const DEFAULT_USER_ID = 'local-demo-user';

function formatShortDate(iso: string | undefined): string {
  if (!iso) return 'RECENT';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'RECENT';
  return d
    .toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
    .toUpperCase();
}

export async function loadUmaCoachContext(
  userId = DEFAULT_USER_ID,
  handoffResult: AssessmentResultHandoff | null = null
): Promise<UmaCoachContext> {
  const practicePrefs = loadPracticePreferences();
  const onboarding = loadOnboardingPreferences();
  const allResults = loadLocalAssessmentResults(userId);
  const validHandoff =
    handoffResult?.assessment?.metrics && handoffResult?.session?.session_id
      ? handoffResult
      : null;
  const latestResult: AssessmentResultHandoff | null = validHandoff ?? allResults[0] ?? null;

  const activeLocale = latestResult?.locale || practicePrefs.locale || 'en-US';
  const languageLabel =
    latestResult?.languageLabel ||
    FALLBACK_SUPPORTED_LOCALES.find((l) => l.locale === activeLocale)?.label ||
    activeLocale;

  let memorySnapshot: MemorySnapshot | null = null;
  let backendReachable = false;
  try {
    memorySnapshot = await voxtraceApi.getMemory(userId, activeLocale, false);
    backendReachable = true;
  } catch {
    memorySnapshot = null;
    backendReachable = false;
  }

  const strongWords: string[] = [];
  const weakWords: UmaCoachContext['weakWords'] = [];
  if (latestResult?.assessment?.words) {
    latestResult.assessment.words
      .filter(
        (w) =>
          (!w.error_type || w.error_type === 'None') &&
          typeof w.accuracy === 'number' &&
          w.accuracy >= 75
      )
      .sort((a, b) => (b.accuracy ?? 0) - (a.accuracy ?? 0))
      .slice(0, 4)
      .forEach((w) => {
        strongWords.push(w.surface || w.normalized);
      });

    latestResult.assessment.words
      .filter(
        (w) =>
          (w.error_type && w.error_type !== 'None') ||
          (typeof w.accuracy === 'number' && w.accuracy < 75)
      )
      .sort((a, b) => (a.accuracy ?? 100) - (b.accuracy ?? 100))
      .slice(0, 4)
      .forEach((w) => {
        weakWords.push({
          word: w.surface || w.normalized,
          accuracy: w.accuracy,
          errorTypes: w.error_type && w.error_type !== 'None' ? [w.error_type] : [],
          phonemes: w.phonemes.map((p) => p.label).filter((p): p is string => Boolean(p)),
        });
      });
  }

  const goals = Array.isArray(onboarding?.learningMotivation)
    ? onboarding.learningMotivation.map(String)
    : [];
  const topics = Array.isArray(onboarding?.interestingTopics)
    ? onboarding.interestingTopics.map(String)
    : [];
  const explanationLanguage =
    memorySnapshot?.compact_report?.explanation_language ||
    onboarding?.explanationLanguage?.[0] ||
    null;

  const hasBackendMemory = Boolean(
    memorySnapshot &&
      (memorySnapshot.facts.some((f) => f.effective_status === 'active') ||
        memorySnapshot.hypotheses.some((h) => h.status !== 'invalidated') ||
        memorySnapshot.recent_assessments.length > 0)
  );

  const isReturning = Boolean(latestResult || hasBackendMemory);

  return {
    userId,
    locale: activeLocale,
    languageLabel,
    proficiency: practicePrefs.difficulty || 'intermediate',
    explanationLanguage,
    isReturning,
    latestResult,
    allResults,
    latestFeedback: latestResult?.feedback ?? null,
    memorySnapshot,
    backendReachable,
    strongWords,
    weakWords,
    nextSuggestion: latestResult?.feedback?.next_suggestion ?? null,
    goals,
    topics,
  };
}

export function buildContextualStarters(
  context: UmaCoachContext,
  isFirstTimeView: boolean
): CoachStarter[] {
  if (isFirstTimeView) {
    return [
      {
        id: 'starter-natural',
        label: 'Sound more natural',
        prompt: 'I want to sound more natural when speaking in everyday conversations.',
        category: 'conversation',
      },
      {
        id: 'starter-sounds',
        label: 'Work on difficult sounds',
        prompt: `Help me with a few challenging sounds in ${context.languageLabel}.`,
        category: 'sounds',
      },
      {
        id: 'starter-warmup',
        label: 'Short speaking warm-up',
        prompt: 'Give me a short speaking exercise to warm up.',
        category: 'exercise',
      },
    ];
  }

  const starters: CoachStarter[] = [];

  if (context.latestResult || (context.memorySnapshot?.recent_assessments.length ?? 0) > 0) {
    starters.push({
      id: 'starter-assessment',
      label: 'Discuss my latest assessment',
      prompt: 'Discuss my latest assessment in more detail.',
      category: 'assessment',
    });
  }

  if (context.weakWords.length > 0) {
    const wordList = context.weakWords
      .slice(0, 2)
      .map((w) => `"${w.word}"`)
      .join(' and ');
    starters.push({
      id: 'starter-weak-words',
      label: `Practice ${wordList}`,
      prompt: `Break down the pronunciation of ${wordList} from my recent reading.`,
      category: 'sounds',
    });
  } else {
    starters.push({
      id: 'starter-sounds-general',
      label: 'Help me with difficult sounds',
      prompt: "Help me with difficult sounds like 'th' and 'r'.",
      category: 'sounds',
    });
  }

  const topicLabel = context.topics[0] || 'everyday conversation';
  starters.push({
    id: 'starter-scenario',
    label: `Practice ${topicLabel.toLowerCase()}`,
    prompt: `Practice a real-world conversation about ${topicLabel.toLowerCase()}.`,
    category: 'conversation',
  });

  starters.push({
    id: 'starter-exercise',
    label: 'Give me a short speaking exercise',
    prompt: 'Give me a short speaking exercise.',
    category: 'exercise',
  });

  if (context.latestFeedback?.feedback_id) {
    starters.push({
      id: 'starter-uma-pref',
      label: 'Set focus to pronunciation (UMA)',
      prompt: 'Focus on pronunciation for the next 7 days.',
      category: 'memory',
    });
  }

  return starters;
}

export function buildRealOpeningMessages(
  context: UmaCoachContext,
  prioritizedFromResults = false
): CoachMessage[] {
  const messages: CoachMessage[] = [];
  const blocks: CoachRichBlock[] = [];

  if (context.latestResult) {
    const r = context.latestResult;
    const title = r.title || `${r.languageLabel} Reading Passage`;
    const pronScore = r.assessment?.metrics?.pronunciation ?? null;
    const accScore = r.assessment?.metrics?.accuracy ?? null;
    const compScore = r.assessment?.metrics?.completeness ?? null;

    blocks.push({
      type: 'assessment_reference',
      item: {
        id: `ref-${r.assessment?.assessment_id || 'latest'}`,
        dateLabel: formatShortDate(r.submittedAt),
        title,
        pronunciationScore: pronScore,
        accuracyScore: accScore,
        completenessScore: compScore,
        locale: r.locale,
        fullResult: r,
      },
    });

    if (context.weakWords.length > 0) {
      blocks.push({
        type: 'word_feedback',
        items: context.weakWords.slice(0, 2).map((w, idx) => ({
          id: `wf-real-${idx}`,
          word: w.word,
          phonetic: w.phonemes.length > 0 ? `/${w.phonemes.join('')}/` : undefined,
          issueLabel: w.errorTypes[0] || 'LOW ACCURACY',
          explanation:
            typeof w.accuracy === 'number'
              ? `Measured ${Math.round(w.accuracy)}% word accuracy in this attempt.`
              : 'Flagged in your most recent speech assessment.',
          suggestedCorrection: `Repeat "${w.word}" slowly at an even syllable pace.`,
        })),
      });
    }

    const scoreSummaryParts = [
      typeof pronScore === 'number' ? `${Math.round(pronScore)}% pronunciation` : null,
      typeof accScore === 'number' ? `${Math.round(accScore)}% accuracy` : null,
      typeof compScore === 'number' ? `${Math.round(compScore)}% completeness` : null,
    ].filter(Boolean);

    const introText = prioritizedFromResults
      ? `Your latest speaking assessment gives us a useful starting point${
          scoreSummaryParts.length > 0 ? ` (${scoreSummaryParts.join(', ')})` : ''
        }. Would you like to explore your pronunciation feedback or look at the patterns that appeared in "${title}"?`
      : r.feedback?.feedback_text
        ? r.feedback.feedback_text
        : `I reviewed your "${title}" reading in ${r.languageLabel}${
            scoreSummaryParts.length > 0 ? ` (${scoreSummaryParts.join(', ')})` : ''
          }. We can unpack any flagged words or practice them in context.`;

    const paragraphs: string[] = [];
    if (prioritizedFromResults && r.feedback?.feedback_text) {
      paragraphs.push(r.feedback.feedback_text);
    }
    if (r.feedback?.next_suggestion) {
      paragraphs.push(`Recommended next focus: ${r.feedback.next_suggestion}`);
    }

    const bullets: string[] = [];
    if (context.strongWords.length > 0) {
      bullets.push(`Strengths: clear articulation on ${context.strongWords.join(', ')}.`);
    }
    if (context.weakWords.length > 0) {
      bullets.push(
        `Focus words: ${context.weakWords
          .slice(0, 3)
          .map((w) =>
            typeof w.accuracy === 'number' ? `${w.word} (${Math.round(w.accuracy)}%)` : w.word
          )
          .join(', ')}.`
      );
    }

    messages.push({
      id: 'real-opening-1',
      role: 'assistant',
      text: introText,
      paragraphs: paragraphs.length > 0 ? paragraphs : undefined,
      bullets: bullets.length > 0 ? bullets : undefined,
      blocks,
      createdAt: new Date().toISOString(),
      source: 'uma_feedback_context',
      sourceBadge: r.feedback
        ? 'REAL SESSION FEEDBACK + ASSESSMENT'
        : 'LOCAL ASSESSMENT CONTEXT',
      feedbackId: r.feedback?.feedback_id,
    });
  } else if (context.memorySnapshot && context.memorySnapshot.recent_assessments.length > 0) {
    const latest = context.memorySnapshot.recent_assessments[0];
    const pron = latest.pronunciation_score;
    blocks.push({
      type: 'assessment_reference',
      item: {
        id: `ref-backend-${latest.assessment_id}`,
        dateLabel: formatShortDate(latest.created_at),
        title: `${context.languageLabel} Assessment`,
        pronunciationScore: pron,
        accuracyScore: latest.accuracy_score,
        completenessScore: latest.completeness_score,
        locale: context.locale,
        fullResult: null,
      },
    });
    messages.push({
      id: 'real-backend-opening-1',
      role: 'assistant',
      text: `I found your recent ${context.languageLabel} assessment in UMA memory${
        typeof pron === 'number' ? ` (${Math.round(pron)}% pronunciation)` : ''
      }. Share a speaking preference or ask for a focused practice prompt below.`,
      blocks,
      createdAt: new Date().toISOString(),
      source: 'uma_memory_agent',
      sourceBadge: 'UMA MEMORY CONTEXT',
    });
  }

  return messages;
}

/** Isolated DEV-only preview conversation matching the Stitch reference structure */
export function buildDevSampleConversation(): CoachMessage[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'dev-sample-1',
      role: 'assistant',
      text: 'Sample preview conversation (not from backend AI). When you complete a real assessment, your actual score, passage title, and feedback appear here automatically.',
      blocks: [
        {
          type: 'pronunciation_explanation',
          items: [
            {
              id: 'dev-pe-1',
              word: 'Three',
              phonetic: '/θriː/',
              explanation:
                'Let air flow lightly between your tongue tip and upper teeth, then curl back smoothly into /r/ without stopping the breath.',
            },
          ],
        },
        {
          type: 'word_feedback',
          items: [
            {
              id: 'dev-wf-1',
              word: 'Steadily',
              phonetic: '/ˈstɛd.ə.li/',
              issueLabel: 'UNSTRESSED SCHWA',
              explanation:
                'Illustrative example: keep the middle /ə/ soft and brief so "stead-ə-li" flows in one breath.',
            },
          ],
        },
        {
          type: 'mini_exercise',
          item: {
            id: 'dev-ex-1',
            label: 'SAMPLE EXERCISE · CLUSTER & RHYTHM',
            phrase: '“Three travelers walked steadily through the quiet morning.”',
            instructions:
              'Read aloud twice — first at a calm, deliberate tempo, then at natural conversational speed.',
            alternatePhrases: [
              '“Deliberate rhythm carries every conversation forward.”',
              '“The thoughtful architect sketched three broad arches.”',
            ],
            practiced: false,
          },
        },
        {
          type: 'real_world_scenario',
          item: {
            id: 'dev-sc-1',
            category: 'SAMPLE SCENARIO · ORDERING AT A CAFÉ',
            promptLine: '“Could I get three oat lattes, please—and take your time.”',
            starterPrompt:
              "Let's roleplay ordering at a busy café so I can practice 'three' at natural speed.",
          },
        },
      ],
      createdAt: now,
      source: 'frontend_demo',
      sourceBadge: 'DEV SAMPLE PREVIEW',
    },
  ];
}

/**
 * Isolated demo fallback for open-ended coaching questions not handled by UMA's
 * structured memory-extraction endpoint. Never claims to be a live LLM response.
 */
function generateDemoCoachReply(userText: string, context: UmaCoachContext): CoachMessage {
  const lower = userText.toLowerCase();
  const now = new Date().toISOString();

  if (lower.includes('café') || lower.includes('roleplay') || lower.includes('travel') || lower.includes('scenario') || lower.includes('conversation')) {
    return {
      id: `demo-${Date.now()}`,
      role: 'assistant',
      text: "Let's practice a short real-world exchange (frontend demo fallback — no conversational tutor endpoint exists on the backend yet). Imagine stepping up to the counter:",
      blocks: [
        {
          type: 'real_world_scenario',
          item: {
            id: `sc-${Date.now()}`,
            category: 'REAL-WORLD SCENARIO · EVERYDAY CONVERSATION',
            promptLine:
              '“Hi, could I get three oat lattes and a quiet table near the window, please?”',
            starterPrompt: 'Give me a follow-up customer reply in this café scenario.',
          },
        },
      ],
      createdAt: now,
      source: 'frontend_demo',
      sourceBadge: 'DEMO COACH FALLBACK',
    };
  }

  if (
    lower.includes('assessment') ||
    lower.includes('report') ||
    lower.includes('pattern') ||
    lower.includes('strength') ||
    lower.includes('recommend') ||
    lower.includes('feedback')
  ) {
    if (context.latestResult) {
      const r = context.latestResult;
      const pron = r.assessment?.metrics?.pronunciation;
      const acc = r.assessment?.metrics?.accuracy;
      const comp = r.assessment?.metrics?.completeness;
      const blocks: CoachRichBlock[] = [
        {
          type: 'assessment_reference',
          item: {
            id: `ref-reply-${Date.now()}`,
            dateLabel: formatShortDate(r.submittedAt),
            title: r.title || `${r.languageLabel} Assessment`,
            pronunciationScore: pron ?? null,
            accuracyScore: acc ?? null,
            completenessScore: comp ?? null,
            locale: r.locale,
            fullResult: r,
          },
        },
      ];
      if (context.weakWords.length > 0) {
        blocks.push({
          type: 'word_feedback',
          items: context.weakWords.slice(0, 2).map((w, idx) => ({
            id: `wf-reply-${idx}-${Date.now()}`,
            word: w.word,
            phonetic: w.phonemes.length > 0 ? `/${w.phonemes.join('')}/` : undefined,
            issueLabel: w.errorTypes[0] || 'FOCUS WORD',
            explanation:
              typeof w.accuracy === 'number'
                ? `Real score: ${Math.round(w.accuracy)}% word accuracy in your last reading.`
                : 'Flagged during your latest reading assessment.',
          })),
        });
      }
      const bullets: string[] = [];
      if (context.strongWords.length > 0) {
        bullets.push(`Strengths: accurate pronunciation on ${context.strongWords.join(', ')}.`);
      }
      if (context.nextSuggestion) {
        bullets.push(`Assessment recommendation: ${context.nextSuggestion}`);
      }
      return {
        id: `demo-${Date.now()}`,
        role: 'assistant',
        text: `Here is your actual recorded assessment summary for "${r.title || r.languageLabel}"${
          typeof pron === 'number' ? ` (${Math.round(pron)}% pronunciation` : ''
        }${typeof acc === 'number' ? `, ${Math.round(acc)}% accuracy` : ''}${
          typeof comp === 'number' ? `, ${Math.round(comp)}% completeness)` : ')'
        }.`,
        bullets: bullets.length > 0 ? bullets : undefined,
        blocks,
        createdAt: now,
        source: 'uma_feedback_context',
        sourceBadge: 'LOCAL ASSESSMENT DATA + DEMO GUIDE',
      };
    }

    return {
      id: `demo-${Date.now()}`,
      role: 'assistant',
      text: 'You do not have a completed reading assessment stored yet. Once you finish a reading passage on /assess, I can reference your actual Pronunciation, Accuracy, Completeness, and word-level scores here.',
      createdAt: now,
      source: 'frontend_demo',
      sourceBadge: 'DEMO COACH FALLBACK',
    };
  }

  if (lower.includes('sound') || lower.includes('th') || lower.includes('exercise') || lower.includes('warm') || lower.includes('pronunciation')) {
    const focusWord = context.weakWords[0]?.word || 'three';
    return {
      id: `demo-${Date.now()}`,
      role: 'assistant',
      text: `Let's practice with a concise articulation breakdown and short reading prompt (demo coaching content):`,
      blocks: [
        {
          type: 'pronunciation_explanation',
          items: [
            {
              id: `pe-${Date.now()}`,
              word: focusWord,
              phonetic: focusWord.toLowerCase() === 'three' ? '/θriː/' : undefined,
              explanation:
                focusWord.toLowerCase() === 'three'
                  ? 'Keep airflow steady between your tongue tip and upper teeth before gliding into /r/.'
                  : `Keep each syllable distinct in "${focusWord}" without rushing unstressed vowels.`,
              articulationAdvice: 'Relax jaw tension and exhale smoothly on the first consonant.',
            },
          ],
        },
        {
          type: 'mini_exercise',
          item: {
            id: `ex-${Date.now()}`,
            label: 'MINI EXERCISE · PACING & CLARITY',
            phrase: `“Speak ${focusWord} clearly, then let the rest of the phrase flow evenly.”`,
            instructions: 'Read aloud twice: once slowly, once at natural speaking cadence.',
            alternatePhrases: [
              '“Three calm breaths before beginning a complex sentence.”',
              '“Clear phrasing helps listeners follow every detail effortlessly.”',
            ],
            practiced: false,
          },
        },
      ],
      createdAt: now,
      source: 'frontend_demo',
      sourceBadge: 'DEMO COACH FALLBACK',
    };
  }

  return {
    id: `demo-${Date.now()}`,
    role: 'assistant',
    text: `Thanks for sharing that. Note: Free-form conversational coaching uses an isolated frontend demo response right now because the backend currently exposes UMA strictly for structured preference/dispute extraction (linked to a session feedback). To update real UMA memory when a session feedback is active, try phrasing preferences like "Explain in Spanish" or "Focus on fluency for 7 days".`,
    createdAt: now,
    source: 'frontend_demo',
    sourceBadge: 'DEMO COACH FALLBACK',
  };
}

export interface SendTurnOutcome {
  assistantMessage: CoachMessage;
  memoryMutated: boolean;
  resolvedFeedbackId: string | null;
}

export async function sendMessageThroughUmaOrFallback(params: {
  userText: string;
  context: UmaCoachContext;
  linkedFeedbackId?: string | null;
}): Promise<SendTurnOutcome> {
  const { userText, context, linkedFeedbackId } = params;
  const feedbackId = linkedFeedbackId || context.latestFeedback?.feedback_id || null;

  // Use genuine POST /api/v1/feedback/{feedback_id}/reply ONLY when a valid feedback_id exists
  if (feedbackId) {
    try {
      const clientMessageId = `coach-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const resp = await voxtraceApi.replyToFeedback(
        context.userId,
        feedbackId,
        userText,
        clientMessageId,
        true
      );
      const jobResult = (resp.job?.result || {}) as Record<string, unknown>;
      const action = typeof jobResult.action === 'string' ? jobResult.action : 'noop';
      const reason = typeof jobResult.reason === 'string' ? jobResult.reason : '';
      const committedRev =
        typeof jobResult.committed_revision === 'number' ? jobResult.committed_revision : null;

      if (action === 'propose_fact_changes' || action === 'dispute_hypothesis') {
        const changes = Array.isArray(jobResult.accepted_changes)
          ? jobResult.accepted_changes
          : [];
        return {
          memoryMutated: true,
          resolvedFeedbackId: feedbackId,
          assistantMessage: {
            id: `uma-${resp.message_id}`,
            role: 'assistant',
            text:
              action === 'dispute_hypothesis'
                ? `Got it — I recorded your dispute in UMA memory so that pattern is marked as disputed.`
                : `Got it — I updated your personal UMA learning profile based on what you shared.`,
            paragraphs: reason ? [reason] : undefined,
            memoryActionSummary: `UMA Memory Agent (${action}) · ${
              committedRev !== null ? `Committed revision ${committedRev}` : 'Memory updated'
            }${changes.length > 0 ? ` · ${changes.length} change(s) applied` : ''}`,
            createdAt: new Date().toISOString(),
            source: 'uma_memory_agent',
            sourceBadge: 'UMA MEMORY AGENT · BACKEND SYNCED',
            feedbackId,
          },
        };
      }

      if (action === 'clarification') {
        const question =
          typeof jobResult.clarification_question === 'string'
            ? jobResult.clarification_question
            : 'Could you clarify which preference or observation you would like to update?';
        return {
          memoryMutated: false,
          resolvedFeedbackId: feedbackId,
          assistantMessage: {
            id: `uma-${resp.message_id}`,
            role: 'assistant',
            text: question,
            memoryActionSummary:
              'UMA Memory Agent requested clarification before modifying saved preferences.',
            createdAt: new Date().toISOString(),
            source: 'uma_memory_agent',
            sourceBadge: 'UMA MEMORY AGENT · CLARIFICATION',
            feedbackId,
          },
        };
      }

      // action === 'noop': UMA inspected the reply and made no memory mutation.
      // Return isolated demo coaching reply with explicit transparency that backend UMA returned noop.
      const demoReply = generateDemoCoachReply(userText, context);
      demoReply.memoryActionSummary =
        reason ||
        'UMA Memory Agent inspected this reply (no durable profile mutation extracted; open-ended coaching reply is a frontend demo fallback).';
      return {
        memoryMutated: false,
        resolvedFeedbackId: feedbackId,
        assistantMessage: demoReply,
      };
    } catch {
      // Backend call failed cleanly -> fall back without pretending server sync succeeded
      const demoReply = generateDemoCoachReply(userText, context);
      demoReply.memoryActionSummary =
        'Backend UMA reply endpoint was unreachable; showing local demo fallback response.';
      return {
        memoryMutated: false,
        resolvedFeedbackId: feedbackId,
        assistantMessage: demoReply,
      };
    }
  }

  // No feedback_id exists yet -> isolated demo fallback (with subtle latency parity)
  return {
    memoryMutated: false,
    resolvedFeedbackId: null,
    assistantMessage: generateDemoCoachReply(userText, context),
  };
}
