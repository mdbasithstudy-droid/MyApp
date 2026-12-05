import express from 'express';
import db from '../db.js';
import { asyncHandler, badRequest, notFound } from '../lib/http.js';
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
  let endDate = body.endDate || null;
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
    recurrenceDays: JSON.stringify(recurrenceDays),
    startDate: body.startDate,
    endDate,
    reminderEnabled: reminderEnabled ? 1 : 0,
    reminderMinutesBefore,
  };
}

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const rows = db
      .prepare('SELECT * FROM activities WHERE user_id = ? AND active = 1 ORDER BY time ASC')
      .all(req.user.id);
    res.json({ activities: rows.map(mapActivity) });
  })
);

router.post(
  '/',
  asyncHandler(async (req, res) => {
    const v = validateActivityPayload(req.body || {});
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO activities
       (id, user_id, title, description, time, activity_type, category, recurrence_type,
        recurrence_days, start_date, end_date, reminder_enabled, reminder_minutes_before, active, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`
    ).run(
      id,
      req.user.id,
      v.title,
      v.description,
      v.time,
      v.activityType,
      v.category,
      v.recurrenceType,
      v.recurrenceDays,
      v.startDate,
      v.endDate,
      v.reminderEnabled,
      v.reminderMinutesBefore,
      now,
      now
    );
    const row = getActivityOrThrow(req.user.id, id);
    res.status(201).json({ activity: mapActivity(row) });
  })
);

router.put(
  '/:id',
  asyncHandler(async (req, res) => {
    getActivityOrThrow(req.user.id, req.params.id);
    const v = validateActivityPayload(req.body || {});
    db.prepare(
      `UPDATE activities SET title = ?, description = ?, time = ?, activity_type = ?, category = ?,
        recurrence_type = ?, recurrence_days = ?, start_date = ?, end_date = ?, reminder_enabled = ?,
        reminder_minutes_before = ?, updated_at = ? WHERE id = ? AND user_id = ?`
    ).run(
      v.title,
      v.description,
      v.time,
      v.activityType,
      v.category,
      v.recurrenceType,
      v.recurrenceDays,
      v.startDate,
      v.endDate,
      v.reminderEnabled,
      v.reminderMinutesBefore,
      new Date().toISOString(),
      req.params.id,
      req.user.id
    );
    const row = getActivityOrThrow(req.user.id, req.params.id);
    res.json({ activity: mapActivity(row) });
  })
);

// Delete entire activity (and its completion history)
router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    getActivityOrThrow(req.user.id, req.params.id);
    db.prepare('DELETE FROM activities WHERE id = ? AND user_id = ?').run(req.params.id, req.user.id);
    res.json({ success: true });
  })
);

// Delete a single occurrence of a recurring activity
router.post(
  '/:id/skip',
  asyncHandler(async (req, res) => {
    const { date } = req.body || {};
    const out = skipOccurrence(req.user.id, req.params.id, date);
    res.json(out);
  })
);

export default router;
