import db from '../db.js';
import { occursOn, parseDays, describeRecurrence } from '../lib/recurrence.js';
import { eachDate, isValidDateStr, todayStr } from '../lib/dates.js';
import { badRequest, notFound } from '../lib/http.js';

export function getActiveActivities(userId) {
  return db
    .prepare('SELECT * FROM activities WHERE user_id = ? AND active = 1 ORDER BY time ASC')
    .all(userId);
}

function mapActivity(a) {
  return {
    ...a,
    recurrence_days: parseDays(a.recurrence_days),
    reminder_enabled: !!a.reminder_enabled,
    active: !!a.active,
    recurrence_label: describeRecurrence(a),
  };
}

export { mapActivity };

export function getOccurrencesForDate(userId, dateStr) {
  if (!isValidDateStr(dateStr)) throw badRequest('Please provide a valid date.');
  const activities = getActiveActivities(userId);
  const rows = db
    .prepare('SELECT * FROM activity_occurrences WHERE user_id = ? AND date = ?')
    .all(userId, dateStr);
  const rowByActivity = new Map(rows.map((r) => [r.activity_id, r]));

  const result = [];
  for (const a of activities) {
    if (!occursOn(a, dateStr)) continue;
    const occ = rowByActivity.get(a.id);
    if (occ && occ.skipped) continue;
    result.push({
      activityId: a.id,
      date: dateStr,
      title: a.title,
      description: a.description,
      time: a.time,
      activityType: a.activity_type,
      category: a.category,
      recurrence: a.recurrence_type,
      reminderEnabled: !!a.reminder_enabled,
      reminderMinutesBefore: a.reminder_minutes_before,
      completed: !!(occ && occ.completed),
      status: occ ? occ.status : null,
      notes: occ ? occ.notes : '',
      completedAt: occ ? occ.completed_at : null,
    });
  }
  result.sort((x, y) => x.time.localeCompare(y.time));
  return result;
}

/** Per-day totals for a date range: [{date,total,completed,hasActivities}] */
export function getSummaryForRange(userId, start, end) {
  if (!isValidDateStr(start) || !isValidDateStr(end)) throw badRequest('Please provide a valid date range.');
  const activities = getActiveActivities(userId);
  const occRows = db
    .prepare('SELECT * FROM activity_occurrences WHERE user_id = ? AND date >= ? AND date <= ?')
    .all(userId, start, end);
  const occMap = new Map(occRows.map((r) => [`${r.activity_id}|${r.date}`, r]));

  const summary = [];
  for (const date of eachDate(start, end)) {
    let total = 0;
    let completed = 0;
    for (const a of activities) {
      if (!occursOn(a, date)) continue;
      const occ = occMap.get(`${a.id}|${date}`);
      if (occ && occ.skipped) continue;
      total += 1;
      if (occ && occ.completed) completed += 1;
    }
    summary.push({ date, total, completed, hasActivities: total > 0 });
  }
  return summary;
}

export function getActivityOrThrow(userId, activityId) {
  const a = db.prepare('SELECT * FROM activities WHERE id = ? AND user_id = ?').get(activityId, userId);
  if (!a) throw notFound('Activity not found.');
  return a;
}

export function setOccurrence(userId, activityId, dateStr, patch) {
  const activity = getActivityOrThrow(userId, activityId);
  if (!isValidDateStr(dateStr)) throw badRequest('Please provide a valid date.');
  if (!occursOn(activity, dateStr)) throw badRequest('This activity is not scheduled on that date.');

  const existing = db
    .prepare('SELECT * FROM activity_occurrences WHERE activity_id = ? AND date = ?')
    .get(activityId, dateStr);

  let completed = existing ? existing.completed : 0;
  let status = existing ? existing.status : null;
  let notes = existing ? existing.notes : '';
  if (patch.completed !== undefined) completed = patch.completed ? 1 : 0;
  if (patch.status !== undefined) {
    status = patch.status === 'present' || patch.status === 'absent' ? patch.status : null;
    if (status === 'present') completed = 1;
    if (status === 'absent') completed = 0;
  }
  // Keep attendance completion in sync.
  if (activity.activity_type === 'attendance' && patch.completed !== undefined && patch.status === undefined) {
    status = completed ? 'present' : null;
  }
  if (patch.notes !== undefined) notes = String(patch.notes).slice(0, 1000);

  const completedAt = completed ? existing?.completed_at || new Date().toISOString() : null;
  const id = existing?.id || crypto.randomUUID();

  db.prepare(
    `INSERT INTO activity_occurrences (id, activity_id, user_id, date, completed, completed_at, status, notes, skipped)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)
     ON CONFLICT(activity_id, date) DO UPDATE SET
       completed = excluded.completed,
       completed_at = excluded.completed_at,
       status = excluded.status,
       notes = excluded.notes,
       skipped = 0`
  ).run(id, activityId, userId, dateStr, completed, completedAt, status, notes);

  return getOccurrencesForDate(userId, dateStr).find((o) => o.activityId === activityId);
}

/** Mark a single occurrence of a recurring activity as skipped (deleted). */
export function skipOccurrence(userId, activityId, dateStr) {
  getActivityOrThrow(userId, activityId);
  if (!isValidDateStr(dateStr)) throw badRequest('Please provide a valid date.');
  const existing = db
    .prepare('SELECT * FROM activity_occurrences WHERE activity_id = ? AND date = ?')
    .get(activityId, dateStr);
  const id = existing?.id || crypto.randomUUID();
  db.prepare(
    `INSERT INTO activity_occurrences (id, activity_id, user_id, date, completed, completed_at, status, notes, skipped)
     VALUES (?, ?, ?, ?, 0, NULL, NULL, '', 1)
     ON CONFLICT(activity_id, date) DO UPDATE SET completed = 0, completed_at = NULL, skipped = 1`
  ).run(id, activityId, userId, dateStr);
  return { success: true };
}

export { todayStr };
