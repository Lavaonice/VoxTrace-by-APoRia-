import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  buildContextualStarters,
  buildDevSampleConversation,
  buildRealOpeningMessages,
  loadUmaCoachContext,
  sendMessageThroughUmaOrFallback,
} from '../services/umaService';
import { useConversationHistory } from './useConversationHistory';
import type { AssessmentResultHandoff } from '../pages/ReadingAssessmentPage';
import type { CoachMessage, UmaCoachContext } from '../types/aiCoach';

const DEFAULT_USER_ID = 'local-demo-user';

export function useUMAConversation(options: {
  userId?: string;
  authLoading?: boolean;
  onMemoryMutated?: () => Promise<unknown>;
  handoffResult?: AssessmentResultHandoff | null;
  fromResults?: boolean;
}) {
  const {
    userId = DEFAULT_USER_ID,
    authLoading = false,
    onMemoryMutated,
    handoffResult = null,
    fromResults = false,
  } = options;
  const [context, setContext] = useState<UmaCoachContext | null>(null);
  const [loadingContext, setLoadingContext] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const [composerText, setComposerText] = useState('');
  const [devModeOverride, setDevModeOverride] = useState<'auto' | 'returning' | 'first-time'>(
    'auto'
  );
  const [isBlankNewChat, setIsBlankNewChat] = useState(false);
  const [focusResultLanding, setFocusResultLanding] = useState(fromResults);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const history = useConversationHistory(context?.locale || 'en-US', userId);

  const refreshContext = useCallback(async () => {
    if (authLoading) return null;
    setLoadingContext(true);
    try {
      const ctx = await loadUmaCoachContext(userId, handoffResult);
      setContext(ctx);
      return ctx;
    } finally {
      setLoadingContext(false);
    }
  }, [userId, authLoading, handoffResult]);

  useEffect(() => {
    void refreshContext();
  }, [refreshContext]);

  useEffect(() => {
    if (fromResults) {
      setFocusResultLanding(true);
      setIsBlankNewChat(false);
    }
  }, [fromResults, handoffResult?.assessment?.assessment_id]);

  const isFirstTimeView = useMemo(() => {
    if (devModeOverride === 'first-time') return true;
    if (devModeOverride === 'returning') return false;
    if (focusResultLanding) return !(context?.isReturning ?? false);
    if (isBlankNewChat) return true;
    if ((history.activeConversation?.messages.length ?? 0) > 0) return false;
    return !(context?.isReturning ?? false);
  }, [
    devModeOverride,
    focusResultLanding,
    isBlankNewChat,
    context?.isReturning,
    history.activeConversation?.messages.length,
  ]);

  const realOpeningMessages = useMemo(
    () => (context ? buildRealOpeningMessages(context, focusResultLanding) : []),
    [context, focusResultLanding]
  );

  const devSampleMessages = useMemo(() => buildDevSampleConversation(), []);

  const displayedMessages: CoachMessage[] = useMemo(() => {
    if (isFirstTimeView) return [];
    if (focusResultLanding && realOpeningMessages.length > 0) {
      return realOpeningMessages;
    }
    const activeMsgs = history.activeConversation?.messages || [];
    if (activeMsgs.length > 0) {
      return activeMsgs;
    }
    if (realOpeningMessages.length > 0) {
      return realOpeningMessages;
    }
    if (import.meta.env.DEV && devModeOverride === 'returning') {
      return devSampleMessages;
    }
    return [];
  }, [
    isFirstTimeView,
    focusResultLanding,
    history.activeConversation?.messages,
    realOpeningMessages,
    devModeOverride,
    devSampleMessages,
  ]);

  const starters = useMemo(() => {
    if (!context) return [];
    return buildContextualStarters(context, isFirstTimeView);
  }, [context, isFirstTimeView]);

  const MAX_TURNS = 5;
  const activeConversationMessages = history.activeConversation?.messages || [];
  const turnsUsed = useMemo(
    () => activeConversationMessages.filter((m) => m.role === 'user').length,
    [activeConversationMessages]
  );
  const turnLimitReached = turnsUsed >= MAX_TURNS;

  const sendMessage = useCallback(
    async (rawText: string) => {
      const trimmed = rawText.trim();
      if (!trimmed || isSending || !context) return;
      if (turnLimitReached) {
        setErrorBanner(
          'You have reached the 5-turn limit for this coaching session. Start a new chat to continue.'
        );
        return;
      }

      setErrorBanner(null);
      setIsSending(true);
      setComposerText('');

      const priorHistory = activeConversationMessages
        .filter((m) => (m.role === 'user' || m.role === 'assistant') && m.text.trim())
        .map((m) => ({ role: m.role as 'user' | 'assistant', content: m.text }));

      const activeId =
        !focusResultLanding &&
        history.activeConversationId &&
        history.conversations.some((c) => c.id === history.activeConversationId)
          ? history.activeConversationId
          : `conv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

      const isBrandNewThread = !history.conversations.some((c) => c.id === activeId);
      const seedMessages = isBrandNewThread ? realOpeningMessages : undefined;
      if (isBrandNewThread) {
        history.selectConversation(activeId);
      }

      const userMessage: CoachMessage = {
        id: `user-${Date.now()}`,
        role: 'user',
        text: trimmed,
        createdAt: new Date().toISOString(),
      };

      const linkedFeedbackId =
        (!focusResultLanding ? history.activeConversation?.linkedFeedbackId : null) ??
        context.latestFeedback?.feedback_id ??
        null;

      history.appendMessageToConversation(activeId, userMessage, {
        seedTitle: focusResultLanding && context.latestResult?.title
          ? `${context.latestResult.title} — Coaching`
          : trimmed,
        linkedFeedbackId,
        seedMessages,
      });

      setFocusResultLanding(false);
      setIsBlankNewChat(false);
      if (devModeOverride === 'first-time') {
        setDevModeOverride('auto');
      }

      try {
        const outcome = await sendMessageThroughUmaOrFallback({
          userText: trimmed,
          context,
          history: priorHistory,
          linkedFeedbackId,
        });
        history.appendMessageToConversation(activeId, outcome.assistantMessage, {
          linkedFeedbackId: outcome.resolvedFeedbackId,
        });
        if (outcome.memoryMutated) {
          await onMemoryMutated?.();
          await refreshContext();
        }
      } catch (err) {
        setErrorBanner(
          err instanceof Error ? err.message : 'LLM connection is not working.'
        );
      } finally {
        setIsSending(false);
      }
    },
    [
      isSending,
      context,
      turnLimitReached,
      activeConversationMessages,
      focusResultLanding,
      history,
      realOpeningMessages,
      devModeOverride,
      onMemoryMutated,
      refreshContext,
    ]
  );

  const attachLatestReportPrefix = useCallback(() => {
    const title = context?.latestResult?.title || context?.languageLabel;
    if (!title) return;
    const prefix = `Regarding my "${title}" assessment: `;
    setComposerText((prev) => (prev.startsWith(prefix) ? prev : prefix + prev));
  }, [context]);

  const startNewConversation = useCallback(() => {
    history.createNewConversation();
    setFocusResultLanding(false);
    setIsBlankNewChat(true);
    setDevModeOverride('auto');
  }, [history]);

  const openSavedConversation = useCallback(
    (id: string) => {
      history.selectConversation(id);
      setFocusResultLanding(false);
      setIsBlankNewChat(false);
      if (devModeOverride === 'first-time') {
        setDevModeOverride('auto');
      }
    },
    [history, devModeOverride]
  );

  return {
    context,
    loadingContext,
    isSending,
    composerText,
    setComposerText,
    devModeOverride,
    setDevModeOverride,
    isFirstTimeView,
    displayedMessages,
    starters,
    errorBanner,
    clearErrorBanner: () => setErrorBanner(null),
    history,
    startNewConversation,
    openSavedConversation,
    sendMessage,
    turnsUsed,
    maxTurns: MAX_TURNS,
    turnLimitReached,
    attachLatestReportPrefix,
    refreshContext,
  };
}
