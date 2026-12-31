const API_BASE = '/api/v1';

let activeAccessToken: string | null = null;
let activeSupabaseUserId: string | null = null;

export function setAuthContext(accessToken: string | null, supabaseUserId: string | null): void {
  activeAccessToken = accessToken;
  activeSupabaseUserId = supabaseUserId;
}

export function getActiveAuthUserId(fallback = 'local-demo-user'): string {
  return activeSupabaseUserId ?? fallback;
}

export interface PassageInfo {
  passage_id: string;
  locale?: string;
  version: number;
  level: string;
  text: string;
  meaning_en: string | null;
  anchor_group: string;
  source?: string;
}

export interface LocaleInfo {
  locale: string;
  name: string;
  experimental: boolean;
  named_phonemes: boolean;
  named_syllables: boolean;
  grapheme_labels: boolean;
  notes: string;
  passages: PassageInfo[];
}

export interface NormalizedWord {
  index: number;
  surface: string;
  normalized: string;
  accuracy: number | null;
  error_type: string | null;
  memory_eligible?: boolean;
  evidence_kind?: string;
  offset_ms: number | null;
  duration_ms: number | null;
  phonemes: Array<{ index: number; label: string | null; label_source: string; accuracy: number | null }>;
}

export interface NormalizedAssessment {
  assessment_id: string;
  session_id: string;
  locale: string;
  status: string;
  error?: string | null;
  source?: { config?: { recognition_mode?: string; miscue?: boolean; miscue_source?: string } };
  metric_sources?: Record<string, string>;
  alignment_summary?: { unit: string; reference_count: number; recognized_count: number; matched_count: number } | null;
  audio_duration_ms?: number | null;
  segment_count?: number;
  recognized_text: string | null;
  duration_ms: number | null;
  metrics: {
    accuracy: number | null;
    fluency: number | null;
    completeness: number | null;
    pronunciation: number | null;
    prosody: number | null;
  };
  quality: { snr_db: number | null; asr_confidence: number | null; status: string };
  coverage: {
    named_phoneme: boolean;
    syllables_key_present: boolean;
    named_syllable: boolean;
    grapheme_labels: boolean;
  };
  words: NormalizedWord[];
  transcript_alignment_candidates: Array<{
    op: string;
    unit?: string;
    source?: string;
    reference_tokens: string[];
    recognized_tokens: string[];
  }>;
  warnings: string[];
}

export interface SessionResponse {
  session_id: string;
  owner_id: string;
  locale: string;
  status: string;
  memory_revision: number;
  passage: PassageInfo;
}

export interface FeedbackResponse {
  feedback_id: string;
  session_id: string;
  mode: 'memory_backed' | 'no_memory';
  based_on_revision: number;
  referenced_memory_ids: string[];
  feedback_text: string;
  limitations: string[];
  next_suggestion: string | null;
  model_id: string;
  provider: string;
  latency_ms?: number;
  used_fallback: boolean;
  status: string;
  invalidated?: boolean;
  llm_error?: string | null;
}

export interface AgentJob {
  job_id: string;
  role: string;
  model_id: string;
  status: string;
  expected_revision: number;
  committed_revision: number | null;
  error_message: string | null;
  result: Record<string, any> | null;
}

export interface MemoryFact {
  fact_id: string;
  fact_type: string;
  canonical_key: string;
  value: unknown;
  scope: string;
  source_kind: string;
  source_message_id: string | null;
  status: string;
  effective_status: string;
  expires_at: string | null;
  revision: number;
}

export interface MemoryHypothesis {
  hypothesis_id: string;
  feature_key: string;
  summary: string;
  status: string;
  confidence: string;
  disputed: boolean;
  dispute_reason: string | null;
  support_evidence_ids: string[];
  refute_evidence_ids: string[];
  limitation: string | null;
  revision: number;
}

export interface MemorySnapshot {
  owner_id: string;
  locale: string;
  revision: number;
  facts: MemoryFact[];
  hypotheses: MemoryHypothesis[];
  recent_assessments: Array<{
    assessment_id: string;
    session_id: string;
    accuracy_score: number | null;
    fluency_score: number | null;
    completeness_score: number | null;
    pronunciation_score: number | null;
    score_method?: 'azure_speech' | 'voxtrace_derived';
    created_at: string;
  }>;
  compact_report: {
    revision: number;
    explanation_language: string | null;
    active_goals: Array<{ fact_id: string; key: string; value: unknown; expires_at: string | null }>;
    referenced_memory_ids: string[];
  };
}

export interface ModelConfig {
  owner_id: string;
  ama_provider: string;
  ama_model: string;
  uma_provider: string;
  uma_model: string;
  fl_provider: string;
  fl_model: string;
  pg_provider: string;
  pg_model: string;
  provider_allowlist: Record<string, string[]>;
}

export interface GeneratedPassageResponse {
  passage_id: string;
  style?: 'passage' | 'tongue_twister';
  locale: string;
  difficulty: string;
  text: string;
  meaning_en: string | null;
  target_features: string[];
  rationale: string | null;
  based_on_revision: number;
  referenced_memory_ids: string[];
  provider: string;
  model_id: string;
  latency_ms: number;
  used_fallback: boolean;
  status: string;
  llm_error?: string | null;
}

async function apiFetch<T>(
  path: string,
  userId: string,
  init: RequestInit = {}
): Promise<T> {
  const headers = new Headers(init.headers);
  const useBearer =
    Boolean(activeAccessToken) &&
    (userId === 'local-demo-user' || userId === activeSupabaseUserId);
  if (useBearer && activeAccessToken) {
    headers.set('Authorization', `Bearer ${activeAccessToken}`);
  } else {
    headers.set('X-User-Id', userId);
  }
  if (!(init.body instanceof FormData) && init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const resp = await fetch(`${API_BASE}${path}`, { ...init, headers });
  if (!resp.ok) {
    let detail = `HTTP ${resp.status}`;
    try {
      const err = await resp.json();
      detail = err.detail || detail;
    } catch {
      // ignore parse failure
    }
    throw new Error(detail);
  }
  return resp.json() as Promise<T>;
}

export const voxtraceApi = {
  getLocales(userId: string) {
    return apiFetch<{ locales: LocaleInfo[] }>('/locales', userId);
  },
  createSession(
    userId: string,
    body: { locale: string; level?: string; exercise_id?: string; generated_passage_id?: string }
  ) {
    return apiFetch<SessionResponse>('/sessions', userId, {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },
  uploadAttempt(
    userId: string,
    sessionId: string,
    passageVersion: number,
    wavBlob: Blob,
    idempotencyKey: string
  ) {
    const fd = new FormData();
    fd.append('audio', wavBlob, 'attempt.wav');
    return apiFetch<{ idempotent_replay: boolean; assessment: NormalizedAssessment }>(
      `/sessions/${sessionId}/attempts?passage_version=${passageVersion}`,
      userId,
      {
        method: 'POST',
        headers: { 'Idempotency-Key': idempotencyKey },
        body: fd,
      }
    );
  },
  completeSession(userId: string, sessionId: string, runSync = true) {
    return apiFetch<{
      session_id: string;
      status: string;
      ama_job: AgentJob;
    }>(`/sessions/${sessionId}/complete`, userId, {
      method: 'POST',
      body: JSON.stringify({ run_sync: runSync }),
    });
  },
  createFeedback(userId: string, sessionId: string, mode: 'memory_backed' | 'no_memory') {
    return apiFetch<FeedbackResponse>(`/sessions/${sessionId}/feedback`, userId, {
      method: 'POST',
      body: JSON.stringify({ mode }),
    });
  },
  replyToFeedback(
    userId: string,
    feedbackId: string,
    message: string,
    clientMessageId: string,
    runSync = true
  ) {
    return apiFetch<{ message_id: string; job_id: string; status: string; job: AgentJob }>(
      `/feedback/${feedbackId}/reply`,
      userId,
      {
        method: 'POST',
        body: JSON.stringify({ message, client_message_id: clientMessageId, run_sync: runSync }),
      }
    );
  },
  getMemory(userId: string, locale: string, includeSuperseded = true) {
    return apiFetch<MemorySnapshot>(
      `/me/memory/${encodeURIComponent(locale)}?include_superseded=${includeSuperseded}&include_expired=true`,
      userId
    );
  },
  patchMemoryItem(
    userId: string,
    locale: string,
    itemId: string,
    body: {
      expected_revision: number;
      value?: unknown;
      status?: string;
      reason?: string;
    }
  ) {
    return apiFetch<{
      item_id: string;
      kind: 'fact' | 'hypothesis';
      previous_revision: number;
      committed_revision: number;
    }>(`/me/memory/${encodeURIComponent(locale)}/items/${encodeURIComponent(itemId)}`, userId, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
  },
  deleteMemoryItem(userId: string, locale: string, itemId: string, expectedRevision?: number) {
    const query =
      typeof expectedRevision === 'number' ? `?expected_revision=${expectedRevision}` : '';
    return apiFetch<{ deleted: boolean; committed_revision: number }>(
      `/me/memory/${encodeURIComponent(locale)}/items/${encodeURIComponent(itemId)}${query}`,
      userId,
      { method: 'DELETE' }
    );
  },
  getModels(userId: string) {
    return apiFetch<ModelConfig>('/me/models', userId);
  },
  updateModels(userId: string, patch: Partial<Omit<ModelConfig, 'owner_id' | 'provider_allowlist'>>) {
    return apiFetch<ModelConfig>('/me/models', userId, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  },
  generatePassage(
    userId: string,
    body: {
      locale: string;
      difficulty: 'beginner' | 'intermediate' | 'advanced';
      target_length_words: number;
      topic?: string;
      style?: 'passage' | 'tongue_twister';
    }
  ) {
    return apiFetch<GeneratedPassageResponse>('/passages/generate', userId, {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },
  coachChat(
    userId: string,
    body: {
      locale: string;
      message: string;
      history: Array<{ role: 'user' | 'assistant'; content: string }>;
      feedback_id?: string | null;
    }
  ) {
    return apiFetch<{
      reply: string;
      turns_used: number;
      max_turns: number;
      turn_limit_reached: boolean;
      memory_updated: boolean;
    }>('/coach/chat', userId, {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },
};
