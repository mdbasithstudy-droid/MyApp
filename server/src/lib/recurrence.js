import { weekdayOf, parseDateStr } from './dates.js';

export const RECURRENCE_TYPES = ['none', 'daily', 'weekdays', 'weekends', 'custom'];

export function parseDays(raw) {
  if (Array.isArray(raw)) return raw.filter((n) => Number.isInteger(n) && n >= 0 && n <= 6);
  try {
    const arr = JSON.parse(raw || '[]');
    return Array.isArray(arr) ? arr.filter((n) => Number.isInteger(n) && n >= 0 && n <= 6) : [];
  } catch {
    return [];
  }
}

/**
 * Decide whether an activity (plain row) occurs on a given local date string.
 */
export function occursOn(activity, dateStr) {
  if (!activity || !activity.active) return false;
  if (dateStr < activity.start_date) return false;
  if (activity.end_date && dateStr > activity.end_date) return false;

  const dow = weekdayOf(dateStr);
  switch (activity.recurrence_type) {
    case 'daily':
      return true;
    case 'weekdays':
      return dow >= 1 && dow <= 5;
    case 'weekends':
      return dow === 0 || dow === 6;
    case 'custom': {
      const days = parseDays(activity.recurrence_days);
      return days.includes(dow);
    }
    case 'none':
    default:
      return dateStr === activity.start_date;
  }
}

/** Return the days in [start,end] that this activity occurs on. */
export function occurrenceDatesInRange(activity, start, end) {
  const out = [];
  let cur = start;
  let guard = 0;
  while (cur <= end && guard < 1000) {
    if (occursOn(activity, cur)) out.push(cur);
    const d = parseDateStr(cur);
    d.setDate(d.getDate() + 1);
    cur = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    guard++;
  }
  return out;
}

export function describeRecurrence(activity) {
  switch (activity.recurrence_type) {
    case 'daily':
      return 'Every day';
    case 'weekdays':
      return 'Weekdays';
    case 'weekends':
      return 'Weekends';
    case 'custom': {
      const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
      const days = parseDays(activity.recurrence_days).sort();
      return days.length ? days.map((d) => names[d]).join(', ') : 'Custom days';
    }
    default:
      return 'Does not repeat';
  }
}
