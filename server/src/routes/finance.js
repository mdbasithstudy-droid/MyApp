import express from 'express';
import { userSub, monthKey } from '../store.js';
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
    res.json({ startingBalance: await getStartingBalance(req.user.id, year, month) });
  })
);

router.put(
  '/',
  asyncHandler(async (req, res) => {
    const { year, month } = parseYM(req.body || {});
    const amount = Number(req.body.startingBalance);
    if (!Number.isFinite(amount) || amount < 0) throw badRequest('Starting balance cannot be negative.');
    await setStartingBalance(req.user.id, year, month, Math.round(amount * 100) / 100);
    res.json({ summary: await getMonthFinanceSummary(req.user.id, year, month) });
  })
);

// Months that have any finance data (starting balance or expenses)
router.get(
  '/months',
  asyncHandler(async (req, res) => {
    const [expSnap, finSnap] = await Promise.all([
      userSub(req.user.id, 'expenses').select('date').get(),
      userSub(req.user.id, 'monthlyFinance').select('year', 'month').get(),
    ]);
    const months = new Set();
    for (const d of expSnap.docs) {
      const date = d.data().date;
      if (typeof date === 'string' && date.length >= 7) months.add(date.slice(0, 7));
    }
    for (const d of finSnap.docs) {
      const { year, month } = d.data();
      if (year && month) months.add(monthKey(year, month));
    }
    res.json({ months: [...months].sort().reverse() });
  })
);

export default router;
