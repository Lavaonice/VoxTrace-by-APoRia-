import { useCallback, useEffect, useState } from 'react';
import type { CoachConversation, CoachMessage } from '../types/aiCoach';

const CONVERSATIONS_STORAGE_KEY = 'voxtrace.ai_coach.conversations.v1';

function readStoredConversations(): CoachConversation[] {
  try {
    const raw = localStorage.getItem(CONVERSATIONS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as CoachConversation[];
    if (!Array.isArray(parsed)) return [];
    return parsed.map((conv) => ({ ...conv, serverSynced: false }));
  } catch {
    return [];
  }
}

function writeStoredConversations(items: CoachConversation[]) {
  try {
    localStorage.setItem(CONVERSATIONS_STORAGE_KEY, JSON.stringify(items.slice(0, 25)));
  } catch {
    // ignore storage quota errors
  }
}

export function useConversationHistory(defaultLocale: string) {
  const [conversations, setConversations] = useState<CoachConversation[]>(() =>
    readStoredConversations()
  );
  const [activeConversationId, setActiveConversationId] = useState<string | null>(
    () => readStoredConversations()[0]?.id ?? null
  );

  useEffect(() => {
    writeStoredConversations(conversations);
  }, [conversations]);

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
