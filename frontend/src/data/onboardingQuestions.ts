export type OnboardingQuestionId =
  | 'explanationLanguage'
  | 'proficiencyLevel'
  | 'learningMotivation'
  | 'skillsToImprove'
  | 'interestingTopics'
  | 'learningStyle'
  | 'studyFrequency';

export interface OnboardingQuestion {
  id: OnboardingQuestionId;
  stepNumber: string;
  eyebrow: string;
  title: string;
  description: string;
  selectionMode: 'single' | 'multiple';
  summaryLabel: string;
  options: readonly string[];
}

export const ONBOARDING_QUESTIONS: readonly OnboardingQuestion[] = [
  {
    id: 'explanationLanguage',
    stepNumber: '01',
    eyebrow: 'SELECT EXPLANATION LANGUAGE',
    title: 'Explanations will be in ...',
    description:
      'Choose the language VoxTrace uses for session guidance, pronunciation notes, and feedback as you learn.',
    selectionMode: 'single',
    summaryLabel: 'EXPLANATION',
    options: [
      'English',
      'Spanish',
      'Spanish (LATAM)',
      'Ukrainian',
      'French',
      'Arabic',
      'Turkish',
    ],
  },
  {
    id: 'proficiencyLevel',
    stepNumber: '02',
    eyebrow: 'SELECT CURRENT LEVEL',
    title: 'What is your current level?',
    description:
      'Your starting level calibrates reading passage difficulty, pacing, and pronunciation feedback.',
    selectionMode: 'single',
    summaryLabel: 'LEVEL',
    options: [
      'Beginner',
      'Pre-Intermediate',
      'Intermediate',
      'Upper-Intermediate',
      'Advanced',
    ],
  },
  {
    id: 'learningMotivation',
    stepNumber: '03',
    eyebrow: 'SELECT ALL THAT APPLY',
    title: 'Why do you want to learn this language?',
    description:
      'Select all motivations that resonate with you so VoxTrace can prioritize relevant speaking contexts.',
    selectionMode: 'multiple',
    summaryLabel: 'MOTIVATION',
    options: [
      'Career boost',
      'Work',
      'Travel',
      'Discover new cultures',
      'Keep mind sharp',
      'For school/university',
      'Chat with friends/family',
      'Personal growth',
      'Overcome language barrier',
    ],
  },
  {
    id: 'skillsToImprove',
    stepNumber: '04',
    eyebrow: 'SELECT ALL THAT APPLY',
    title: 'What aspects would you like to improve?',
    description:
      'Choose the skills you want to strengthen most across your guided reading and speaking sessions.',
    selectionMode: 'multiple',
    summaryLabel: 'FOCUS',
    options: [
      'Vocabulary',
      'Speaking',
      'Pronunciation',
      'Grammar',
      'Writing',
      'Listening',
      'Reading',
    ],
  },
  {
    id: 'interestingTopics',
    stepNumber: '05',
    eyebrow: 'SELECT ALL THAT APPLY',
    title: 'What topics are interesting to you?',
    description:
      'Your reading passages and speaking prompts will be curated around the subjects you enjoy most.',
    selectionMode: 'multiple',
    summaryLabel: 'TOPICS',
    options: [
      'Everyday life',
      'Business',
      'Traveling',
      'Small Talk',
      'Accents',
      'Slang',
      'Academia',
      'Fun vocabulary from TV series',
      'Culture & Holidays',
    ],
  },
  {
    id: 'learningStyle',
    stepNumber: '06',
    eyebrow: 'SELECT LEARNING STYLE',
    title: 'Which learning style suits you best?',
    description:
      'We balance live speaking, listening comprehension, and structured guidance around how you learn naturally.',
    selectionMode: 'single',
    summaryLabel: 'STYLE',
    options: [
      'Conversation-driven',
      'Grammar-focused',
      'Listening-oriented',
      'Writing-practice lover',
      'Balanced approach',
    ],
  },
  {
    id: 'studyFrequency',
    stepNumber: '07',
    eyebrow: 'SELECT STUDY CADENCE',
    title: 'How often would you like to study?',
    description:
      'Choose a rhythm that fits your week. VoxTrace adapts session length and memory review around your schedule.',
    selectionMode: 'single',
    summaryLabel: 'CADENCE',
    options: [
      'Daily',
      'Twice a week',
      'Four times a week',
      'Weekends only',
      'Whenever I feel like it!',
    ],
  },
];
