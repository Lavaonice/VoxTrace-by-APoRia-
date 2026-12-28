import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type { CoachConversation } from '../../types/aiCoach';

export interface ConversationHistoryDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  conversations: CoachConversation[];
  activeConversationId: string | null;
  loading?: boolean;
  onSelectConversation: (id: string) => void;
  onNewConversation: () => void;
}

type DateGroup = 'Today' | 'Yesterday' | 'Previous';

function classifyDateGroup(iso: string): DateGroup {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Previous';
  const today = new Date();
  const startToday = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  const startYesterday = startToday - 24 * 60 * 60 * 1000;
  const target = date.getTime();
  if (target >= startToday) return 'Today';
  if (target >= startYesterday) return 'Yesterday';
  return 'Previous';
}

export function ConversationHistoryDrawer({
  isOpen,
  onClose,
  conversations,
  activeConversationId,
  loading = false,
  onSelectConversation,
  onNewConversation,
}: ConversationHistoryDrawerProps) {
  const [searchQuery, setSearchQuery] = useState('');

  const grouped = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = conversations.filter((conv) => {
      if (!q) return true;
      if (conv.title.toLowerCase().includes(q)) return true;
      return conv.messages.some((m) => m.text.toLowerCase().includes(q));
    });

    const buckets: Record<DateGroup, CoachConversation[]> = {
      Today: [],
      Yesterday: [],
      Previous: [],
    };
    filtered.forEach((conv) => {
      buckets[classifyDateGroup(conv.updatedAt || conv.createdAt)].push(conv);
    });
    return buckets;
  }, [conversations, searchQuery]);

  const hasAnyMatches =
    grouped.Today.length > 0 || grouped.Yesterday.length > 0 || grouped.Previous.length > 0;

  return (
    <AnimatePresence initial={false}>
      {isOpen && (
        <>
          {/* Mobile backdrop */}
          <motion.div
            key="history-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            aria-hidden="true"
            className="fixed inset-0 z-30 bg-light-on-surface/25 lg:hidden"
          />

          <motion.aside
            id="history-drawer"
            key="history-aside"
            aria-label="Conversation history"
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="fixed inset-y-0 left-0 z-40 w-80 bg-light-surface-container-low border-r border-light-outline-variant flex flex-col justify-between p-gutter-lg lg:static lg:z-10 lg:w-72 lg:shrink-0 overflow-y-auto"
          >
            <div className="flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between">
                <h2 className="font-title text-title-lg text-forest-green">
                  Conversation history
                </h2>
                <button
                  id="history-close-btn"
                  type="button"
                  aria-label="Close history"
                  onClick={onClose}
                  className="inline-flex items-center justify-center w-8 h-8 rounded-full text-light-on-surface-variant hover:text-forest-green hover:bg-light-surface-container transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green"
                >
                  <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
                    close
                  </span>
                </button>
              </div>

              <button
                id="new-conversation-btn"
                type="button"
                onClick={() => {
                  onNewConversation();
                  if (typeof window !== 'undefined' && window.innerWidth < 1024) onClose();
                }}
                className="w-full inline-flex items-center justify-center gap-gutter-xs rounded-full border border-forest-green bg-transparent px-gutter-md py-gutter-xs font-label text-label-lg text-forest-green hover:bg-forest-green hover:text-on-forest-green transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green"
              >
                <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                  add
                </span>
                <span>New conversation</span>
              </button>

              <div className="flex items-center gap-gutter-xs rounded-lg border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-1.5 focus-within:border-forest-green">
                <span
                  className="material-symbols-outlined text-body-md text-light-on-surface-variant"
                  aria-hidden="true"
                >
                  search
                </span>
                <label htmlFor="history-search" className="sr-only">
                  Search conversations
                </label>
                <input
                  id="history-search"
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search conversations..."
                  className="w-full border-0 bg-transparent p-0 font-body text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:ring-0 focus:outline-none"
                />
              </div>

              {loading ? (
                <div className="py-gutter-md flex flex-col gap-gutter-sm" aria-busy="true">
                  <div className="h-4 w-24 rounded bg-light-surface-container animate-pulse" />
                  <div className="h-9 w-full rounded-lg bg-light-surface-container animate-pulse" />
                  <div className="h-9 w-full rounded-lg bg-light-surface-container animate-pulse" />
                </div>
              ) : conversations.length === 0 ? (
                <p className="font-body text-body-md text-light-on-surface-variant py-gutter-md">
                  No saved local conversations yet. Start chatting with UMA to keep local notes here.
                </p>
              ) : !hasAnyMatches ? (
                <p id="history-empty-msg" className="font-body text-body-md text-light-on-surface-variant py-gutter-md">
                  No matching conversations found.
                </p>
              ) : (
                <div id="history-groups" className="flex flex-col gap-gutter-md pt-gutter-xs">
                  {(['Today', 'Yesterday', 'Previous'] as const).map((groupLabel) => {
                    const items = grouped[groupLabel];
                    if (items.length === 0) return null;
                    return (
                      <div key={groupLabel} className="history-group flex flex-col gap-gutter-xs">
                        <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant">
                          {groupLabel}
                        </span>
                        {items.map((item) => {
                          const isActive = item.id === activeConversationId;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              aria-current={isActive ? 'true' : undefined}
                              onClick={() => {
                                onSelectConversation(item.id);
                                if (typeof window !== 'undefined' && window.innerWidth < 1024) {
                                  onClose();
                                }
                              }}
                              className={`history-item w-full text-left rounded-lg border px-gutter-sm py-gutter-xs transition-colors flex items-center justify-between gap-gutter-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green ${
                                isActive
                                  ? 'border-forest-green/40 bg-light-surface-container-lowest'
                                  : 'border-transparent hover:border-light-outline-variant hover:bg-light-surface'
                              }`}
                            >
                              <span
                                className={`font-body text-body-md truncate ${
                                  isActive
                                    ? 'text-forest-green font-medium'
                                    : 'text-light-on-surface'
                                }`}
                              >
                                {item.title}
                              </span>
                              {isActive && (
                                <span
                                  className="w-1.5 h-1.5 rounded-full bg-acid-lime border border-forest-green shrink-0"
                                  aria-hidden="true"
                                />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="border-t border-light-outline-variant pt-gutter-md flex flex-col gap-1">
              <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant">
                Stored locally in browser
              </span>
              <span className="font-body text-[12px] text-light-outline leading-snug">
                Chat history is local to this device. Only memory updates appear in your Learning Profile.
              </span>
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
