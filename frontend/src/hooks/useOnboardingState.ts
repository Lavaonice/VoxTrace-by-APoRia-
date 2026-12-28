import { useCallback, useEffect, useState } from 'react';
import {
  ONBOARDING_QUESTIONS,
  type OnboardingQuestionId,
} from '../data/onboardingQuestions';

const STORAGE_KEY = 'voxtrace.onboarding.v1';

export type OnboardingAnswers = Record<OnboardingQuestionId, string[]>;

interface PersistedOnboardingState {
  currentStep: number; // 0..6 for questions, 7 for completion screen
  answers: OnboardingAnswers;
}

const DEFAULT_ANSWERS: OnboardingAnswers = {
  explanationLanguage: [],
  proficiencyLevel: [],
  learningMotivation: [],
  skillsToImprove: [],
  interestingTopics: [],
  learningStyle: [],
  studyFrequency: [],
};

function loadInitialState(): PersistedOnboardingState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { currentStep: 0, answers: { ...DEFAULT_ANSWERS } };
    const parsed = JSON.parse(raw) as Partial<PersistedOnboardingState>;
    const step =
      typeof parsed.currentStep === 'number' &&
      parsed.currentStep >= 0 &&
      parsed.currentStep <= ONBOARDING_QUESTIONS.length
        ? parsed.currentStep
        : 0;
    const answers: OnboardingAnswers = { ...DEFAULT_ANSWERS };
    if (parsed.answers && typeof parsed.answers === 'object') {
      for (const q of ONBOARDING_QUESTIONS) {
        const val = parsed.answers[q.id];
        if (Array.isArray(val)) {
          answers[q.id] = val.filter(
            (item): item is string => typeof item === 'string' && q.options.includes(item)
          );
        }
      }
    }
    return { currentStep: step, answers };
  } catch {
    return { currentStep: 0, answers: { ...DEFAULT_ANSWERS } };
  }
}

export function useOnboardingState() {
  const [state, setState] = useState<PersistedOnboardingState>(loadInitialState);
  const [direction, setDirection] = useState<1 | -1>(1);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors
    }
  }, [state]);

  const selectOption = useCallback(
    (questionId: OnboardingQuestionId, option: string, mode: 'single' | 'multiple') => {
      setState((prev) => {
        const current = prev.answers[questionId] ?? [];
        let nextValues: string[];
        if (mode === 'single') {
          nextValues = [option];
        } else {
          nextValues = current.includes(option)
            ? current.filter((item) => item !== option)
            : [...current, option];
        }
        return {
          ...prev,
          answers: {
            ...prev.answers,
            [questionId]: nextValues,
          },
        };
      });
    },
    []
  );

  const goNext = useCallback(() => {
    setDirection(1);
    setState((prev) => ({
      ...prev,
      currentStep: Math.min(ONBOARDING_QUESTIONS.length, prev.currentStep + 1),
    }));
  }, []);

  const goBack = useCallback(() => {
    setDirection(-1);
    setState((prev) => ({
      ...prev,
      currentStep: Math.max(0, prev.currentStep - 1),
    }));
  }, []);

  const goToStep = useCallback((stepIndex: number) => {
    setState((prev) => {
      setDirection(stepIndex >= prev.currentStep ? 1 : -1);
      return {
        ...prev,
        currentStep: Math.max(0, Math.min(ONBOARDING_QUESTIONS.length, stepIndex)),
      };
    });
  }, []);

  const resetOnboarding = useCallback(() => {
    setDirection(-1);
    setState({ currentStep: 0, answers: { ...DEFAULT_ANSWERS } });
  }, []);

  return {
    currentStep: state.currentStep,
    answers: state.answers,
    direction,
    isComplete: state.currentStep >= ONBOARDING_QUESTIONS.length,
    selectOption,
    goNext,
    goBack,
    goToStep,
    resetOnboarding,
  };
}
