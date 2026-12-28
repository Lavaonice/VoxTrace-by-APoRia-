import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type {
  AssessmentReferenceCardData,
  MiniExerciseCardData,
  PronunciationExplanationCardData,
  RealWorldScenarioCardData,
  WordFeedbackCardData,
} from '../../types/aiCoach';

const RESULT_STORAGE_KEY = 'voxtrace_assessment_result';

export function PronunciationExplanationGrid({
  pronunciationItems = [],
  wordFeedbackItems = [],
}: {
  pronunciationItems?: PronunciationExplanationCardData[];
  wordFeedbackItems?: WordFeedbackCardData[];
}) {
  if (pronunciationItems.length === 0 && wordFeedbackItems.length === 0) return null;

  return (
    <div className="w-full grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
      {pronunciationItems.map((card) => (
        <div
          key={card.id}
          className="rounded-lg border border-light-outline-variant bg-light-surface-container-lowest p-gutter-md flex flex-col gap-gutter-xs"
        >
          <div className="flex items-baseline justify-between gap-gutter-xs">
            <span className="font-title text-title-lg text-forest-green">{card.word}</span>
            {card.phonetic && (
              <span className="font-mono text-mono-sm text-light-on-surface-variant">
                {card.phonetic}
              </span>
            )}
          </div>
          <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant">
            SOUND EXPLANATION
          </span>
          <p className="font-body text-body-md text-light-on-surface text-pretty">
            {card.explanation}
          </p>
          {card.articulationAdvice && (
            <p className="font-body text-[14px] text-light-on-surface-variant border-t border-light-outline-variant/50 pt-gutter-xs mt-gutter-xs text-pretty">
              {card.articulationAdvice}
            </p>
          )}
        </div>
      ))}

      {wordFeedbackItems.map((card) => (
        <div
          key={card.id}
          className="rounded-lg border border-light-outline-variant bg-light-surface-container-lowest p-gutter-md flex flex-col gap-gutter-xs"
        >
          <div className="flex items-baseline justify-between gap-gutter-xs">
            <span className="font-title text-title-lg text-forest-green">{card.word}</span>
            {card.phonetic && (
              <span className="font-mono text-mono-sm text-light-on-surface-variant">
                {card.phonetic}
              </span>
            )}
          </div>
          <span className="font-mono text-mono-sm uppercase text-forest-green inline-flex items-center gap-1">
            <span
              className="w-1.5 h-1.5 rounded-full bg-acid-lime border border-forest-green"
              aria-hidden="true"
            />
            <span>WORD FEEDBACK · {card.issueLabel}</span>
          </span>
          <p className="font-body text-body-md text-light-on-surface text-pretty">
            {card.explanation}
          </p>
          {card.suggestedCorrection && (
            <p className="font-body text-[14px] text-forest-green border-t border-light-outline-variant/50 pt-gutter-xs mt-gutter-xs text-pretty">
              Try: {card.suggestedCorrection}
            </p>
          )}
        </div>
      ))}
    </div>
  );
}

export function MiniExerciseCard({
  item,
  onTogglePracticed,
}: {
  item: MiniExerciseCardData;
  onTogglePracticed?: (exerciseId: string, practiced: boolean) => void;
}) {
  const [phraseIdx, setPhraseIdx] = useState(0);
  const [localPracticed, setLocalPracticed] = useState(Boolean(item.practiced));

  const phrases = [item.phrase, ...(item.alternatePhrases || [])];
  const activePhrase = phrases[phraseIdx % phrases.length] || item.phrase;
  const practiced = item.practiced ?? localPracticed;

  const handleToggle = () => {
    const next = !practiced;
    setLocalPracticed(next);
    onTogglePracticed?.(item.id, next);
  };

  const handleNextPhrase = () => {
    if (phrases.length <= 1) return;
    setPhraseIdx((idx) => (idx + 1) % phrases.length);
    setLocalPracticed(false);
    onTogglePracticed?.(item.id, false);
  };

  return (
    <div className="w-full rounded-lg border border-light-outline-variant bg-light-surface-container-low p-gutter-md flex flex-col gap-gutter-sm">
      <div className="flex flex-wrap items-center justify-between gap-gutter-xs">
        <span className="font-mono text-mono-sm uppercase text-forest-green">{item.label}</span>
        <span
          className={`font-mono text-mono-sm uppercase ${
            practiced ? 'text-forest-green font-medium' : 'text-light-on-surface-variant'
          }`}
        >
          {practiced ? 'PRACTICED' : 'READY TO PRACTICE'}
        </span>
      </div>
      <p className="font-headline text-headline-sm text-forest-green text-pretty">{activePhrase}</p>
      <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
        {item.instructions}
      </p>
      <div className="flex flex-wrap items-center gap-gutter-sm pt-gutter-xs">
        <button
          type="button"
          onClick={handleToggle}
          className={`inline-flex items-center gap-1.5 rounded-full border border-forest-green px-gutter-md py-gutter-xs font-mono text-mono-sm uppercase transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green ${
            practiced
              ? 'bg-forest-green text-on-forest-green'
              : 'bg-transparent text-forest-green hover:bg-forest-green hover:text-on-forest-green'
          }`}
        >
          <span className="material-symbols-outlined text-body-md" aria-hidden="true">
            check
          </span>
          <span>{practiced ? 'Practiced' : 'Mark as practiced'}</span>
        </button>
        {phrases.length > 1 && (
          <button
            type="button"
            onClick={handleNextPhrase}
            className="font-mono text-mono-sm uppercase text-light-on-surface-variant hover:text-forest-green transition-colors px-gutter-sm py-gutter-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green rounded-full"
          >
            Try another phrase
          </button>
        )}
      </div>
    </div>
  );
}

export function RealWorldScenarioCard({
  item,
  onStartRoleplay,
}: {
  item: RealWorldScenarioCardData;
  onStartRoleplay: (prompt: string) => void;
}) {
  return (
    <div className="w-full rounded-lg border border-light-outline-variant/80 bg-light-surface-container-lowest px-gutter-md py-gutter-sm flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm">
      <div className="flex flex-col gap-0.5">
        <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant">
          {item.category}
        </span>
        <p className="font-body text-body-md text-light-on-surface">{item.promptLine}</p>
      </div>
      <button
        type="button"
        onClick={() => onStartRoleplay(item.starterPrompt)}
        className="font-mono text-mono-sm uppercase text-forest-green hover:underline shrink-0 text-left sm:text-right focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green rounded-sm"
      >
        Roleplay this →
      </button>
    </div>
  );
}

export function AssessmentReferenceCard({ item }: { item: AssessmentReferenceCardData }) {
  const navigate = useNavigate();

  const handleOpenReport = () => {
    if (item.fullResult) {
      try {
        sessionStorage.setItem(RESULT_STORAGE_KEY, JSON.stringify(item.fullResult));
      } catch {
        // ignore storage failure
      }
      navigate('/results', { state: item.fullResult });
      return;
    }
    navigate('/progress');
  };

  return (
    <div className="w-full rounded-lg border border-light-outline-variant bg-light-surface-container-low px-gutter-md py-gutter-sm flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm">
      <div className="flex flex-col gap-0.5">
        <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant">
          ASSESSMENT REFERENCE · {item.dateLabel}
        </span>
        <p className="font-body text-body-md text-light-on-surface">
          {item.title}
          {typeof item.pronunciationScore === 'number' && (
            <>
              {' '}
              ·{' '}
              <span className="text-forest-green font-medium tabular-nums">
                {Math.round(item.pronunciationScore)}% Pronunciation
              </span>
            </>
          )}
        </p>
      </div>
      <button
        type="button"
        onClick={handleOpenReport}
        className="inline-flex items-center gap-1 font-mono text-mono-sm uppercase text-forest-green hover:underline shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green rounded-sm"
      >
        <span>{item.fullResult ? 'View report' : 'View in progress'}</span>
        <span className="material-symbols-outlined text-body-md" aria-hidden="true">
          arrow_forward
        </span>
      </button>
    </div>
  );
}
