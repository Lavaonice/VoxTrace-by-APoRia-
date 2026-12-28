import { useCallback, useEffect, useState } from 'react';
import type { CoachConversation, CoachMessage } from '../types/aiCoach';

const CONVERSATIONS_STORAGE_PREFIX = 'voxtrace.ai_coach.conversations.v1';

function storageKeyForUser(userId: string): string {
  return `${CONVERSATIONS_STORAGE_PREFIX}.${userId}`;
}

function readStoredConversations(userId: string): CoachConversation[] {
  try {
    const raw = localStorage.getItem(storageKeyForUser(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as CoachConversation[];
    if (!Array.isArray(parsed)) return [];
    return parsed.map((conv) => ({ ...conv, serverSynced: false }));
  } catch {
    return [];
  }
}

function writeStoredConversations(userId: string, items: CoachConversation[]) {
  try {
    localStorage.setItem(storageKeyForUser(userId), JSON.stringify(items.slice(0, 25)));
  } catch {
    // ignore storage quota errors
  }
}

export function useConversationHistory(defaultLocale: string, userId = 'local-demo-user') {
  const [state, setState] = useState<{
    userId: string;
    items: CoachConversation[];
    activeId: string | null;
  }>(() => {
    const initial = readStoredConversations(userId);
    return { userId, items: initial, activeId: initial[0]?.id ?? null };
  });

  useEffect(() => {
    if (state.userId !== userId) {
      const loaded = readStoredConversations(userId);
      setState({ userId, items: loaded, activeId: loaded[0]?.id ?? null });
      return;
    }
    writeStoredConversations(userId, state.items);
  }, [userId, state.userId, state.items]);

  const conversations = state.userId === userId ? state.items : [];
  const activeConversationId = state.userId === userId ? state.activeId : null;

  const setConversations = useCallback(
    (updater: (prev: CoachConversation[]) => CoachConversation[]) => {
      setState((prev) => {
        const base = prev.userId === userId ? prev.items : readStoredConversations(userId);
        return {
          userId,
          items: updater(base),
          activeId: prev.userId === userId ? prev.activeId : null,
        };
      });
    },
    [userId]
  );

  const setActiveConversationId = useCallback(
    (id: string | null) => {
      setState((prev) => {
        const base = prev.userId === userId ? prev.items : readStoredConversations(userId);
        return { userId, items: base, activeId: id };
      });
    },
    [userId]
  );

  const activeConversation =
    conversations.find((c) => c.id === activeConversationId) ?? null;

  const ensureConversation = useCallback(
    (seedTitle: string, linkedFeedbackId?: string | null, initialMessages: CoachMessage[] = []) => {
      if (activeConversationId && conversations.some((c) => c.id === activeConversationId)) {
        return activeConversationId;
      }
      const now = new Date().toISOString();
      const id = `conv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const created: CoachConversation = {
        id,
        title: seedTitle.slice(0, 64) || 'Conversation with UMA',
        locale: defaultLocale,
        createdAt: now,
        updatedAt: now,
        messages: initialMessages,
        serverSynced: false,
        linkedFeedbackId: linkedFeedbackId ?? null,
      };
      setConversations((prev) => [created, ...prev]);
      setActiveConversationId(id);
      return id;
    },
    [activeConversationId, conversations, defaultLocale]
  );

  const createNewConversation = useCallback(() => {
    setActiveConversationId(null);
  }, []);

  const selectConversation = useCallback((id: string) => {
    setActiveConversationId(id);
  }, []);

  const appendMessageToConversation = useCallback(
    (
      targetId: string,
      message: CoachMessage,
      options?: { seedTitle?: string; linkedFeedbackId?: string | null; seedMessages?: CoachMessage[] }
    ) => {
      const now = new Date().toISOString();
      setConversations((prev) => {
        const exists = prev.some((c) => c.id === targetId);
        if (!exists) {
          const seeded = [...(options?.seedMessages || []), message];
          const newConv: CoachConversation = {
            id: targetId,
            title: (options?.seedTitle || message.text || 'Speaking check-in').slice(0, 64),
            locale: defaultLocale,
            createdAt: now,
            updatedAt: now,
            messages: seeded,
            serverSynced: false,
            linkedFeedbackId: options?.linkedFeedbackId ?? null,
          };
          return [newConv, ...prev];
        }
        return prev
          .map((c) =>
            c.id === targetId
              ? {
                  ...c,
                  updatedAt: now,
                  linkedFeedbackId:
                    options?.linkedFeedbackId !== undefined
                      ? options.linkedFeedbackId
                      : c.linkedFeedbackId,
                  messages: [...c.messages, message],
                }
              : c
          )
          .sort(
            (a, b) =>
              new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
          );
      });
    },
    [defaultLocale]
  );

  const toggleExercisePracticed = useCallback(
    (conversationId: string, messageId: string, exerciseId: string, practiced: boolean) => {
      setConversations((prev) =>
        prev.map((conv) => {
          if (conv.id !== conversationId) return conv;
          return {
            ...conv,
            messages: conv.messages.map((msg) => {
              if (msg.id !== messageId || !msg.blocks) return msg;
              return {
                ...msg,
                blocks: msg.blocks.map((blk) =>
                  blk.type === 'mini_exercise' && blk.item.id === exerciseId
                    ? { ...blk, item: { ...blk.item, practiced } }
                    : blk
                ),
              };
            }),
          };
        })
      );
    },
    []
  );

  return {
    conversations,
    activeConversationId,
    activeConversation,
    ensureConversation,
    createNewConversation,
    selectConversation,
    appendMessageToConversation,
    toggleExercisePracticed,
  };
}
