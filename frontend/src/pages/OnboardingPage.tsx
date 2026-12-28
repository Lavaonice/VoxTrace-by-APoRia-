import { AnimatePresence, MotionConfig } from 'motion/react';
import { CompletionScreen } from '../components/onboarding/CompletionScreen';
import { OnboardingLayout } from '../components/onboarding/OnboardingLayout';
import { QuestionPanel } from '../components/onboarding/QuestionPanel';
import { ONBOARDING_QUESTIONS } from '../data/onboardingQuestions';
import { useOnboardingState } from '../hooks/useOnboardingState';

export function OnboardingPage() {
  const {
    currentStep,
    answers,
    direction,
    isComplete,
    selectOption,
    goNext,
    goBack,
    goToStep,
  } = useOnboardingState();

  const totalSteps = ONBOARDING_QUESTIONS.length;
  const activeQuestion = ONBOARDING_QUESTIONS[currentStep];

  const headerStatus = isComplete
    ? 'ONBOARDING · COMPLETE'
    : `ONBOARDING · ${activeQuestion.stepNumber} / ${String(totalSteps).padStart(2, '0')}`;

  return (
    <OnboardingLayout headerStatus={headerStatus}>
      <MotionConfig reducedMotion="user">
        <AnimatePresence mode="popLayout" custom={direction}>
          {isComplete ? (
            <CompletionScreen
              key="onboarding-complete"
              answers={answers}
              direction={direction}
              onBack={goBack}
              onEditStep={goToStep}
            />
          ) : (
            <QuestionPanel
              key={activeQuestion.id}
              question={activeQuestion}
              stepIndex={currentStep}
              totalSteps={totalSteps}
              selectedValues={answers[activeQuestion.id] ?? []}
              direction={direction}
              onSelect={(option) =>
                selectOption(activeQuestion.id, option, activeQuestion.selectionMode)
              }
              onBack={goBack}
              onNext={goNext}
            />
          )}
        </AnimatePresence>
      </MotionConfig>
    </OnboardingLayout>
  );
}
