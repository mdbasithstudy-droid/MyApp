import express from 'express';
import db from '../db.js';
import { asyncHandler, badRequest } from '../lib/http.js';
import { authRequired } from '../middleware/auth.js';
import { getMonthFinanceSummary, setStartingBalance, getStartingBalance } from '../services/finance.js';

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
  '/',
  asyncHandler(async (req, res) => {
    const { year, month } = parseYM(req.query);
    res.json({ startingBalance: getStartingBalance(req.user.id, year, month) });
  })
);

router.put(
  '/',
  asyncHandler(async (req, res) => {
    const { year, month } = parseYM(req.body || {});
    const amount = Number(req.body.startingBalance);
    if (!Number.isFinite(amount) || amount < 0) throw badRequest('Starting balance cannot be negative.');
    setStartingBalance(req.user.id, year, month, Math.round(amount * 100) / 100);
    res.json({ summary: getMonthFinanceSummary(req.user.id, year, month) });
  })
);

// Months that have any finance data (starting balance or expenses)
router.get(
  '/months',
  asyncHandler(async (req, res) => {
    const rows = db
      .prepare(
        `SELECT ym FROM (
           SELECT substr(date,1,7) AS ym FROM expenses WHERE user_id = ?
           UNION
           SELECT printf('%04d-%02d', year, month) AS ym FROM monthly_finance WHERE user_id = ?
         ) ORDER BY ym DESC`
      )
      .all(req.user.id, req.user.id);
    res.json({ months: rows.map((r) => r.ym) });
  })
);

export default router;
