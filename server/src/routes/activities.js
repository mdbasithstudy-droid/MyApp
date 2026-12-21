import express from 'express';
import { randomUUID } from 'node:crypto';
import { userSub, docData, batchDeleteDocs } from '../store.js';
import { asyncHandler, badRequest } from '../lib/http.js';
import { authRequired } from '../middleware/auth.js';
import { isValidDateStr, isValidTime } from '../lib/dates.js';
import { RECURRENCE_TYPES, parseDays } from '../lib/recurrence.js';
import { getActivityOrThrow, mapActivity, skipOccurrence } from '../services/occurrences.js';

const router = express.Router();
router.use(authRequired);

function validateActivityPayload(body) {
  const title = (body.title || '').trim();
  if (!title) throw badRequest('Activity name cannot be empty.');
  if (title.length > 120) throw badRequest('Activity name is too long.');
  if (!isValidTime(body.time)) throw badRequest('Please choose a valid time.');
  const activityType = body.activityType === 'attendance' ? 'attendance' : 'normal';
  const recurrenceType = RECURRENCE_TYPES.includes(body.recurrenceType) ? body.recurrenceType : 'none';
  let recurrenceDays = [];
  if (recurrenceType === 'custom') {
    recurrenceDays = parseDays(body.recurrenceDays);
    if (!recurrenceDays.length) throw badRequest('Please pick at least one day for a custom repeat.');
  }
  if (!isValidDateStr(body.startDate)) throw badRequest('Please choose a valid start date.');
  const endDate = body.endDate || null;
  if (endDate) {
    if (!isValidDateStr(endDate)) throw badRequest('Please choose a valid end date.');
    if (endDate < body.startDate) throw badRequest('End date cannot be before the start date.');
  }
  const reminderEnabled = !!body.reminderEnabled;
  const reminderMinutesBefore = Number.isFinite(Number(body.reminderMinutesBefore))
    ? Math.max(0, Math.min(1440, Number(body.reminderMinutesBefore)))
    : 0;

  return {
    title,
    description: (body.description || '').slice(0, 500),
    time: body.time,
    activityType,
    category: (body.category || 'Other').trim() || 'Other',
    recurrenceType,
    recurrenceDays,
    startDate: body.startDate,
    endDate,
    reminderEnabled,
    reminderMinutesBefore,
  };
}

function activityFields(v) {
  return {
    title: v.title,
    description: v.description,
    time: v.time,
    activity_type: v.activityType,
    category: v.category,
    recurrence_type: v.recurrenceType,
    recurrence_days: v.recurrenceDays,
    start_date: v.startDate,
    end_date: v.endDate,
    reminder_enabled: v.reminderEnabled,
    reminder_minutes_before: v.reminderMinutesBefore,
  };
}

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const snap = await userSub(req.user.id, 'activities').where('active', '==', true).get();
    const rows = snap.docs
      .map(docData)
      .sort((a, b) => String(a.time).localeCompare(String(b.time)));
    res.json({ activities: rows.map(mapActivity) });
  })
);

router.post(
  '/',
  asyncHandler(async (req, res) => {
    const v = validateActivityPayload(req.body || {});
    const id = randomUUID();
    const now = new Date().toISOString();
    const data = { ...activityFields(v), active: true, created_at: now, updated_at: now };
    await userSub(req.user.id, 'activities').doc(id).set(data);
    res.status(201).json({ activity: mapActivity({ id, ...data }) });
  })
);

router.put(
  '/:id',
  asyncHandler(async (req, res) => {
    await getActivityOrThrow(req.user.id, req.params.id);
    const v = validateActivityPayload(req.body || {});
    await userSub(req.user.id, 'activities')
      .doc(req.params.id)
      .update({ ...activityFields(v), updated_at: new Date().toISOString() });
    const row = await getActivityOrThrow(req.user.id, req.params.id);
    res.json({ activity: mapActivity(row) });
  })
);

// Delete entire activity and its completion history (manual cascade).
router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    await getActivityOrThrow(req.user.id, req.params.id);
    await userSub(req.user.id, 'activities').doc(req.params.id).delete();
    const occSnap = await userSub(req.user.id, 'occurrences').where('activity_id', '==', req.params.id).get();
    await batchDeleteDocs(occSnap.docs);
    res.json({ success: true });
  })
);

// Delete a single occurrence of a recurring activity.
router.post(
  '/:id/skip',
  asyncHandler(async (req, res) => {
    const { date } = req.body || {};
    const out = await skipOccurrence(req.user.id, req.params.id, date);
    res.json(out);
  })
);

export default router;
