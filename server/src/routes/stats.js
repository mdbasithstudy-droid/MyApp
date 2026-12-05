import express from 'express';
import db from '../db.js';
import { asyncHandler, badRequest } from '../lib/http.js';
import { authRequired } from '../middleware/auth.js';
import { isValidDateStr } from '../lib/dates.js';
import { getMonthStats, getDayStats } from '../services/stats.js';
import { getMonthFinanceSummary } from '../services/finance.js';

const router = express.Router();
router.use(authRequired);

function parseYM(q) {
  const year = Number(q.year);
  const month = Number(q.month);
  if (!Number.isInteger(year) || year < 2000 || year > 2100) throw badRequest('Please provide a valid year.');
  if (!Number.isInteger(month) || month < 1 || month > 12) throw badRequest('Please provide a valid month.');
  return { year, month };
}

router.get(
  '/day',
  asyncHandler(async (req, res) => {
    const date = req.query.date;
    if (!isValidDateStr(date)) throw badRequest('Please provide a valid date.');
    res.json({ stats: getDayStats(req.user.id, date) });
  })
);

router.get(
  '/month',
  asyncHandler(async (req, res) => {
    const { year, month } = parseYM(req.query);
    res.json({ stats: getMonthStats(req.user.id, year, month) });
  })
);

router.get(
  '/combined',
  asyncHandler(async (req, res) => {
    const { year, month } = parseYM(req.query);
    const discipline = getMonthStats(req.user.id, year, month);
    const finance = getMonthFinanceSummary(req.user.id, year, month);
    res.json({ discipline, finance });
  })
);

export default router;
