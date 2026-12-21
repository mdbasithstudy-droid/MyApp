import { userSub, docData } from '../store.js';
import { occursOn, parseDays, describeRecurrence } from '../lib/recurrence.js';
import { eachDate, isValidDateStr, todayStr } from '../lib/dates.js';
import { badRequest, notFound } from '../lib/http.js';

export async function getActiveActivities(userId) {
  const snap = await userSub(userId, 'activities').where('active', '==', true).get();
  return snap.docs.map(docData);
}

export function mapActivity(a) {
  return {
    ...a,
    recurrence_days: parseDays(a.recurrence_days),
    reminder_enabled: !!a.reminder_enabled,
    active: !!a.active,
    recurrence_label: describeRecurrence(a),
  };
}

export async function getOccurrencesForDate(userId, dateStr) {
  if (!isValidDateStr(dateStr)) throw badRequest('Please provide a valid date.');
  const [activities, occSnap] = await Promise.all([
    getActiveActivities(userId),
    userSub(userId, 'occurrences').where('date', '==', dateStr).get(),
  ]);
  const rowByActivity = new Map(occSnap.docs.map((d) => [d.data().activity_id, d.data()]));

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

/**
 * Fetch the active activities and the occurrence rows for a date range once,
 * so callers (summary + stats) can reuse them without extra Firestore reads.
 */
export async function loadRangeData(userId, start, end) {
  const [activities, occSnap] = await Promise.all([
    getActiveActivities(userId),
    userSub(userId, 'occurrences').where('date', '>=', start).where('date', '<=', end).get(),
  ]);
  const occRows = occSnap.docs.map((d) => d.data());
  return { activities, occRows };
}

/** Per-day totals for a date range: [{date,total,completed,hasActivities}] */
export function buildSummary(activities, occRows, start, end) {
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

export async function getSummaryForRange(userId, start, end) {
  if (!isValidDateStr(start) || !isValidDateStr(end)) throw badRequest('Please provide a valid date range.');
  const { activities, occRows } = await loadRangeData(userId, start, end);
  return buildSummary(activities, occRows, start, end);
}

export async function getActivityOrThrow(userId, activityId) {
  const snap = await userSub(userId, 'activities').doc(activityId).get();
  if (!snap.exists) throw notFound('Activity not found.');
  return docData(snap);
}

export async function setOccurrence(userId, activityId, dateStr, patch) {
  const activity = await getActivityOrThrow(userId, activityId);
  if (!isValidDateStr(dateStr)) throw badRequest('Please provide a valid date.');
  if (!occursOn(activity, dateStr)) throw badRequest('This activity is not scheduled on that date.');

  // Deterministic document id preserves the UNIQUE(activity_id, date) guarantee.
  const ref = userSub(userId, 'occurrences').doc(`${activityId}_${dateStr}`);
  const existingSnap = await ref.get();
  const existing = existingSnap.exists ? existingSnap.data() : null;

  let completed = existing ? !!existing.completed : false;
  let status = existing ? existing.status : null;
  let notes = existing ? existing.notes : '';
  if (patch.completed !== undefined) completed = !!patch.completed;
  if (patch.status !== undefined) {
    status = patch.status === 'present' || patch.status === 'absent' ? patch.status : null;
    if (status === 'present') completed = true;
    if (status === 'absent') completed = false;
  }
  // Keep attendance completion in sync.
  if (activity.activity_type === 'attendance' && patch.completed !== undefined && patch.status === undefined) {
    status = completed ? 'present' : null;
  }
  if (patch.notes !== undefined) notes = String(patch.notes).slice(0, 1000);

  const completedAt = completed ? (existing && existing.completed_at) || new Date().toISOString() : null;

  await ref.set({
    activity_id: activityId,
    date: dateStr,
    completed,
    completed_at: completedAt,
    status,
    notes,
    skipped: false,
  });

  const list = await getOccurrencesForDate(userId, dateStr);
  return list.find((o) => o.activityId === activityId);
}

/** Mark a single occurrence of a recurring activity as skipped (removed). */
export async function skipOccurrence(userId, activityId, dateStr) {
  await getActivityOrThrow(userId, activityId);
  if (!isValidDateStr(dateStr)) throw badRequest('Please provide a valid date.');
  await userSub(userId, 'occurrences').doc(`${activityId}_${dateStr}`).set({
    activity_id: activityId,
    date: dateStr,
    completed: false,
    completed_at: null,
    status: null,
    notes: '',
    skipped: true,
  });
  return { success: true };
}

export { todayStr };
