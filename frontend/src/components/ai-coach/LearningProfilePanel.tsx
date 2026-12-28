import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type {
  LearningProfileSectionKey,
  LearningProfileState,
  ProfileUmaObservation,
  ProfileUserItem,
} from '../../types/aiCoach';

interface SectionMeta {
  key: LearningProfileSectionKey;
  title: string;
  placeholderSummary: string;
  placeholderDetail: string;
}

const FOUR_SECTIONS: readonly SectionMeta[] = [
  {
    key: 'learning_goals',
    title: '1. Learning goals',
    placeholderSummary: 'Speak clearly at natural conversational speed',
    placeholderDetail: 'What you are working toward in your speaking practice.',
  },
  {
    key: 'pronunciation_focus',
    title: '2. Pronunciation focus',
    placeholderSummary: 'Unstressed syllables or specific sound clusters',
    placeholderDetail: 'Sounds, rhythm, or words you want to focus on.',
  },
  {
    key: 'practice_preferences',
    title: '3. Practice preferences',
    placeholderSummary: 'Concise explanations · Short 10-min exercises',
    placeholderDetail: 'Preferred feedback tone, explanation language, or pacing.',
  },
  {
    key: 'interests_topics',
    title: '4. Interests and topics',
    placeholderSummary: 'Travel, architecture, everyday café conversations',
    placeholderDetail: 'Topics that keep speaking practice relevant to you.',
  },
] as const;

export interface LearningProfilePanelProps {
  isOpen: boolean;
  onClose: () => void;
  profile: LearningProfileState | null;
  loading: boolean;
  busyId: string | null;
  statusFeedback: { kind: 'success' | 'local' | 'error'; text: string } | null;
  isFirstTimePreview: boolean;
  onSaveUserItem: (params: {
    section: LearningProfileSectionKey;
    existingItem: ProfileUserItem | null;
    summary: string;
    detail: string;
  }) => Promise<boolean>;
  onRemoveUserItem: (item: ProfileUserItem) => Promise<void>;
  onConfirmObservation: (
    observation: ProfileUmaObservation,
    editedSummary?: string
  ) => Promise<boolean>;
  onDismissObservation: (observation: ProfileUmaObservation) => Promise<void>;
}

function formatLastUpdated(iso: string | null): string {
  if (!iso) return 'Not updated yet';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Recently';
  return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

export function LearningProfilePanel({
  isOpen,
  onClose,
  profile,
  loading,
  busyId,
  statusFeedback,
  isFirstTimePreview,
  onSaveUserItem,
  onRemoveUserItem,
  onConfirmObservation,
  onDismissObservation,
}: LearningProfilePanelProps) {
  const [expanded, setExpanded] = useState<Record<LearningProfileSectionKey, boolean>>({
    learning_goals: true,
    pronunciation_focus: true,
    practice_preferences: false,
    interests_topics: false,
  });

  // Editor state for adding/editing user item or editing observation before confirmation
  const [editingTarget, setEditingTarget] = useState<
    | { kind: 'user_item'; section: LearningProfileSectionKey; item: ProfileUserItem | null }
    | { kind: 'observation'; section: LearningProfileSectionKey; observation: ProfileUmaObservation }
    | null
  >(null);
  const [draftSummary, setDraftSummary] = useState('');
  const [draftDetail, setDraftDetail] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  const toggleSection = (key: LearningProfileSectionKey) => {
    setExpanded((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const beginAddUserItem = (section: LearningProfileSectionKey) => {
    setExpanded((prev) => ({ ...prev, [section]: true }));
    setEditingTarget({ kind: 'user_item', section, item: null });
    setDraftSummary('');
    setDraftDetail('');
    setValidationError(null);
  };

  const beginEditUserItem = (item: ProfileUserItem) => {
    setEditingTarget({ kind: 'user_item', section: item.section, item });
    setDraftSummary(item.summary);
    setDraftDetail(item.detail);
    setValidationError(null);
  };

  const beginEditObservation = (observation: ProfileUmaObservation) => {
    setEditingTarget({ kind: 'observation', section: observation.section, observation });
    setDraftSummary(observation.summary);
    setDraftDetail('');
    setValidationError(null);
  };

  const handleSaveEditor = async () => {
    if (!editingTarget) return;
    if (!draftSummary.trim()) {
      setValidationError('Please enter a preference or focus area before saving.');
      return;
    }
    setValidationError(null);

    if (editingTarget.kind === 'user_item') {
      const ok = await onSaveUserItem({
        section: editingTarget.section,
        existingItem: editingTarget.item,
        summary: draftSummary,
        detail: draftDetail,
      });
      if (ok) setEditingTarget(null);
    } else {
      const ok = await onConfirmObservation(editingTarget.observation, draftSummary);
      if (ok) setEditingTarget(null);
    }
  };

  const userItems = profile?.userItems || [];
  const observations = (profile?.observations || []).filter((o) => o.status === 'pending');
  const isEmpty =
    (isFirstTimePreview || (userItems.length === 0 && observations.length === 0)) &&
    editingTarget === null;

  return (
    <AnimatePresence initial={false}>
      {isOpen && (
        <>
          <motion.div
            key="profile-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            aria-hidden="true"
            className="fixed inset-0 z-30 bg-light-on-surface/25"
          />

          <motion.aside
            id="profile-drawer"
            key="profile-aside"
            aria-label="Learning profile"
            initial={{ opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 24 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="fixed inset-y-0 right-0 z-40 w-full max-w-sm bg-light-surface-container-low border-l border-light-outline-variant flex flex-col justify-between p-gutter-lg overflow-y-auto"
          >
            <div className="flex flex-col gap-gutter-md">
              {/* Panel Header */}
              <div className="flex items-start justify-between gap-gutter-sm border-b border-light-outline-variant pb-gutter-md">
                <div className="flex flex-col gap-0.5">
                  <h2 className="font-headline text-headline-sm text-forest-green">
                    Learning profile
                  </h2>
                  <span
                    id="profile-last-updated"
                    className="font-mono text-mono-sm text-light-on-surface-variant"
                  >
                    Last updated · {formatLastUpdated(profile?.lastUpdatedIso ?? null)}
                  </span>
                  <span className="font-mono text-[11px] uppercase text-light-outline">
                    {profile?.languageLabel || 'Target language'}
                    {profile?.backendReachable && typeof profile.memoryRevision === 'number'
                      ? ` · UMA Rev ${profile.memoryRevision}`
                      : ' · Local storage mode'}
                  </span>
                </div>
                <button
                  id="profile-close-btn"
                  type="button"
                  aria-label="Close learning profile"
                  onClick={onClose}
                  className="inline-flex items-center justify-center w-8 h-8 rounded-full text-light-on-surface-variant hover:text-forest-green hover:bg-light-surface-container transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green"
                >
                  <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
                    close
                  </span>
                </button>
              </div>

              {/* Legend */}
              <div className="flex flex-wrap items-center gap-gutter-md">
                <span className="inline-flex items-center gap-gutter-xs font-mono text-mono-sm uppercase text-light-on-surface-variant">
                  <span className="w-2 h-2 rounded-full bg-forest-green" aria-hidden="true" />
                  <span>Shared by you</span>
                </span>
                <span className="inline-flex items-center gap-gutter-xs font-mono text-mono-sm uppercase text-light-on-surface-variant">
                  <span
                    className="w-2 h-2 rounded-full bg-acid-lime border border-forest-green"
                    aria-hidden="true"
                  />
                  <span>Noticed by UMA</span>
                </span>
              </div>

              {statusFeedback && (
                <div
                  role="status"
                  className={`rounded-lg border px-gutter-sm py-gutter-xs font-body text-[13px] ${
                    statusFeedback.kind === 'error'
                      ? 'border-light-error/50 bg-light-error-container/40 text-light-error'
                      : statusFeedback.kind === 'success'
                        ? 'border-forest-green/40 bg-light-surface-container-lowest text-forest-green'
                        : 'border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface-variant'
                  }`}
                >
                  {statusFeedback.text}
                </div>
              )}

              {loading && !profile ? (
                <div className="flex flex-col gap-gutter-sm py-gutter-md" aria-busy="true">
                  <div className="h-14 rounded-lg bg-light-surface-container animate-pulse" />
                  <div className="h-14 rounded-lg bg-light-surface-container animate-pulse" />
                </div>
              ) : isEmpty ? (
                <div
                  id="profile-sections-empty"
                  className="rounded-lg border border-light-outline-variant bg-light-surface-container-lowest p-gutter-md flex flex-col gap-gutter-sm"
                >
                  <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant">
                    NO PREFERENCES RECORDED YET
                  </span>
                  <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
                    As you chat with UMA or complete speech assessments, your learning goals, pronunciation focus, practice preferences, and topics will appear here for you to review or edit.
                  </p>
                  <button
                    type="button"
                    onClick={() => beginAddUserItem('learning_goals')}
                    className="self-start inline-flex items-center gap-1 font-mono text-mono-sm uppercase text-forest-green hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green rounded-sm"
                  >
                    <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                      add
                    </span>
                    <span>Add a learning goal</span>
                  </button>
                </div>
              ) : (
                /* Exactly Four Compact Expandable Sections */
                <div
                  id="profile-sections-returning"
                  className="flex flex-col divide-y divide-light-outline-variant border-y border-light-outline-variant"
                >
                  {FOUR_SECTIONS.map((sec) => {
                    const secUserItems = userItems.filter((i) => i.section === sec.key);
                    const secObservations = observations.filter((o) => o.section === sec.key);
                    const isSectionOpen = expanded[sec.key];
                    const hasPendingObs = secObservations.length > 0;
                    const primarySummary =
                      secUserItems[0]?.summary ||
                      secObservations[0]?.summary ||
                      'Nothing recorded yet';

                    const isEditingThisSection = editingTarget?.section === sec.key;

                    return (
                      <div key={sec.key} className="py-gutter-sm">
                        <button
                          type="button"
                          aria-expanded={isSectionOpen}
                          onClick={() => toggleSection(sec.key)}
                          className="w-full flex items-center justify-between gap-gutter-sm text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green rounded-sm"
                        >
                          <div className="flex flex-col gap-0.5 min-w-0">
                            <div className="flex items-center gap-gutter-xs">
                              <span
                                className={`w-2 h-2 rounded-full shrink-0 ${
                                  hasPendingObs && secUserItems.length === 0
                                    ? 'bg-acid-lime border border-forest-green'
                                    : secUserItems.length > 0
                                      ? 'bg-forest-green'
                                      : 'border border-light-outline-variant'
                                }`}
                                aria-hidden="true"
                              />
                              <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant">
                                {sec.title}
                              </span>
                            </div>
                            <p
                              className={`font-body text-body-md truncate ${
                                secUserItems.length === 0 && !hasPendingObs
                                  ? 'text-light-outline'
                                  : 'text-light-on-surface'
                              }`}
                            >
                              {primarySummary}
                            </p>
                          </div>
                          <span
                            className={`material-symbols-outlined text-body-lg text-light-on-surface-variant transition-transform shrink-0 ${
                              isSectionOpen ? 'rotate-180' : ''
                            }`}
                            aria-hidden="true"
                          >
                            expand_more
                          </span>
                        </button>

                        {isSectionOpen && (
                          <div className="pt-gutter-sm flex flex-col gap-gutter-sm">
                            {secUserItems.map((item) => (
                              <div
                                key={item.id}
                                className="flex flex-col gap-1 border-l-2 border-forest-green pl-gutter-sm"
                              >
                                <div className="flex items-center justify-between gap-1">
                                  <span className="font-mono text-[10px] uppercase text-forest-green">
                                    Shared by you ·{' '}
                                    {item.syncStatus === 'backend_synced' ? 'UMA Synced' : 'Local'}
                                  </span>
                                </div>
                                <p className="font-body text-[14px] text-light-on-surface">
                                  {item.summary}
                                </p>
                                <p className="font-body text-[13px] text-light-on-surface-variant">
                                  {item.detail}
                                </p>
                                <div className="flex items-center gap-gutter-md pt-0.5">
                                  <button
                                    type="button"
                                    disabled={busyId === item.id}
                                    onClick={() => beginEditUserItem(item)}
                                    className="font-mono text-mono-sm uppercase text-light-on-surface-variant hover:text-forest-green disabled:opacity-50"
                                  >
                                    Edit
                                  </button>
                                  {item.source !== 'onboarding' && (
                                    <button
                                      type="button"
                                      disabled={busyId === item.id}
                                      onClick={() => void onRemoveUserItem(item)}
                                      className="font-mono text-mono-sm uppercase text-light-on-surface-variant hover:text-light-error disabled:opacity-50"
                                    >
                                      Remove
                                    </button>
                                  )}
                                </div>
                              </div>
                            ))}

                            {secObservations.map((obs) => (
                              <div
                                key={obs.id}
                                className="flex flex-col gap-1 border-l-2 border-acid-lime pl-gutter-sm bg-light-surface-container-lowest/70 py-1.5 pr-1.5 rounded-r"
                              >
                                <span className="font-mono text-[10px] uppercase text-forest-green">
                                  Noticed by UMA · Pending confirmation
                                </span>
                                <p className="font-body text-[14px] text-light-on-surface font-medium">
                                  {obs.summary}
                                </p>
                                <p className="font-body text-[13px] text-light-on-surface-variant">
                                  {obs.detail}
                                </p>
                                <div className="flex items-center gap-gutter-md pt-1">
                                  <button
                                    type="button"
                                    disabled={busyId === obs.id}
                                    onClick={() => void onConfirmObservation(obs)}
                                    className="font-mono text-mono-sm uppercase text-forest-green hover:underline disabled:opacity-50"
                                  >
                                    Confirm
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busyId === obs.id}
                                    onClick={() => beginEditObservation(obs)}
                                    className="font-mono text-mono-sm uppercase text-light-on-surface-variant hover:text-forest-green disabled:opacity-50"
                                  >
                                    Edit
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busyId === obs.id}
                                    onClick={() => void onDismissObservation(obs)}
                                    className="font-mono text-mono-sm uppercase text-light-on-surface-variant hover:text-light-error disabled:opacity-50"
                                  >
                                    Dismiss
                                  </button>
                                </div>
                              </div>
                            ))}

                            {isEditingThisSection ? (
                              <div className="rounded-lg border border-forest-green bg-light-surface-container-lowest p-gutter-sm flex flex-col gap-gutter-xs">
                                <label className="font-mono text-[11px] uppercase text-forest-green">
                                  {editingTarget.kind === 'observation'
                                    ? 'Edit UMA observation before confirming'
                                    : editingTarget.item
                                      ? 'Edit preference'
                                      : `Add to ${sec.title.replace(/^\d+\.\s*/, '')}`}
                                </label>
                                <input
                                  type="text"
                                  value={draftSummary}
                                  onChange={(e) => setDraftSummary(e.target.value)}
                                  placeholder={sec.placeholderSummary}
                                  className="w-full rounded border border-light-outline-variant bg-light-surface px-2 py-1 font-body text-[14px] text-light-on-surface focus:border-forest-green focus:outline-none"
                                />
                                {editingTarget.kind === 'user_item' && (
                                  <textarea
                                    rows={2}
                                    value={draftDetail}
                                    onChange={(e) => setDraftDetail(e.target.value)}
                                    placeholder={sec.placeholderDetail}
                                    className="w-full resize-none rounded border border-light-outline-variant bg-light-surface px-2 py-1 font-body text-[13px] text-light-on-surface focus:border-forest-green focus:outline-none"
                                  />
                                )}
                                {validationError && (
                                  <span className="font-body text-[12px] text-light-error">
                                    {validationError}
                                  </span>
                                )}
                                <div className="flex items-center gap-gutter-sm pt-1">
                                  <button
                                    type="button"
                                    disabled={busyId !== null}
                                    onClick={() => void handleSaveEditor()}
                                    className="rounded-full bg-forest-green text-on-forest-green px-gutter-md py-1 font-mono text-[11px] uppercase hover:bg-light-primary disabled:opacity-50"
                                  >
                                    {editingTarget.kind === 'observation'
                                      ? 'Save & confirm'
                                      : 'Save'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingTarget(null);
                                      setValidationError(null);
                                    }}
                                    className="font-mono text-[11px] uppercase text-light-on-surface-variant hover:text-light-on-surface px-gutter-xs py-1"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => beginAddUserItem(sec.key)}
                                className="self-start font-mono text-[11px] uppercase text-light-on-surface-variant hover:text-forest-green inline-flex items-center gap-1"
                              >
                                <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                                  add
                                </span>
                                <span>Add detail</span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="border-t border-light-outline-variant pt-gutter-md mt-gutter-md">
              <p className="font-mono text-mono-sm text-light-on-surface-variant">
                Observations noticed by UMA stay as pending suggestions until you confirm them.
              </p>
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
