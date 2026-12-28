import { useCallback, useEffect, useState } from 'react';
import {
  confirmUmaObservation,
  dismissUmaObservation,
  loadLearningProfile,
  removeUserProfileItem,
  saveUserProfileItem,
} from '../services/learningProfileService';
import type { MemorySnapshot } from '../services/api';
import type {
  LearningProfileSectionKey,
  LearningProfileState,
  ProfileUmaObservation,
  ProfileUserItem,
} from '../types/aiCoach';

export function useLearningProfile(userId: string, locale: string, authLoading = false) {
  const [profile, setProfile] = useState<LearningProfileState | null>(null);
  const [snapshot, setSnapshot] = useState<MemorySnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [statusFeedback, setStatusFeedback] = useState<{
    kind: 'success' | 'local' | 'error';
    text: string;
  } | null>(null);

  const refreshProfile = useCallback(async () => {
    if (authLoading) return null;
    setLoading(true);
    try {
      const res = await loadLearningProfile(userId, locale);
      setProfile(res.profile);
      setSnapshot(res.snapshot);
      return res;
    } finally {
      setLoading(false);
    }
  }, [userId, locale, authLoading]);

  useEffect(() => {
    void refreshProfile();
  }, [refreshProfile]);

  const handleSaveUserItem = useCallback(
    async (params: {
      section: LearningProfileSectionKey;
      existingItem: ProfileUserItem | null;
      summary: string;
      detail: string;
    }) => {
      const key = params.existingItem?.id || `new:${params.section}`;
      setBusyId(key);
      setStatusFeedback(null);
      try {
        const res = await saveUserProfileItem({
          userId,
          locale,
          memoryRevision: profile?.memoryRevision ?? null,
          ...params,
        });
        await refreshProfile();
        setStatusFeedback({
          kind: res.syncedToBackend ? 'success' : 'local',
          text: res.message,
        });
        return true;
      } catch (err) {
        setStatusFeedback({
          kind: 'error',
          text: err instanceof Error ? err.message : 'Unable to save preference.',
        });
        return false;
      } finally {
        setBusyId(null);
      }
    },
    [userId, locale, profile?.memoryRevision, refreshProfile]
  );

  const handleRemoveUserItem = useCallback(
    async (item: ProfileUserItem) => {
      setBusyId(item.id);
      setStatusFeedback(null);
      try {
        const res = await removeUserProfileItem({
          userId,
          locale,
          memoryRevision: profile?.memoryRevision ?? null,
          item,
        });
        await refreshProfile();
        setStatusFeedback({
          kind: res.syncedToBackend ? 'success' : 'local',
          text: res.message,
        });
      } catch (err) {
        setStatusFeedback({
          kind: 'error',
          text: err instanceof Error ? err.message : 'Unable to remove item.',
        });
      } finally {
        setBusyId(null);
      }
    },
    [userId, locale, profile?.memoryRevision, refreshProfile]
  );

  const handleConfirmObservation = useCallback(
    async (observation: ProfileUmaObservation, editedSummary?: string) => {
      setBusyId(observation.id);
      setStatusFeedback(null);
      try {
        const res = await confirmUmaObservation({
          userId,
          locale,
          observation,
          editedSummary,
        });
        await refreshProfile();
        setStatusFeedback({
          kind: res.syncedToBackend ? 'success' : 'local',
          text: res.message,
        });
        return true;
      } catch (err) {
        setStatusFeedback({
          kind: 'error',
          text: err instanceof Error ? err.message : 'Unable to confirm observation.',
        });
        return false;
      } finally {
        setBusyId(null);
      }
    },
    [userId, locale, refreshProfile]
  );

  const handleDismissObservation = useCallback(
    async (observation: ProfileUmaObservation) => {
      setBusyId(observation.id);
      setStatusFeedback(null);
      try {
        const res = await dismissUmaObservation({
          userId,
          locale,
          memoryRevision: profile?.memoryRevision ?? null,
          observation,
        });
        await refreshProfile();
        setStatusFeedback({
          kind: res.syncedToBackend ? 'success' : 'local',
          text: res.message,
        });
      } catch (err) {
        setStatusFeedback({
          kind: 'error',
          text: err instanceof Error ? err.message : 'Unable to dismiss observation.',
        });
      } finally {
        setBusyId(null);
      }
    },
    [userId, locale, profile?.memoryRevision, refreshProfile]
  );

  return {
    profile,
    snapshot,
    loading,
    busyId,
    statusFeedback,
    clearStatusFeedback: () => setStatusFeedback(null),
    refreshProfile,
    saveUserItem: handleSaveUserItem,
    removeUserItem: handleRemoveUserItem,
    confirmObservation: handleConfirmObservation,
    dismissObservation: handleDismissObservation,
  };
}
