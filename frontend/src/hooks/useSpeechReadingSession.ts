import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

export type ControlState = 'idle' | 'recording' | 'review';

interface BrowserSpeechRecognitionAlternative {
  transcript: string;
}

interface BrowserSpeechRecognitionResult {
  isFinal: boolean;
  length: number;
  [index: number]: BrowserSpeechRecognitionAlternative;
}

interface BrowserSpeechRecognitionResultList {
  length: number;
  [index: number]: BrowserSpeechRecognitionResult;
}

interface BrowserSpeechRecognitionEvent {
  resultIndex: number;
  results: BrowserSpeechRecognitionResultList;
}

interface BrowserSpeechRecognitionErrorEvent {
  error?: string;
}

interface BrowserSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onresult: ((event: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: ((event: BrowserSpeechRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionConstructor = new () => BrowserSpeechRecognition;

declare global {
  interface Window {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  }
}

function normalizeToken(str: string): string {
  return str.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
}

function foldDiacritics(str: string): string {
  return str.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function editDistance(a: string, b: string): number {
  if (a === b) return 0;
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const prev = new Array<number>(n + 1);
  const curr = new Array<number>(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;
  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= n; j++) prev[j] = curr[j];
  }
  return prev[n];
}

function isTokenMatch(spoken: string, target: string, allowFuzzy: boolean): boolean {
  if (!spoken || !target) return false;
  if (spoken === target) return true;
  const spokenFolded = foldDiacritics(spoken);
  const targetFolded = foldDiacritics(target);
  if (spokenFolded === targetFolded) return true;
  if (!allowFuzzy) return false;
  const maxLen = Math.max(spokenFolded.length, targetFolded.length);
  if (maxLen < 4) return false;
  const maxDist = maxLen >= 7 ? 2 : 1;
  return editDistance(spokenFolded, targetFolded) <= maxDist;
}

export function formatDuration(sec: number): string {
  const m = String(Math.floor(sec / 60)).padStart(2, '0');
  const s = String(sec % 60).padStart(2, '0');
  return `${m}:${s}`;
}

export function useSpeechReadingSession(passageText: string, bcp47: string) {
  const rawTokens = useMemo(() => passageText.split(/\s+/).filter(Boolean), [passageText]);
  const normalizedWords = useMemo(() => rawTokens.map(normalizeToken), [rawTokens]);

  const [controlState, setControlState] = useState<ControlState>('idle');
  const [recognizedIndex, setRecognizedIndex] = useState(0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [recordedAudioUrl, setRecordedAudioUrl] = useState<string | null>(null);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);
  const [submissionStatus, setSubmissionStatus] = useState<string | null>(null);

  const isRecordingRef = useRef(false);
  const committedIndexRef = useRef(0);
  const recognizedIndexRef = useRef(0);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordedAudioUrlRef = useRef<string | null>(null);
  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const shouldRecognitionRunRef = useRef(false);
  const isRecognitionRunningRef = useRef(false);
  const recognitionRestartTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rapidRestartCountRef = useRef(0);
  const lastRecognitionStartAtRef = useRef(0);
  const lastFinalResultIndexRef = useRef(0);
  const timerIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const alignTranscriptFromCursor = useCallback(
    (transcript: string, startCursor: number): number => {
      let cursor = startCursor;
      const spokenTokens = transcript.split(/\s+/).map(normalizeToken).filter(Boolean);

      for (let i = 0; i < spokenTokens.length; i++) {
        if (cursor >= normalizedWords.length) break;
        const spoken = spokenTokens[i];

        if (isTokenMatch(spoken, normalizedWords[cursor], false)) {
          cursor += 1;
          continue;
        }
        if (isTokenMatch(spoken, normalizedWords[cursor], true)) {
          cursor += 1;
          continue;
        }

        let matchedIdx = -1;
        const exactWindowEnd = Math.min(normalizedWords.length, cursor + 5);
        for (let j = cursor + 1; j < exactWindowEnd; j++) {
          if (isTokenMatch(spoken, normalizedWords[j], false)) {
            matchedIdx = j;
            break;
          }
        }

        if (matchedIdx === -1) {
          const fuzzyWindowEnd = Math.min(normalizedWords.length, cursor + 3);
          for (let j = cursor + 1; j < fuzzyWindowEnd; j++) {
            if (isTokenMatch(spoken, normalizedWords[j], true)) {
              matchedIdx = j;
              break;
            }
          }
        }

        if (matchedIdx !== -1) {
          cursor = matchedIdx + 1;
        }
      }

      return cursor;
    },
    [normalizedWords]
  );

  const stopMediaAndRecognition = useCallback(() => {
    shouldRecognitionRunRef.current = false;
    if (recognitionRestartTimerRef.current) {
      clearTimeout(recognitionRestartTimerRef.current);
      recognitionRestartTimerRef.current = null;
    }
    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
    if (recognitionRef.current) {
      const recToStop = recognitionRef.current;
      recognitionRef.current = null;
      isRecognitionRunningRef.current = false;
      try {
        recToStop.stop();
      } catch {
        // Ignore stop errors during cleanup
      }
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // Ignore stop errors during cleanup
      }
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
  }, []);

  const startSpeechRecognitionInstance = useCallback(() => {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      shouldRecognitionRunRef.current = false;
      setMicError('Live word highlighting is unavailable in this browser. Your audio is still being recorded.');
      return;
    }

    if (!isRecordingRef.current || !shouldRecognitionRunRef.current || isRecognitionRunningRef.current) {
      return;
    }

    try {
      const rec = new SpeechRec();
      rec.lang = bcp47;
      rec.continuous = true;
      rec.interimResults = true;
      rec.maxAlternatives = 1;

      lastFinalResultIndexRef.current = 0;

      rec.onstart = () => {
        isRecognitionRunningRef.current = true;
        lastRecognitionStartAtRef.current = Date.now();
      };

      rec.onresult = (event: BrowserSpeechRecognitionEvent) => {
        if (!isRecordingRef.current) return;

        let interimTranscript = '';
        for (let i = Math.max(lastFinalResultIndexRef.current, event.resultIndex); i < event.results.length; i++) {
          const result = event.results[i];
          const transcript = result?.[0]?.transcript ?? '';
          if (!transcript.trim()) continue;

          if (result.isFinal) {
            committedIndexRef.current = alignTranscriptFromCursor(transcript, committedIndexRef.current);
            lastFinalResultIndexRef.current = i + 1;
          } else {
            interimTranscript += ' ' + transcript;
          }
        }

        const interimCursor = interimTranscript.trim()
          ? alignTranscriptFromCursor(interimTranscript, committedIndexRef.current)
          : committedIndexRef.current;

        const nextCursor = Math.max(recognizedIndexRef.current, committedIndexRef.current, interimCursor);
        if (nextCursor !== recognizedIndexRef.current) {
          recognizedIndexRef.current = nextCursor;
          setRecognizedIndex(nextCursor);
        }
      };

      rec.onerror = (event: BrowserSpeechRecognitionErrorEvent) => {
        const code = event?.error ?? 'unknown';
        if (code === 'aborted' || code === 'no-speech') return;

        if (code === 'not-allowed' || code === 'service-not-allowed') {
          shouldRecognitionRunRef.current = false;
          setMicError('Live speech recognition was denied or blocked. Your audio is still being recorded.');
          return;
        }
        if (code === 'audio-capture') {
          shouldRecognitionRunRef.current = false;
          setMicError('Speech recognition could not access the microphone. Your audio is still being recorded.');
          return;
        }
        if (code === 'language-not-supported') {
          shouldRecognitionRunRef.current = false;
          setMicError(
            'Live speech recognition is not supported for this language in your browser. Your audio is still being recorded.'
          );
          return;
        }
        if (code === 'network') {
          setMicError('Live speech recognition was interrupted by a network error. Attempting to continue while recording.');
          return;
        }

        setMicError('Live speech recognition encountered an interruption. Your audio is still being recorded.');
      };

      rec.onend = () => {
        isRecognitionRunningRef.current = false;
        if (recognitionRef.current === rec) {
          recognitionRef.current = null;
        }
        if (!isRecordingRef.current || !shouldRecognitionRunRef.current) return;

        const runDuration = Date.now() - lastRecognitionStartAtRef.current;
        rapidRestartCountRef.current = runDuration < 600 ? rapidRestartCountRef.current + 1 : 0;

        if (rapidRestartCountRef.current >= 4) {
          shouldRecognitionRunRef.current = false;
          setMicError(
            'Live speech recognition stopped unexpectedly and could not resume. Your audio is still being recorded.'
          );
          return;
        }

        const delay = rapidRestartCountRef.current > 0 ? 450 : 180;
        recognitionRestartTimerRef.current = setTimeout(() => {
          recognitionRestartTimerRef.current = null;
          startSpeechRecognitionInstance();
        }, delay);
      };

      recognitionRef.current = rec;
      rec.start();
    } catch {
      isRecognitionRunningRef.current = false;
      shouldRecognitionRunRef.current = false;
      setMicError('Live speech recognition could not be started in this browser. Your audio is still being recorded.');
    }
  }, [alignTranscriptFromCursor, bcp47]);

  const startRecording = useCallback(async () => {
    setMicError(null);
    setSubmissionStatus(null);

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setMicError(
        'Microphone recording is not supported in this browser environment. Please use a modern browser with microphone access.'
      );
      return;
    }

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      const denied = name === 'NotAllowedError' || name === 'PermissionDeniedError';
      setMicError(
        denied
          ? 'Microphone access was denied. Allow microphone permission in your browser settings and try again.'
          : 'Unable to access a microphone. Check your audio input device and try again.'
      );
      return;
    }

    mediaStreamRef.current = stream;

    if (recordedAudioUrlRef.current) {
      URL.revokeObjectURL(recordedAudioUrlRef.current);
      recordedAudioUrlRef.current = null;
      setRecordedAudioUrl(null);
      setRecordedBlob(null);
    }
    if (audioPlayerRef.current) {
      audioPlayerRef.current.pause();
      audioPlayerRef.current = null;
    }
    setIsPlaying(false);

    audioChunksRef.current = [];
    committedIndexRef.current = 0;
    recognizedIndexRef.current = 0;
    rapidRestartCountRef.current = 0;
    isRecordingRef.current = true;

    setElapsedSeconds(0);
    setRecognizedIndex(0);
    setControlState('recording');

    if (typeof MediaRecorder !== 'undefined') {
      try {
        const recorder = new MediaRecorder(stream);
        mediaRecorderRef.current = recorder;
        recorder.ondataavailable = (e) => {
          if (e.data && e.data.size > 0) audioChunksRef.current.push(e.data);
        };
        recorder.onstop = () => {
          if (audioChunksRef.current.length > 0) {
            const blob = new Blob(audioChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
            const url = URL.createObjectURL(blob);
            recordedAudioUrlRef.current = url;
            setRecordedBlob(blob);
            setRecordedAudioUrl(url);
          }
        };
        recorder.start();
      } catch {
        setMicError('Audio recording could not be initialized in this browser.');
      }
    } else {
      setMicError('Audio recording is not supported in this browser.');
    }

    shouldRecognitionRunRef.current = true;
    startSpeechRecognitionInstance();

    timerIntervalRef.current = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
  }, [startSpeechRecognitionInstance]);

  const stopRecording = useCallback(() => {
    if (!isRecordingRef.current) return;
    isRecordingRef.current = false;
    stopMediaAndRecognition();
    setControlState('review');
  }, [stopMediaAndRecognition]);

  const retryRecording = useCallback(() => {
    setMicError(null);
    setSubmissionStatus(null);
    if (recordedAudioUrlRef.current) {
      URL.revokeObjectURL(recordedAudioUrlRef.current);
      recordedAudioUrlRef.current = null;
      setRecordedAudioUrl(null);
      setRecordedBlob(null);
    }
    if (audioPlayerRef.current) {
      audioPlayerRef.current.pause();
      audioPlayerRef.current = null;
    }
    setIsPlaying(false);
    committedIndexRef.current = 0;
    recognizedIndexRef.current = 0;
    setRecognizedIndex(0);
    setElapsedSeconds(0);
    setControlState('idle');
  }, []);

  const togglePlayback = useCallback(() => {
    if (!recordedAudioUrlRef.current) return;
    if (!audioPlayerRef.current) {
      const player = new Audio(recordedAudioUrlRef.current);
      player.onended = () => setIsPlaying(false);
      audioPlayerRef.current = player;
    }
    if (audioPlayerRef.current.paused) {
      void audioPlayerRef.current.play();
      setIsPlaying(true);
    } else {
      audioPlayerRef.current.pause();
      setIsPlaying(false);
    }
  }, []);

  const submitRecording = useCallback(() => {
    setSubmissionStatus(
      'Recording captured locally. Backend speech assessment API is not yet connected.'
    );
  }, []);

  useEffect(() => {
    return () => {
      isRecordingRef.current = false;
      stopMediaAndRecognition();
      if (audioPlayerRef.current) {
        audioPlayerRef.current.pause();
        audioPlayerRef.current = null;
      }
      if (recordedAudioUrlRef.current) {
        URL.revokeObjectURL(recordedAudioUrlRef.current);
        recordedAudioUrlRef.current = null;
      }
    };
  }, [stopMediaAndRecognition]);

  return {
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
    clearMicError: () => setMicError(null),
    startRecording,
    stopRecording,
    retryRecording,
    togglePlayback,
    submitRecording,
  };
}
