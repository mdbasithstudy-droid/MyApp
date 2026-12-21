import { useEffect } from 'react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { pad, todayStr } from '../lib/date';

function notifiedKey(date: string, activityId: string) {
  return `moneypline_notified_${date}_${activityId}`;
}

/**
 * Lightweight in-app reminder scheduler.
 * Polls today's occurrences once a minute and fires a browser notification
 * when an activity's reminder time arrives. Notifications are de-duplicated
 * per activity per day.
 */
export default function ReminderScheduler() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const enabled = user?.settings?.notificationsEnabled ?? false;

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;

    const tick = async () => {
      try {
        const date = todayStr();
        const { occurrences } = await api.getOccurrences(date);
        const now = new Date();
        for (const occ of occurrences) {
          if (!occ.reminderEnabled || occ.completed) continue;
          const [y, m, d] = date.split('-').map(Number);
          const [hh, mm] = occ.time.split(':').map(Number);
          const scheduled = new Date(y, m - 1, d, hh, mm, 0, 0);
          const remindAt = new Date(scheduled.getTime() - occ.reminderMinutesBefore * 60000);
          const diff = now.getTime() - remindAt.getTime();
          // Fire within a 90 second window after the reminder time.
          if (diff < 0 || diff > 90000) continue;
          const key = notifiedKey(date, occ.activityId);
          if (localStorage.getItem(key)) continue;
          localStorage.setItem(key, '1');

          const minutes = occ.reminderMinutesBefore;
          const body =
            minutes === 0 ? `Time for ${occ.title}.` : `${occ.title} starts in ${minutes} minute${minutes === 1 ? '' : 's'}.`;
          const label = `${pad(hh)}:${pad(mm)}`;

          if ('Notification' in window && Notification.permission === 'granted') {
            new Notification('Moneypline', { body, icon: '/logo.svg', tag: key });
          } else {
            showToast(`⏰ ${body}`, 'info');
          }
          // eslint-disable-next-line no-console
          console.debug('[reminder]', label, occ.title);
        }
      } catch {
        /* ignore polling errors */
      }
    };

    tick();
    const interval = window.setInterval(() => {
      if (!cancelled) tick();
    }, 60000);

    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [enabled, showToast]);

  return null;
}
