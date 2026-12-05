import { useCallback, useEffect, useState } from 'react';
import { api } from '../api/client';
import type { Activity, Occurrence } from '../types';
import { useToast } from '../context/ToastContext';

export function useDayData(date: string) {
  const { showToast } = useToast();
  const [occurrences, setOccurrences] = useState<Occurrence[]>([]);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    setError('');
    try {
      const [occ, acts] = await Promise.all([api.getOccurrences(date), api.listActivities()]);
      setOccurrences(occ.occurrences);
      setActivities(acts.activities);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load your day.');
    } finally {
      setLoading(false);
    }
  }, [date]);

  useEffect(() => {
    setLoading(true);
    refresh();
  }, [refresh]);

  const toggle = useCallback(
    async (occ: Occurrence, completed: boolean) => {
      setOccurrences((prev) =>
        prev.map((o) => (o.activityId === occ.activityId ? { ...o, completed } : o))
      );
      try {
        const res = await api.setOccurrence({ activityId: occ.activityId, date: occ.date, completed });
        setOccurrences((prev) =>
          prev.map((o) => (o.activityId === occ.activityId ? res.occurrence : o))
        );
      } catch (err) {
        setOccurrences((prev) =>
          prev.map((o) => (o.activityId === occ.activityId ? { ...o, completed: !completed } : o))
        );
        showToast(err instanceof Error ? err.message : 'Unable to update activity.', 'error');
      }
    },
    [showToast]
  );

  const setStatus = useCallback(
    async (occ: Occurrence, status: 'present' | 'absent' | null) => {
      setOccurrences((prev) =>
        prev.map((o) =>
          o.activityId === occ.activityId
            ? { ...o, status, completed: status === 'present' }
            : o
        )
      );
      try {
        const res = await api.setOccurrence({ activityId: occ.activityId, date: occ.date, status });
        setOccurrences((prev) =>
          prev.map((o) => (o.activityId === occ.activityId ? res.occurrence : o))
        );
      } catch (err) {
        refresh();
        showToast(err instanceof Error ? err.message : 'Unable to update attendance.', 'error');
      }
    },
    [refresh, showToast]
  );

  const deleteEntireActivity = useCallback(
    async (activityId: string) => {
      try {
        await api.deleteActivity(activityId);
        setOccurrences((prev) => prev.filter((o) => o.activityId !== activityId));
        showToast('Activity deleted.', 'success');
        refresh();
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Unable to delete activity.', 'error');
      }
    },
    [refresh, showToast]
  );

  const skipOccurrence = useCallback(
    async (activityId: string, occDate: string) => {
      try {
        await api.skipOccurrence(activityId, occDate);
        setOccurrences((prev) => prev.filter((o) => o.activityId !== activityId));
        showToast('Occurrence removed.', 'success');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Unable to remove occurrence.', 'error');
      }
    },
    [showToast]
  );

  const stats = {
    total: occurrences.length,
    completed: occurrences.filter((o) => o.completed).length,
    missed: occurrences.filter((o) => !o.completed).length,
  };

  const activityFor = useCallback(
    (activityId: string) => activities.find((a) => a.id === activityId) || null,
    [activities]
  );

  return {
    occurrences,
    activities,
    loading,
    error,
    stats,
    refresh,
    toggle,
    setStatus,
    deleteEntireActivity,
    skipOccurrence,
    activityFor,
  };
}

export type DayData = ReturnType<typeof useDayData>;
