import { ChangeEvent, Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { PageHeader } from '../components/layout/PageHeader';
import { SlideOutDrawer } from '../components/layout/SlideOutDrawer';
import { formatDuration, useSpeechReadingSession } from '../hooks/useSpeechReadingSession';
import {
  AgentJob,
  FeedbackResponse,
  GeneratedPassageResponse,
  LocaleInfo,
  MemorySnapshot,
  ModelConfig,
  NormalizedAssessment,
  PassageInfo,
  SessionResponse,
  voxtraceApi,
} from '../services/api';
import { convertBlobToWav16kMono } from '../utils/audioToWav';

const LANG_NAME_TO_LOCALE: Record<string, string> = {
  english: 'en-US',
  'english-us': 'en-US',
  'english-uk': 'en-GB',
  'english-india': 'en-IN',
  korean: 'ko-KR',
  chinese: 'zh-CN',
  japanese: 'ja-JP',
  french: 'fr-FR',
  german: 'de-DE',
  spanish: 'es-ES',
  russian: 'ru-RU',
  persian: 'fa-IR',
  arabic: 'ar-SA',
  pashto: 'ps-AF',
  hindi: 'hi-IN',
};

const DEFAULT_PASSAGE: PassageInfo = {
  passage_id: 'en-demo-1',
  version: 1,
  level: 'intermediate',
  text: 'Artificial intelligence is transforming education.',
  meaning_en: 'Artificial intelligence is transforming education.',
  anchor_group: 'en-core-1',
  source: 'curated',
};

function scoreBadgeClass(score: number | null): string {
  if (score === null) return 'border-light-outline-variant text-light-on-surface-variant bg-light-surface-container-low';
  if (score >= 85) return 'border-forest-green/40 text-forest-green bg-acid-lime/30';
  if (score >= 65) return 'border-amber-500/50 text-amber-900 bg-amber-100';
  return 'border-light-error/50 text-light-on-error-container bg-light-error-container/50';
}

export function AssessmentPage() {
  const [searchParams] = useSearchParams();
  const requestedLang = (searchParams.get('lang') || 'english').toLowerCase();
  const initialLocale = LANG_NAME_TO_LOCALE[requestedLang] || 'en-US';

  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const openMenuBtnRef = useRef<HTMLButtonElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // User & locale state
  const [userId, setUserId] = useState('local-demo-user');
  const [locales, setLocales] = useState<LocaleInfo[]>([]);
  const [activeLocale, setActiveLocale] = useState(initialLocale);
  const [activePassage, setActivePassage] = useState<PassageInfo>(DEFAULT_PASSAGE);

  // Session, assessment & agents state
  const [session, setSession] = useState<SessionResponse | null>(null);
  const [assessment, setAssessment] = useState<NormalizedAssessment | null>(null);
  const [amaJob, setAmaJob] = useState<AgentJob | null>(null);
  const [feedback, setFeedback] = useState<FeedbackResponse | null>(null);
  const [feedbackMode, setFeedbackMode] = useState<'memory_backed' | 'no_memory'>('memory_backed');
  const [replyText, setReplyText] = useState('');
  const [umaJob, setUmaJob] = useState<AgentJob | null>(null);
  const [memory, setMemory] = useState<MemorySnapshot | null>(null);
  const [models, setModels] = useState<ModelConfig | null>(null);
  const [generatedPassage, setGeneratedPassage] = useState<GeneratedPassageResponse | null>(null);
  const [pgDifficulty, setPgDifficulty] = useState<'beginner' | 'intermediate' | 'advanced'>('beginner');
  const [pgWords, setPgWords] = useState(16);

  const [busy, setBusy] = useState<string | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);

  const {
    rawTokens,
    controlState,
    recognizedIndex,
    elapsedSeconds,
    recordedAudioUrl,
    recordedBlob,
    isPlaying,
    micError,
    submissionStatus,
    setSubmissionStatus,
    clearMicError,
    startRecording,
    stopRecording,
    retryRecording,
    togglePlayback,
  } = useSpeechReadingSession(activePassage.text, activeLocale);

  const refreshMemoryAndModels = useCallback(
    async (uid: string, loc: string) => {
      try {
        const [mem, mod] = await Promise.all([
          voxtraceApi.getMemory(uid, loc),
          voxtraceApi.getModels(uid),
        ]);
        setMemory(mem);
        setModels(mod);
      } catch (err) {
        setApiError(err instanceof Error ? err.message : 'Failed to load memory/models.');
      }
    },
    []
  );

  // Load locales from backend once
  useEffect(() => {
    void (async () => {
      try {
        const { locales: loaded } = await voxtraceApi.getLocales(userId);
        setLocales(loaded);
        const match = loaded.find((l) => l.locale === activeLocale) || loaded[0];
        if (match && match.passages.length > 0) {
          setActiveLocale(match.locale);
          setActivePassage(match.passages[0]);
        }
      } catch (err) {
        setApiError(
          err instanceof Error
            ? `Backend unreachable: ${err.message}. Start FastAPI on port 8000.`
            : 'Backend unreachable.'
        );
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Reload memory & model config when user or locale changes
  useEffect(() => {
    setSession(null);
    setAssessment(null);
    setFeedback(null);
    setAmaJob(null);
    setUmaJob(null);
    void refreshMemoryAndModels(userId, activeLocale);
  }, [userId, activeLocale, refreshMemoryAndModels]);

  const currentLocaleInfo = locales.find((l) => l.locale === activeLocale);

  const ensureActiveSession = async (): Promise<SessionResponse> => {
    if (session && session.locale === activeLocale && session.passage.passage_id === activePassage.passage_id) {
      return session;
    }
    const created = await voxtraceApi.createSession(
      userId,
      activePassage.source === 'pg_generated'
        ? { locale: activeLocale, generated_passage_id: activePassage.passage_id }
        : { locale: activeLocale, exercise_id: activePassage.passage_id }
    );
    setSession(created);
    return created;
  };

  const handleSubmitWavBlob = async (wavBlob: Blob) => {
    setApiError(null);
    setBusy('assess');
    setSubmissionStatus('Assessing speech with Azure Pronunciation Assessment...');
    try {
      const sess = await ensureActiveSession();
      const attemptKey = `att-${Date.now()}`;
      const res = await voxtraceApi.uploadAttempt(
        userId,
        sess.session_id,
        sess.passage.version,
        wavBlob,
        attemptKey
      );
      setAssessment(res.assessment);
      setSubmissionStatus(
        res.assessment.status === 'succeeded'
          ? `Assessment complete — Pronunciation score: ${res.assessment.metrics.pronunciation ?? 'N/A'}`
          : `Assessment status: ${res.assessment.status}`
      );
      await refreshMemoryAndModels(userId, activeLocale);
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Speech assessment failed.');
      setSubmissionStatus(null);
    } finally {
      setBusy(null);
    }
  };

  const handleSubmitRecording = async () => {
    if (!recordedBlob) {
      setApiError('No recorded audio available yet. Record aloud or upload a WAV file.');
      return;
    }
    setBusy('convert');
    setSubmissionStatus('Converting recording to 16 kHz mono WAV...');
    try {
      const wavBlob = await convertBlobToWav16kMono(recordedBlob);
      await handleSubmitWavBlob(wavBlob);
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Failed to convert recording to WAV.');
      setSubmissionStatus(null);
      setBusy(null);
    }
  };

  const handleWavUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await handleSubmitWavBlob(file);
  };

  const handleCompleteAndFeedback = async () => {
    if (!session) {
      setApiError('Submit at least one assessment attempt first.');
      return;
    }
    setApiError(null);
    setBusy('feedback');
    try {
      const comp = await voxtraceApi.completeSession(userId, session.session_id, true);
      setAmaJob(comp.ama_job);
      const fb = await voxtraceApi.createFeedback(userId, session.session_id, feedbackMode);
      setFeedback(fb);
      await refreshMemoryAndModels(userId, activeLocale);
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Failed to run AMA/FL.');
    } finally {
      setBusy(null);
    }
  };

  const handleRegenerateFeedback = async (mode: 'memory_backed' | 'no_memory') => {
    setFeedbackMode(mode);
    if (!session) return;
    setApiError(null);
    setBusy('feedback');
    try {
      const fb = await voxtraceApi.createFeedback(userId, session.session_id, mode);
      setFeedback(fb);
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Failed to generate feedback.');
    } finally {
      setBusy(null);
    }
  };

  const handleReplySubmit = async () => {
    if (!feedback || !replyText.trim()) return;
    setApiError(null);
    setBusy('uma');
    try {
      const res = await voxtraceApi.replyToFeedback(
        userId,
        feedback.feedback_id,
        replyText.trim(),
        `reply-${Date.now()}`,
        true
      );
      setUmaJob(res.job);
      setReplyText('');
      await refreshMemoryAndModels(userId, activeLocale);
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'UMA reply processing failed.');
    } finally {
      setBusy(null);
    }
  };

  const handleGeneratePassage = async () => {
    setApiError(null);
    setBusy('pg');
    try {
      const gp = await voxtraceApi.generatePassage(userId, {
        locale: activeLocale,
        difficulty: pgDifficulty,
        target_length_words: pgWords,
      });
      setGeneratedPassage(gp);
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Passage generation failed.');
    } finally {
      setBusy(null);
    }
  };

  const handleUseGeneratedPassage = () => {
    if (!generatedPassage) return;
    setActivePassage({
      passage_id: generatedPassage.passage_id,
      version: 1,
      level: generatedPassage.difficulty,
      text: generatedPassage.text,
      meaning_en: generatedPassage.meaning_en,
      anchor_group: 'pg-adaptive',
      source: 'pg_generated',
    });
    setSession(null);
    setAssessment(null);
    setFeedback(null);
    retryRecording();
  };

  const handleDeleteMemoryItem = async (itemId: string) => {
    setApiError(null);
    setBusy(`del-${itemId}`);
    try {
      await voxtraceApi.deleteMemoryItem(userId, activeLocale, itemId);
      await refreshMemoryAndModels(userId, activeLocale);
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Delete failed.');
    } finally {
      setBusy(null);
    }
  };

  const handleModelChange = async (role: 'ama' | 'uma' | 'fl' | 'pg', provider: string, model: string) => {
    setApiError(null);
    setBusy(`model-${role}`);
    try {
      const updated = await voxtraceApi.updateModels(userId, {
        [`${role}_provider`]: provider,
        [`${role}_model`]: model,
      });
      setModels(updated);
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Model switch failed.');
    } finally {
      setBusy(null);
    }
  };

  const handleCloseMenu = (restoreFocus = true) => {
    setIsMenuOpen(false);
    if (restoreFocus) {
      requestAnimationFrame(() => openMenuBtnRef.current?.focus({ preventScroll: true }));
    }
  };

  const totalWords = rawTokens.length || 1;
  const clampedCount = Math.min(recognizedIndex, totalWords);
  const progressRatio = clampedCount / totalWords;
  const currentWordIdx = controlState === 'recording' && recognizedIndex > 0 ? recognizedIndex - 1 : -1;

  return (
    <div className="bg-light-surface text-light-on-surface font-body antialiased selection:bg-acid-lime selection:text-on-acid-lime min-h-screen flex flex-col justify-between">
      <SlideOutDrawer
        isOpen={isMenuOpen}
        onClose={handleCloseMenu}
        contextLabel="Active Session"
        contextValue={`${currentLocaleInfo?.name || activeLocale} · Rev ${memory?.revision ?? 0}`}
        contextDescription="Switch languages, assess speech with Azure, inspect AMA/UMA memory updates, and test cross-provider model portability."
        primaryCtaLabel="Sign in"
        primaryCtaTo="/sign-in"
        secondaryCtaLabel="Create account"
        secondaryCtaTo="/register"
      />

      <PageHeader
        ref={openMenuBtnRef}
        onOpenMenu={() => setIsMenuOpen(true)}
        isMenuOpen={isMenuOpen}
        sessionIndicator={`${activeLocale.toUpperCase()} · REV ${memory?.revision ?? 0}${currentLocaleInfo?.experimental ? ' · EXPERIMENTAL' : ''}`}
        withBorder
      />

      <main className="flex-1 w-full max-w-[980px] mx-auto px-page-margin-mobile md:px-page-margin py-section-sm flex flex-col gap-gutter-2xl">
        {/* Top bar: Heading + Locale + User Switcher */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-gutter-lg">
          <div className="flex flex-col gap-gutter-xs">
            <h1 className="font-display text-display-lg-mobile md:text-display-lg text-forest-green text-balance">
              Read aloud.
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant max-w-prose">
              Assess speech with Azure, consolidate evidence with AMA, reply naturally to UMA, and generate adaptive passages with PG.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-gutter-sm">
            <label className="flex flex-col gap-1">
              <span className="font-mono text-[10px] uppercase text-light-on-surface-variant">Locale</span>
              <select
                value={activeLocale}
                onChange={(e) => {
                  const next = e.target.value;
                  setActiveLocale(next);
                  const info = locales.find((l) => l.locale === next);
                  if (info?.passages[0]) setActivePassage(info.passages[0]);
                  setGeneratedPassage(null);
                  retryRecording();
                }}
                className="rounded-sm border-light-outline-variant bg-light-surface-container-low text-body-md py-1.5 px-3"
              >
                {locales.map((l) => (
                  <option key={l.locale} value={l.locale}>
                    {l.name} ({l.locale}){l.experimental ? ' *' : ''}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-mono text-[10px] uppercase text-light-on-surface-variant">Learner ID</span>
              <select
                value={userId}
                onChange={(e) => setUserId(e.target.value)}
                className="rounded-sm border-light-outline-variant bg-light-surface-container-low text-body-md py-1.5 px-3"
              >
                <option value="local-demo-user">local-demo-user</option>
                <option value="alice">alice (isolation test)</option>
                <option value="bob">bob (isolation test)</option>
              </select>
            </label>
          </div>
        </div>

        {/* Error Banner */}
        {(apiError || micError) && (
          <div
            role="alert"
            className="flex items-center justify-between gap-gutter-md border border-light-error bg-light-error-container/40 text-light-on-error-container px-gutter-lg py-gutter-md rounded-sm"
          >
            <span className="font-body text-body-md">{apiError || micError}</span>
            <button
              type="button"
              onClick={() => {
                setApiError(null);
                clearMicError();
              }}
              className="font-mono text-mono-sm uppercase underline underline-offset-4 shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Active Passage */}
        <section
          aria-label="Reading passage"
          className="border-t border-b border-light-outline-variant py-gutter-xl flex flex-col gap-gutter-md"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant">
              {activePassage.source === 'pg_generated' ? 'PG ADAPTIVE PASSAGE' : 'CURATED PASSAGE'} · {activePassage.level.toUpperCase()}
            </span>
            {currentLocaleInfo && (
              <span className="font-mono text-[11px] uppercase text-light-on-surface-variant">
                {currentLocaleInfo.named_phonemes ? 'Named phonemes' : 'Word-level labels only'}
                {currentLocaleInfo.experimental ? ' · Experimental locale' : ''}
              </span>
            )}
          </div>

          <p id="reading-passage" className="font-headline text-headline-md text-light-on-surface text-pretty">
            {rawTokens.map((token, idx) => {
              let wordState: 'active' | 'spoken' | 'neutral' = 'neutral';
              if (idx === currentWordIdx) wordState = 'active';
              else if (idx < recognizedIndex) wordState = 'spoken';
              return (
                <Fragment key={`${idx}-${token}`}>
                  <span className="passage-word" data-word-index={idx} data-word-state={wordState}>
                    {token}
                  </span>
                  {idx < rawTokens.length - 1 ? ' ' : ''}
                </Fragment>
              );
            })}
          </p>

          {activePassage.meaning_en && activePassage.meaning_en !== activePassage.text && (
            <p className="text-body-md italic text-light-on-surface-variant">{activePassage.meaning_en}</p>
          )}
        </section>

        {/* Recording & Upload Controls */}
        <section aria-label="Recording controls" className="flex flex-col gap-gutter-lg">
          <div hidden={controlState !== 'idle'} className="flex flex-wrap items-center justify-between gap-gutter-md">
            <div className="flex flex-wrap items-center gap-gutter-sm">
              <button
                type="button"
                onClick={() => void startRecording()}
                disabled={busy !== null}
                className="inline-flex items-center gap-2 rounded-full bg-acid-lime text-on-acid-lime px-gutter-xl py-gutter-md font-label text-label-lg hover:bg-forest-green hover:text-on-forest-green transition-colors disabled:opacity-50"
              >
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">mic</span>
                Start Recording
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={busy !== null}
                className="inline-flex items-center gap-2 rounded-full border border-light-outline-variant px-gutter-lg py-gutter-md font-label text-label-lg hover:bg-light-surface-container transition-colors disabled:opacity-50"
              >
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">upload_file</span>
                Upload WAV
              </button>
              <input ref={fileInputRef} type="file" accept=".wav,audio/wav" hidden onChange={(e) => void handleWavUpload(e)} />
            </div>

            <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant">
              {busy === 'assess' ? 'Assessing...' : 'Ready to record'}
            </span>
          </div>

          <div hidden={controlState !== 'recording'} className="flex flex-wrap items-center justify-between gap-gutter-md">
            <div className="flex items-center gap-gutter-md">
              <button
                type="button"
                onClick={stopRecording}
                className="inline-flex items-center gap-2 rounded-full bg-forest-green text-on-forest-green px-gutter-xl py-gutter-md font-label text-label-lg"
              >
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">stop</span>
                Stop Recording
              </button>
              <span className="inline-flex items-center gap-2 font-mono text-mono-md uppercase text-forest-green">
                <span className="rec-dot-pulse inline-block w-2.5 h-2.5 rounded-full bg-acid-lime border border-forest-green" />
                Recording
              </span>
            </div>
            <span className="font-mono text-mono-md tabular-nums">{formatDuration(elapsedSeconds)}</span>
          </div>

          <div hidden={controlState !== 'review'} className="flex flex-wrap items-center justify-between gap-gutter-md">
            <div className="flex flex-wrap items-center gap-gutter-sm">
              <button
                type="button"
                onClick={() => void handleSubmitRecording()}
                disabled={busy !== null}
                className="inline-flex items-center gap-2 rounded-full bg-acid-lime text-on-acid-lime px-gutter-xl py-gutter-md font-label text-label-lg hover:bg-forest-green hover:text-on-forest-green transition-colors disabled:opacity-50"
              >
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">check</span>
                {busy === 'assess' || busy === 'convert' ? 'Submitting...' : 'Submit to Azure'}
              </button>

              {recordedAudioUrl && (
                <button
                  type="button"
                  onClick={togglePlayback}
                  className="inline-flex items-center gap-2 rounded-full border border-light-outline-variant px-gutter-lg py-gutter-md font-label text-label-lg hover:bg-light-surface-container"
                >
                  <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                    {isPlaying ? 'pause' : 'play_arrow'}
                  </span>
                  {isPlaying ? 'Pause' : 'Listen'}
                </button>
              )}

              <button
                type="button"
                onClick={retryRecording}
                disabled={busy !== null}
                className="inline-flex items-center gap-2 rounded-full border border-light-outline-variant px-gutter-lg py-gutter-md font-label text-label-lg text-light-on-surface-variant hover:text-light-on-surface"
              >
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">refresh</span>
                Record Again
              </button>
            </div>
            <span className="font-mono text-mono-sm uppercase tabular-nums text-light-on-surface-variant">
              Recorded · {formatDuration(elapsedSeconds)}
            </span>
          </div>

          {submissionStatus && (
            <p role="status" className="font-body text-body-md text-forest-green bg-light-surface-container-low border border-light-outline-variant px-gutter-lg py-gutter-md rounded-sm">
              {submissionStatus}
            </p>
          )}

          <div className="flex flex-col gap-1">
            <div className="w-full h-px bg-light-outline-variant overflow-hidden">
              <div
                className="h-full bg-forest-green transition-transform duration-300 ease-out origin-left"
                style={{ transform: `scaleX(${progressRatio.toFixed(4)})` }}
              />
            </div>
            <div className="flex items-center justify-between font-mono text-mono-sm uppercase text-light-on-surface-variant tabular-nums">
              <span>{clampedCount} / {totalWords} WORDS RECOGNIZED</span>
              <span>{session ? `SESSION ${session.session_id.slice(-6).toUpperCase()}` : 'NO ACTIVE SESSION'}</span>
            </div>
          </div>
        </section>

        {/* Azure Assessment Results */}
        {assessment && (
          <section className="border border-light-outline-variant bg-light-surface-container-low p-gutter-lg rounded-sm flex flex-col gap-gutter-md">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-headline text-title-lg text-forest-green">Azure Speech Results</h2>
              <span className="font-mono text-[11px] uppercase text-light-on-surface-variant">
                {assessment.status} · SNR {assessment.quality.snr_db?.toFixed(1) ?? 'N/A'} dB · Conf {assessment.quality.asr_confidence?.toFixed(2) ?? 'N/A'}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-gutter-sm">
              {[
                ['Accuracy', assessment.metrics.accuracy],
                ['Fluency', assessment.metrics.fluency],
                ['Completeness', assessment.metrics.completeness],
                ['PronScore', assessment.metrics.pronunciation],
              ].map(([label, val]) => (
                <div key={String(label)} className={`border rounded-sm p-3 ${scoreBadgeClass(val as number | null)}`}>
                  <div className="font-mono text-[10px] uppercase opacity-80">{label}</div>
                  <div className="font-display text-2xl tabular-nums">{val === null ? '—' : Number(val).toFixed(1)}</div>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap gap-2">
              {assessment.words.map((w) => (
                <span key={w.index} className={`inline-flex items-center gap-1.5 border rounded-full px-3 py-1 text-sm ${scoreBadgeClass(w.accuracy)}`}>
                  <span>{w.surface}</span>
                  <span className="font-mono text-[11px]">{w.accuracy === null ? '—' : Math.round(w.accuracy)}</span>
                  {w.error_type && w.error_type !== 'None' && (
                    <span className="font-mono text-[10px] uppercase underline">{w.error_type}</span>
                  )}
                </span>
              ))}
            </div>

            {assessment.warnings.length > 0 && (
              <ul className="text-sm text-light-on-surface-variant list-disc pl-5 space-y-0.5">
                {assessment.warnings.map((w, i) => <li key={i}>{w}</li>)}
              </ul>
            )}

            <div className="flex flex-wrap items-center gap-gutter-sm pt-1">
              <button
                type="button"
                onClick={() => void handleCompleteAndFeedback()}
                disabled={busy !== null}
                className="inline-flex items-center gap-2 rounded-full bg-forest-green text-on-forest-green px-gutter-lg py-2 font-label text-label-lg hover:opacity-90 disabled:opacity-50"
              >
                {busy === 'feedback' ? 'Running AMA + FL...' : 'Complete Session → AMA + Feedback'}
              </button>
              <label className="inline-flex items-center gap-2 text-sm text-light-on-surface-variant cursor-pointer">
                <input
                  type="checkbox"
                  checked={feedbackMode === 'no_memory'}
                  onChange={(e) => void handleRegenerateFeedback(e.target.checked ? 'no_memory' : 'memory_backed')}
                />
                no_memory comparison mode
              </label>
            </div>
          </section>
        )}

        {/* FL Feedback + UMA Reply */}
        {feedback && (
          <section className="border border-forest-green/40 bg-white/70 p-gutter-lg rounded-sm flex flex-col gap-gutter-md">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-headline text-title-lg text-forest-green">Personalized Feedback (FL · Read-Only)</h2>
              <span className="font-mono text-[11px] uppercase text-light-on-surface-variant">
                {feedback.provider} / {feedback.model_id} · rev {feedback.based_on_revision} · {feedback.mode}
                {feedback.used_fallback ? ' · FALLBACK' : ''}
              </span>
            </div>

            <p className="font-body text-body-lg text-light-on-surface">{feedback.feedback_text}</p>
            {feedback.next_suggestion && (
              <p className="text-sm text-forest-green"><strong>Next step:</strong> {feedback.next_suggestion}</p>
            )}
            {amaJob && (
              <div className="text-xs font-mono text-light-on-surface-variant border-t border-light-outline-variant/60 pt-2">
                AMA ({amaJob.model_id}): status={amaJob.status} · rev {amaJob.expected_revision} → {amaJob.committed_revision ?? amaJob.expected_revision}
                {amaJob.result?.trace?.used_fallback ? ' · fallback' : ''}
              </div>
            )}

            {/* Reply box -> UMA (OpenAI GPT-5.4 Mini) */}
            <div className="border-t border-light-outline-variant pt-gutter-md flex flex-col gap-2">
              <label className="font-mono text-[11px] uppercase text-light-on-surface-variant">
                Reply to Feedback (processed by UMA · {models?.uma_provider}/{models?.uma_model})
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder='e.g. "Explain in Hindi from now on, and focus on fluency for 7 days."'
                  className="flex-1 rounded-sm border-light-outline-variant bg-light-surface text-body-md px-3 py-2"
                />
                <button
                  type="button"
                  onClick={() => void handleReplySubmit()}
                  disabled={busy !== null || !replyText.trim()}
                  className="rounded-full bg-acid-lime text-on-acid-lime px-gutter-lg py-2 font-label text-label-lg hover:bg-forest-green hover:text-on-forest-green disabled:opacity-50"
                >
                  {busy === 'uma' ? 'Updating Memory...' : 'Send to UMA'}
                </button>
              </div>
              {umaJob && (
                <div className="text-xs font-mono bg-light-surface-container-low border border-light-outline-variant p-2 rounded-sm">
                  UMA status={umaJob.status} · rev {umaJob.expected_revision} → {umaJob.committed_revision ?? umaJob.expected_revision}
                  {umaJob.result?.clarification_question ? ` · Ask: ${umaJob.result.clarification_question}` : ''}
                  {umaJob.result?.accepted_changes ? ` · Changes: ${umaJob.result.accepted_changes.length}` : ''}
                </div>
              )}
            </div>
          </section>
        )}

        {/* PG — Adaptive Passage Generator */}
        <section className="border border-light-outline-variant bg-light-surface-container-low p-gutter-lg rounded-sm flex flex-col gap-gutter-md">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-headline text-title-lg text-forest-green">Adaptive Passage Generator (PG · Read-Only)</h2>
              <p className="text-sm text-light-on-surface-variant">
                Uses committed AMA weaknesses + UMA goals ({models?.pg_provider}/{models?.pg_model}). Does not write memory.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={pgDifficulty}
                onChange={(e) => setPgDifficulty(e.target.value as 'beginner' | 'intermediate' | 'advanced')}
                className="rounded-sm border-light-outline-variant bg-light-surface text-sm py-1 px-2"
              >
                <option value="beginner">beginner</option>
                <option value="intermediate">intermediate</option>
                <option value="advanced">advanced</option>
              </select>
              <input
                type="number"
                min={6}
                max={60}
                value={pgWords}
                onChange={(e) => setPgWords(Number(e.target.value) || 16)}
                className="w-20 rounded-sm border-light-outline-variant bg-light-surface text-sm py-1 px-2"
                title="Target words"
              />
              <button
                type="button"
                onClick={() => void handleGeneratePassage()}
                disabled={busy !== null}
                className="rounded-full bg-forest-green text-on-forest-green px-4 py-1.5 font-label text-sm hover:opacity-90 disabled:opacity-50"
              >
                {busy === 'pg' ? 'Generating...' : 'Generate Passage'}
              </button>
            </div>
          </div>

          {generatedPassage && (
            <div className="border border-forest-green/30 bg-white/80 p-4 rounded-sm flex flex-col gap-2">
              <p className="font-headline text-lg">{generatedPassage.text}</p>
              {generatedPassage.meaning_en && (
                <p className="text-sm italic text-light-on-surface-variant">{generatedPassage.meaning_en}</p>
              )}
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-light-on-surface-variant">
                <span>
                  {generatedPassage.provider}/{generatedPassage.model_id} · rev {generatedPassage.based_on_revision}
                  {generatedPassage.used_fallback ? ' · FALLBACK' : ''}
                </span>
                <button
                  type="button"
                  onClick={handleUseGeneratedPassage}
                  className="rounded-full bg-acid-lime text-on-acid-lime px-4 py-1 font-label text-xs hover:bg-forest-green hover:text-on-forest-green"
                >
                  Practice This Passage
                </button>
              </div>
              {generatedPassage.rationale && (
                <p className="text-xs text-forest-green">{generatedPassage.rationale}</p>
              )}
            </div>
          )}
        </section>

        {/* Shared Memory Panel */}
        <section className="border border-light-outline-variant bg-light-surface-container-low p-gutter-lg rounded-sm flex flex-col gap-gutter-md">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-headline text-title-lg text-forest-green">
              Shared Learner Memory ({activeLocale} · Revision {memory?.revision ?? 0})
            </h2>
            <button
              type="button"
              onClick={() => void refreshMemoryAndModels(userId, activeLocale)}
              className="font-mono text-xs uppercase underline underline-offset-4"
            >
              Refresh
            </button>
          </div>

          <div className="grid md:grid-cols-2 gap-gutter-md">
            <div className="flex flex-col gap-2">
              <h3 className="font-mono text-xs uppercase text-light-on-surface-variant">
                User Facts & Goals (UMA)
              </h3>
              {!memory || memory.facts.length === 0 ? (
                <p className="text-sm text-light-on-surface-variant">No user facts saved yet.</p>
              ) : (
                memory.facts.map((f) => (
                  <div key={f.fact_id} className="border border-light-outline-variant bg-white/70 p-3 rounded-sm flex justify-between gap-2">
                    <div className="text-sm">
                      <div className="font-medium">
                        {f.canonical_key}: <span className="font-mono">{JSON.stringify(f.value)}</span>
                      </div>
                      <div className="font-mono text-[10px] uppercase text-light-on-surface-variant">
                        {f.fact_type} · {f.effective_status} · rev {f.revision}
                        {f.expires_at ? ` · exp ${f.expires_at.slice(0, 10)}` : ''}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDeleteMemoryItem(f.fact_id)}
                      disabled={busy !== null}
                      className="text-xs font-mono uppercase text-light-error underline shrink-0"
                    >
                      Delete
                    </button>
                  </div>
                ))
              )}
            </div>

            <div className="flex flex-col gap-2">
              <h3 className="font-mono text-xs uppercase text-light-on-surface-variant">
                Assessment Hypotheses (AMA)
              </h3>
              {!memory || memory.hypotheses.length === 0 ? (
                <p className="text-sm text-light-on-surface-variant">No recurring hypotheses yet.</p>
              ) : (
                memory.hypotheses.map((h) => (
                  <div key={h.hypothesis_id} className="border border-light-outline-variant bg-white/70 p-3 rounded-sm flex justify-between gap-2">
                    <div className="text-sm">
                      <div>{h.summary}</div>
                      <div className="font-mono text-[10px] uppercase text-light-on-surface-variant">
                        {h.confidence} · {h.status}
                        {h.disputed ? ' · DISPUTED' : ''} · {h.support_evidence_ids.length} support / {h.refute_evidence_ids.length} refute
                      </div>
                      {h.limitation && <div className="text-xs text-amber-800 mt-1">{h.limitation}</div>}
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDeleteMemoryItem(h.hypothesis_id)}
                      disabled={busy !== null}
                      className="text-xs font-mono uppercase text-light-error underline shrink-0"
                    >
                      Delete
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </section>

        {/* Provider & Model Switcher */}
        {models && (
          <section className="border border-light-outline-variant bg-light-surface-container-low p-gutter-lg rounded-sm flex flex-col gap-gutter-md">
            <h2 className="font-headline text-title-lg text-forest-green">Role Providers & Models (Portability)</h2>
            <div className="grid sm:grid-cols-2 gap-gutter-sm">
              {(['ama', 'uma', 'fl', 'pg'] as const).map((role) => {
                const curProvider = models[`${role}_provider`];
                const curModel = models[`${role}_model`];
                const availableModels = models.provider_allowlist[curProvider] || [];
                return (
                  <div key={role} className="border border-light-outline-variant bg-white/70 p-3 rounded-sm flex flex-col gap-1.5">
                    <span className="font-mono text-xs uppercase text-forest-green">{role.toUpperCase()}</span>
                    <div className="flex gap-2">
                      <select
                        value={curProvider}
                        onChange={(e) => {
                          const nextProv = e.target.value;
                          const firstModel = models.provider_allowlist[nextProv]?.[0];
                          if (firstModel) void handleModelChange(role, nextProv, firstModel);
                        }}
                        className="rounded-sm border-light-outline-variant text-xs py-1 px-2"
                      >
                        {Object.keys(models.provider_allowlist).map((p) => (
                          <option key={p} value={p}>{p}</option>
                        ))}
                      </select>
                      <select
                        value={curModel}
                        onChange={(e) => void handleModelChange(role, curProvider, e.target.value)}
                        className="flex-1 rounded-sm border-light-outline-variant text-xs py-1 px-2 truncate"
                      >
                        {availableModels.map((m) => (
                          <option key={m} value={m}>{m}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </main>

      <footer className="w-full max-w-[1360px] mx-auto px-page-margin-mobile md:px-page-margin py-gutter-lg flex items-center justify-between border-t border-light-outline-variant/60">
        <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant">
          VOXTRACE · LOCALHOST V0.4
        </span>
        <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant">© 2026 VOXTRACE</span>
      </footer>
    </div>
  );
}
