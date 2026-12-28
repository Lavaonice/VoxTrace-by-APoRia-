import type { AssessmentResultHandoff } from '../pages/ReadingAssessmentPage';
import type { FeedbackResponse, MemorySnapshot } from '../services/api';

export type CoachMessageSource = 'uma_memory_agent' | 'uma_feedback_context' | 'frontend_demo';

export interface PronunciationExplanationCardData {
  id: string;
  word: string;
  phonetic?: string;
  explanation: string;
  articulationAdvice?: string;
}

export interface WordFeedbackCardData {
  id: string;
  word: string;
  phonetic?: string;
  issueLabel: string;
  explanation: string;
  suggestedCorrection?: string;
}

export interface MiniExerciseCardData {
  id: string;
  label: string;
  phrase: string;
  instructions: string;
  alternatePhrases?: string[];
  practiced?: boolean;
}

export interface RealWorldScenarioCardData {
  id: string;
  category: string;
  promptLine: string;
  starterPrompt: string;
}

export interface AssessmentReferenceCardData {
  id: string;
  dateLabel: string;
  title: string;
  pronunciationScore: number | null;
  accuracyScore?: number | null;
  completenessScore?: number | null;
  locale: string;
  fullResult?: AssessmentResultHandoff | null;
}

export type CoachRichBlock =
  | { type: 'pronunciation_explanation'; items: PronunciationExplanationCardData[] }
  | { type: 'word_feedback'; items: WordFeedbackCardData[] }
  | { type: 'mini_exercise'; item: MiniExerciseCardData }
  | { type: 'real_world_scenario'; item: RealWorldScenarioCardData }
  | { type: 'assessment_reference'; item: AssessmentReferenceCardData };

export interface CoachMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  paragraphs?: string[];
  bullets?: string[];
  blocks?: CoachRichBlock[];
  createdAt: string;
  source?: CoachMessageSource;
  sourceBadge?: string;
  memoryActionSummary?: string;
  feedbackId?: string;
}

export interface CoachConversation {
  id: string;
  title: string;
  locale: string;
  createdAt: string;
  updatedAt: string;
  messages: CoachMessage[];
  /** Always false: local conversations are stored in browser storage only */
  serverSynced: false;
  /** Latest linked assessment feedback_id when replying to a real session feedback */
  linkedFeedbackId?: string | null;
}

export type LearningProfileSectionKey =
  | 'learning_goals'
  | 'pronunciation_focus'
  | 'practice_preferences'
  | 'interests_topics';

export interface ProfileUserItem {
  id: string;
  section: LearningProfileSectionKey;
  summary: string;
  detail: string;
  canonicalKey?: string;
  source: 'backend_fact' | 'local_profile' | 'onboarding';
  syncStatus: 'backend_synced' | 'local_only';
  backendFactId?: string;
  updatedAt: string;
}

export interface ProfileUmaObservation {
  id: string;
  section: LearningProfileSectionKey;
  summary: string;
  detail: string;
  confidence?: string;
  disputed?: boolean;
  status: 'pending' | 'confirmed' | 'dismissed';
  source: 'backend_hypothesis' | 'demo_observation';
  backendHypothesisId?: string;
  limitation?: string | null;
  updatedAt: string;
}

export interface LearningProfileState {
  locale: string;
  languageLabel: string;
  lastUpdatedIso: string | null;
  memoryRevision: number | null;
  backendReachable: boolean;
  userItems: ProfileUserItem[];
  observations: ProfileUmaObservation[];
}

export interface UmaCoachContext {
  userId: string;
  locale: string;
  languageLabel: string;
  proficiency: string;
  explanationLanguage: string | null;
  isReturning: boolean;
  latestResult: AssessmentResultHandoff | null;
  allResults: AssessmentResultHandoff[];
  latestFeedback: FeedbackResponse | null;
  memorySnapshot: MemorySnapshot | null;
  backendReachable: boolean;
  strongWords: string[];
  weakWords: Array<{ word: string; accuracy: number | null; errorTypes: string[]; phonemes: string[] }>;
  nextSuggestion: string | null;
  goals: string[];
  topics: string[];
}

export interface CoachStarter {
  id: string;
  label: string;
  prompt: string;
  category: 'assessment' | 'sounds' | 'conversation' | 'exercise' | 'memory';
}
