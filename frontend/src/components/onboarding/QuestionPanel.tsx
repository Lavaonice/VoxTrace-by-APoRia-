import { motion, type Variants } from 'motion/react';
import type { OnboardingQuestion } from '../../data/onboardingQuestions';
import { AnswerList } from './AnswerList';
import { NavigationControls } from './NavigationControls';
import { ProgressIndicator } from './ProgressIndicator';

export const swingVariants: Variants = {
  initial: (direction: number) =>
    direction >= 0
      ? {
          opacity: 0,
          x: 0,
          y: 40,
          z: -140,
          scale: 0.93,
          rotateX: 0,
          rotateY: 0,
          rotateZ: 0,
        }
      : {
          opacity: 0,
          x: '12%',
          y: '14%',
          z: -320,
          scale: 0.86,
          rotateX: 22,
          rotateY: -40,
          rotateZ: -20,
        },
  animate: {
    opacity: 1,
    x: 0,
    y: 0,
    z: 0,
    scale: 1,
    rotateX: 0,
    rotateY: 0,
    rotateZ: 0,
    transition: {
      delay: 0.9,
      duration: 1.6,
      ease: [0.22, 1, 0.36, 1],
      opacity: {
        delay: 0.95,
        duration: 1.55,
        ease: [0.33, 1, 0.68, 1],
      },
    },
  },
  exit: (direction: number) =>
    direction >= 0
      ? {
          opacity: 0,
          x: '12%',
          y: '14%',
          z: -320,
          scale: 0.86,
          rotateX: 22,
          rotateY: -40,
          rotateZ: -20,
          transition: {
            duration: 1.5,
            ease: [0.42, 0, 0.2, 1],
            opacity: {
              duration: 1.35,
              delay: 0.15,
              ease: [0.4, 0, 0.2, 1],
            },
          },
        }
      : {
          opacity: 0,
          x: 0,
          y: 40,
          z: -140,
          scale: 0.93,
          rotateX: 0,
          rotateY: 0,
          rotateZ: 0,
          transition: {
            duration: 1.5,
            ease: [0.42, 0, 0.2, 1],
            opacity: {
              duration: 1.35,
              delay: 0.15,
              ease: [0.4, 0, 0.2, 1],
            },
          },
        },
};

export interface QuestionPanelProps {
  question: OnboardingQuestion;
  stepIndex: number;
  totalSteps: number;
  selectedValues: readonly string[];
  direction: 1 | -1;
  onSelect: (option: string) => void;
  onBack: () => void;
  onNext: () => void;
}

export function QuestionPanel({
  question,
  stepIndex,
  totalSteps,
  selectedValues,
  direction,
  onSelect,
  onBack,
  onNext,
}: QuestionPanelProps) {
  const summaryText =
    question.selectionMode === 'single'
      ? selectedValues[0]?.toUpperCase() || 'SELECT ONE'
      : `${selectedValues.length} SELECTED`;

  const canGoNext = selectedValues.length > 0;

  return (
    <motion.section
      key={question.id}
      custom={direction}
      variants={swingVariants}
      initial="initial"
      animate="animate"
      exit="exit"
      style={{ transformOrigin: '92% 96%', transformStyle: 'preserve-3d' }}
      aria-label={`Onboarding step ${question.stepNumber} of ${String(totalSteps).padStart(2, '0')}`}
      className="onboarding-stage w-full grid grid-cols-1 lg:grid-cols-12 border border-light-outline-variant bg-light-surface-container-lowest rounded-sm overflow-hidden"
    >
      <AnswerList
        eyebrow={question.eyebrow}
        questionTitle={question.title}
        options={question.options}
        selectedValues={selectedValues}
        selectionMode={question.selectionMode}
        onSelect={onSelect}
      />

      <div className="lg:col-span-5 bg-light-surface-container-low px-gutter-xl md:px-gutter-2xl py-gutter-2xl md:py-section-sm flex flex-col justify-between gap-gutter-2xl">
        <ProgressIndicator
          stepIndex={stepIndex}
          totalSteps={totalSteps}
          summaryText={summaryText}
        />

        <div className="flex flex-col gap-gutter-lg my-auto">
          <h1 className="font-display text-headline-lg-mobile md:text-headline-lg text-forest-green text-balance">
            {question.title}
          </h1>
          <p className="font-body text-body-lg text-light-on-surface-variant text-pretty max-w-prose">
            {question.description}
          </p>
        </div>

        <NavigationControls
          canGoBack={stepIndex > 0}
          canGoNext={canGoNext}
          onBack={onBack}
          onNext={onNext}
        />
      </div>
    </motion.section>
  );
}
