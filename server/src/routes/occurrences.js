import express from 'express';
import { asyncHandler, badRequest } from '../lib/http.js';
import { authRequired } from '../middleware/auth.js';
import { isValidDateStr } from '../lib/dates.js';
import {
  getOccurrencesForDate,
  getSummaryForRange,
  setOccurrence,
} from '../services/occurrences.js';

const router = express.Router();
router.use(authRequired);

// GET /api/occurrences?date=YYYY-MM-DD
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const date = req.query.date;
    if (!isValidDateStr(date)) throw badRequest('Please provide a valid date.');
    res.json({ date, occurrences: await getOccurrencesForDate(req.user.id, date) });
  })
);

// GET /api/occurrences/range?start=&end=
router.get(
  '/range',
  asyncHandler(async (req, res) => {
    const { start, end } = req.query;
    if (!isValidDateStr(start) || !isValidDateStr(end))
      throw badRequest('Please provide a valid date range.');
    res.json({ summary: await getSummaryForRange(req.user.id, start, end) });
  })
);

// PATCH /api/occurrences  { activityId, date, completed?, status?, notes? }
router.patch(
  '/',
  asyncHandler(async (req, res) => {
    const { activityId, date, completed, status, notes } = req.body || {};
    if (!activityId) throw badRequest('Missing activity.');
    if (!isValidDateStr(date)) throw badRequest('Please provide a valid date.');
    const occurrence = await setOccurrence(req.user.id, activityId, date, { completed, status, notes });
    res.json({ occurrence });
  })
);

export default router;
