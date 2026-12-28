import { motion } from 'motion/react';
import type { CoachMessage, CoachRichBlock } from '../../types/aiCoach';
import {
  AssessmentReferenceCard,
  MiniExerciseCard,
  PronunciationExplanationGrid,
  RealWorldScenarioCard,
} from './RichLearningBlocks';

export interface CoachMessageItemProps {
  message: CoachMessage;
  onStartRoleplay: (prompt: string) => void;
  onToggleExercisePracticed: (messageId: string, exerciseId: string, practiced: boolean) => void;
}

function renderRichBlock(
  block: CoachRichBlock,
  messageId: string,
  index: number,
  onStartRoleplay: (prompt: string) => void,
  onToggleExercisePracticed: (messageId: string, exerciseId: string, practiced: boolean) => void
) {
  switch (block.type) {
    case 'assessment_reference':
      return <AssessmentReferenceCard key={`${messageId}-blk-${index}`} item={block.item} />;
    case 'pronunciation_explanation':
      return (
        <PronunciationExplanationGrid
          key={`${messageId}-blk-${index}`}
          pronunciationItems={block.items}
        />
      );
    case 'word_feedback':
      return (
        <PronunciationExplanationGrid
          key={`${messageId}-blk-${index}`}
          wordFeedbackItems={block.items}
        />
      );
    case 'mini_exercise':
      return (
        <MiniExerciseCard
          key={`${messageId}-blk-${index}`}
          item={block.item}
          onTogglePracticed={(exerciseId, practiced) =>
            onToggleExercisePracticed(messageId, exerciseId, practiced)
          }
        />
      );
    case 'real_world_scenario':
      return (
        <RealWorldScenarioCard
          key={`${messageId}-blk-${index}`}
          item={block.item}
          onStartRoleplay={onStartRoleplay}
        />
      );
  }
}

export function CoachMessageItem({
  message,
  onStartRoleplay,
  onToggleExercisePracticed,
}: CoachMessageItemProps) {
  if (message.role === 'user') {
    return (
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
        className="flex justify-end"
      >
        <div className="rounded-lg border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-sm max-w-[82%]">
          <p className="font-body text-body-md text-light-on-surface text-pretty whitespace-pre-wrap">
            {message.text}
          </p>
        </div>
      </motion.div>
    );
  }

  // Merge adjacent pronunciation_explanation and word_feedback blocks into one 2-col grid when consecutive
  const renderBlocks = () => {
    const blocks = message.blocks || [];
    const nodes: JSX.Element[] = [];
    for (let i = 0; i < blocks.length; i++) {
      const curr = blocks[i];
      const next = blocks[i + 1];
      if (curr.type === 'pronunciation_explanation' && next?.type === 'word_feedback') {
        nodes.push(
          <PronunciationExplanationGrid
            key={`${message.id}-grid-${i}`}
            pronunciationItems={curr.items}
            wordFeedbackItems={next.items}
          />
        );
        i++;
        continue;
      }
      nodes.push(
        renderRichBlock(curr, message.id, i, onStartRoleplay, onToggleExercisePracticed)
      );
    }
    return nodes;
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
      className="flex flex-col items-start gap-gutter-md border-l-2 border-forest-green/35 pl-gutter-md md:pl-gutter-lg"
    >
      <div className="flex flex-wrap items-center gap-gutter-xs">
        <span className="font-mono text-mono-sm uppercase text-forest-green">UMA</span>
        <span className="font-mono text-mono-sm text-light-on-surface-variant">
          · Learning companion
        </span>
        {message.sourceBadge && (
          <span
            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] uppercase ${
              message.source === 'uma_memory_agent'
                ? 'border-forest-green/40 bg-light-surface-container text-forest-green'
                : message.source === 'uma_feedback_context'
                  ? 'border-light-outline-variant bg-light-surface-container-low text-light-on-surface-variant'
                  : 'border-light-outline-variant/70 bg-light-surface-container-low text-light-outline'
            }`}
          >
            {message.source === 'uma_memory_agent' && (
              <span className="w-1.5 h-1.5 rounded-full bg-acid-lime border border-forest-green" />
            )}
            <span>{message.sourceBadge}</span>
          </span>
        )}
      </div>

      {message.text && (
        <p className="font-body text-body-md text-light-on-surface max-w-[62ch] leading-relaxed text-pretty whitespace-pre-wrap">
          {message.text}
        </p>
      )}

      {message.paragraphs?.map((para, idx) => (
        <p
          key={`${message.id}-p-${idx}`}
          className="font-body text-body-md text-light-on-surface max-w-[62ch] leading-relaxed text-pretty"
        >
          {para}
        </p>
      ))}

      {message.bullets && message.bullets.length > 0 && (
        <ul className="flex flex-col gap-1.5 list-disc pl-5 font-body text-body-md text-light-on-surface max-w-[60ch]">
          {message.bullets.map((bullet, idx) => (
            <li key={`${message.id}-b-${idx}`} className="text-pretty">
              {bullet}
            </li>
          ))}
        </ul>
      )}

      {message.memoryActionSummary && (
        <div className="rounded-md border border-forest-green/30 bg-light-surface-container-low px-gutter-sm py-1.5 font-mono text-[11px] text-forest-green">
          {message.memoryActionSummary}
        </div>
      )}

      {renderBlocks()}
    </motion.div>
  );
}
