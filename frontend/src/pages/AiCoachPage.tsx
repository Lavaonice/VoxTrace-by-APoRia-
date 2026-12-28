import { useEffect, useRef, useState } from 'react';
import { MotionConfig, motion } from 'motion/react';
import { useLocation } from 'react-router-dom';
import { AiCoachHeader } from '../components/ai-coach/AiCoachHeader';
import { CoachComposer } from '../components/ai-coach/CoachComposer';
import { CoachMessageItem } from '../components/ai-coach/CoachMessageItem';
import { ConversationHistoryDrawer } from '../components/ai-coach/ConversationHistoryDrawer';
import { LearningProfilePanel } from '../components/ai-coach/LearningProfilePanel';
import { SlideOutDrawer } from '../components/layout/SlideOutDrawer';
import { useAuth } from '../context/AuthContext';
import { useLearningProfile } from '../hooks/useLearningProfile';
import { useUMAConversation } from '../hooks/useUMAConversation';
import type { AssessmentResultHandoff } from './ReadingAssessmentPage';

export function AiCoachPage() {
  const location = useLocation();
  const { effectiveUserId, displayName, loading: authLoading } = useAuth();
  const routeState = location.state as
    | { assessmentResult?: AssessmentResultHandoff; fromResults?: boolean }
    | null;

  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const menuBtnRef = useRef<HTMLButtonElement | null>(null);
  const threadEndRef = useRef<HTMLDivElement | null>(null);

  const [activeLocale, setActiveLocale] = useState(
    routeState?.assessmentResult?.locale || 'en-US'
  );

  const learningProfile = useLearningProfile(effectiveUserId, activeLocale);

  const uma = useUMAConversation({
    userId: effectiveUserId,
    authLoading,
    onMemoryMutated: learningProfile.refreshProfile,
    handoffResult: routeState?.assessmentResult ?? null,
    fromResults: Boolean(routeState?.fromResults || routeState?.assessmentResult),
  });

  useEffect(() => {
    if (uma.context?.locale && uma.context.locale !== activeLocale) {
      setActiveLocale(uma.context.locale);
    }
  }, [uma.context?.locale, activeLocale]);

  useEffect(() => {
    if (uma.displayedMessages.length > 0 || uma.isSending) {
      threadEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [uma.displayedMessages.length, uma.isSending]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isMenuOpen) {
          setIsMenuOpen(false);
        } else if (isProfileOpen) {
          setIsProfileOpen(false);
        } else if (isHistoryOpen) {
          setIsHistoryOpen(false);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isMenuOpen, isProfileOpen, isHistoryOpen]);

  const pendingObservationsCount = (learningProfile.profile?.observations || []).filter(
    (o) => o.status === 'pending'
  ).length;

  const latestReportTitle = uma.context?.latestResult?.title
    ? uma.context.latestResult.title
    : uma.context?.latestResult
      ? `${uma.context.languageLabel} Assessment`
      : null;

  const handleToggleExercise = (
    messageId: string,
    exerciseId: string,
    practiced: boolean
  ) => {
    if (!uma.history.activeConversationId) return;
    uma.history.toggleExercisePracticed(
      uma.history.activeConversationId,
      messageId,
      exerciseId,
      practiced
    );
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen flex flex-col bg-light-surface text-light-on-surface font-body antialiased selection:bg-acid-lime selection:text-on-acid-lime">
        <SlideOutDrawer
          isOpen={isMenuOpen}
          onClose={(restoreFocus = true) => {
            setIsMenuOpen(false);
            if (restoreFocus) {
              requestAnimationFrame(() => menuBtnRef.current?.focus());
            }
          }}
          contextLabel="Active Companion"
          contextValue="UMA · AI Coach"
          contextDescription="Discuss your recent speech assessments, practice difficult sounds, and refine your personal learning profile."
        />

        <AiCoachHeader
          ref={menuBtnRef}
          isHistoryOpen={isHistoryOpen}
          onToggleHistory={() => setIsHistoryOpen((prev) => !prev)}
          isProfileOpen={isProfileOpen}
          onToggleProfile={() => setIsProfileOpen((prev) => !prev)}
          isMenuOpen={isMenuOpen}
          onOpenMenu={() => setIsMenuOpen(true)}
          backendReachable={Boolean(uma.context?.backendReachable)}
          pendingObservationsCount={pendingObservationsCount}
          devModeOverride={uma.devModeOverride}
          onDevModeChange={uma.setDevModeOverride}
          isFirstTimeView={uma.isFirstTimeView}
        />

        <div className="relative flex-1 flex w-full max-w-[1360px] mx-auto">
          <ConversationHistoryDrawer
            isOpen={isHistoryOpen}
            onClose={() => setIsHistoryOpen(false)}
            conversations={uma.history.conversations}
            activeConversationId={uma.history.activeConversationId}
            loading={uma.loadingContext}
            onSelectConversation={uma.openSavedConversation}
            onNewConversation={uma.startNewConversation}
          />

          <main className="flex-1 min-w-0 flex flex-col justify-between px-page-margin-mobile md:px-page-margin pt-gutter-xl pb-gutter-lg">
            <div className="w-full max-w-[740px] mx-auto flex-1 flex flex-col gap-gutter-xl">
              {uma.errorBanner && (
                <div
                  role="alert"
                  className="rounded-lg border border-light-error/50 bg-light-error-container/40 px-gutter-md py-gutter-sm flex items-center justify-between gap-gutter-sm"
                >
                  <p className="font-body text-body-md text-light-error">{uma.errorBanner}</p>
                  <button
                    type="button"
                    onClick={uma.clearErrorBanner}
                    className="font-mono text-mono-sm uppercase text-light-error hover:underline"
                  >
                    Dismiss
                  </button>
                </div>
              )}

              {uma.isFirstTimeView ? (
                /* STATE 2: FIRST-TIME LEARNER WELCOME */
                <motion.div
                  id="first-time-coach-view"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
                  className="flex-1 flex flex-col items-center justify-center text-center gap-gutter-xl py-section-sm"
                >
                  <div className="flex flex-col items-center gap-gutter-sm max-w-prose">
                    <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant inline-flex items-center gap-gutter-xs">
                      <span
                        className="w-1.5 h-1.5 rounded-full bg-acid-lime border border-forest-green"
                        aria-hidden="true"
                      />
                      <span>UMA · YOUR LEARNING COMPANION</span>
                    </span>
                    <h1 className="font-display text-display-lg-mobile md:text-display-lg text-forest-green text-balance">
                      Hello. Let&apos;s find your rhythm.
                    </h1>
                    <p className="font-body text-body-lg text-light-on-surface-variant text-pretty">
                      I&apos;m UMA. We can explore pronunciation patterns, practice real-world conversations, or build a speaking routine that fits how you like to learn.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-center gap-gutter-xs max-w-xl">
                    {uma.starters.map((starter) => (
                      <button
                        key={starter.id}
                        type="button"
                        disabled={uma.isSending}
                        onClick={() => void uma.sendMessage(starter.prompt)}
                        className="coach-starter-btn rounded-full border border-light-outline-variant bg-light-surface-container-low px-gutter-md py-gutter-xs font-body text-body-md text-light-on-surface hover:border-forest-green hover:bg-light-surface-container transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green"
                      >
                        {starter.label}
                      </button>
                    ))}
                  </div>
                </motion.div>
              ) : (
                /* STATE 1 & 3: RETURNING LEARNER + ACTIVE CONVERSATION */
                <div id="returning-coach-view" className="flex flex-col gap-gutter-xl">
                  <motion.section
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
                    aria-label="Personalized greeting"
                    className="flex flex-col items-center text-center gap-gutter-sm pt-gutter-md pb-gutter-md border-b border-light-outline-variant/60"
                  >
                    <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant inline-flex items-center gap-gutter-xs">
                      <span
                        className="w-1.5 h-1.5 rounded-full bg-acid-lime border border-forest-green"
                        aria-hidden="true"
                      />
                      <span>PERSONAL SPEAKING COACH · {uma.context?.languageLabel || 'VOXTRACE'}</span>
                    </span>
                    <h1 className="font-display text-display-lg-mobile md:text-display-lg text-forest-green text-balance">
                      Welcome back, {displayName}.
                    </h1>
                    <p className="font-body text-body-lg text-light-on-surface-variant max-w-prose text-pretty">
                      {uma.context?.latestResult
                        ? `I reviewed your latest "${uma.context.latestResult.title || uma.context.languageLabel}" reading passage. Let's look at your pronunciation patterns and practice at your own pace.`
                        : 'Share your speaking goals, ask about challenging sounds, or open your Learning Profile to review what UMA remembers.'}
                    </p>
                  </motion.section>

                  <div id="coach-thread" aria-live="polite" className="flex flex-col gap-gutter-xl">
                    {uma.displayedMessages.map((msg) => (
                      <CoachMessageItem
                        key={msg.id}
                        message={msg}
                        onStartRoleplay={(prompt) => void uma.sendMessage(prompt)}
                        onToggleExercisePracticed={handleToggleExercise}
                      />
                    ))}
                  </div>
                </div>
              )}

              {uma.isSending && (
                <div
                  id="coach-typing"
                  className="flex items-center gap-gutter-sm border-l-2 border-forest-green/35 pl-gutter-md py-gutter-xs"
                >
                  <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant">
                    UMA
                  </span>
                  <span className="inline-flex items-center gap-1" aria-label="UMA is thinking">
                    <span className="uma-typing-dot w-1.5 h-1.5 rounded-full bg-forest-green" />
                    <span className="uma-typing-dot w-1.5 h-1.5 rounded-full bg-forest-green" />
                    <span className="uma-typing-dot w-1.5 h-1.5 rounded-full bg-forest-green" />
                  </span>
                </div>
              )}

              <div ref={threadEndRef} />
            </div>

            <CoachComposer
              value={uma.composerText}
              onChange={uma.setComposerText}
              onSend={(text) => void uma.sendMessage(text)}
              starters={uma.isFirstTimeView || uma.turnLimitReached ? [] : uma.starters}
              isSending={uma.isSending}
              latestReportTitle={latestReportTitle}
              onAttachLatestReport={uma.attachLatestReportPrefix}
              turnsUsed={uma.turnsUsed}
              maxTurns={uma.maxTurns}
              turnLimitReached={uma.turnLimitReached}
              onNewChat={uma.startNewConversation}
            />
          </main>

          <LearningProfilePanel
            isOpen={isProfileOpen}
            onClose={() => setIsProfileOpen(false)}
            profile={learningProfile.profile}
            loading={learningProfile.loading}
            busyId={learningProfile.busyId}
            statusFeedback={learningProfile.statusFeedback}
            isFirstTimePreview={uma.isFirstTimeView}
            onSaveUserItem={learningProfile.saveUserItem}
            onRemoveUserItem={learningProfile.removeUserItem}
            onConfirmObservation={learningProfile.confirmObservation}
            onDismissObservation={learningProfile.dismissObservation}
          />
        </div>
      </div>
    </MotionConfig>
  );
}
