import express from 'express';
import db from '../db.js';
import { asyncHandler, badRequest, notFound } from '../lib/http.js';
import { authRequired } from '../middleware/auth.js';
import { isValidDateStr } from '../lib/dates.js';
import { getMonthFinanceSummary } from '../services/finance.js';

const router = express.Router();
router.use(authRequired);

function monthBounds(q) {
  const m = /^(\d{4})-(\d{2})$/.exec(q || '');
  if (!m) throw badRequest('Please provide a valid month (YYYY-MM).');
  const year = Number(m[1]);
  const month = Number(m[2]);
  if (month < 1 || month > 12) throw badRequest('Please provide a valid month.');
  return { year, month };
}

function validateExpense(body) {
  const amount = Number(body.amount);
  if (!Number.isFinite(amount) || amount <= 0) throw badRequest('Amount must be greater than 0.');
  if (amount > 100000000) throw badRequest('Amount is too large.');
  if (!body.categoryId) throw badRequest('Please choose a category.');
  if (!isValidDateStr(body.date)) throw badRequest('Please choose a valid date.');
  return {
    amount: Math.round(amount * 100) / 100,
    categoryId: body.categoryId,
    description: (body.description || '').slice(0, 200),
    date: body.date,
    notes: (body.notes || '').slice(0, 500),
  };
}

function ensureCategory(userId, categoryId) {
  const cat = db
    .prepare('SELECT * FROM expense_categories WHERE id = ? AND user_id = ? AND active = 1')
    .get(categoryId, userId);
  if (!cat) throw badRequest('Please choose a valid category.');
  return cat;
}

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const { year, month } = monthBounds(req.query.month);
    const start = `${year}-${String(month).padStart(2, '0')}-01`;
    const endDay = new Date(year, month, 0).getDate();
    const end = `${year}-${String(month).padStart(2, '0')}-${String(endDay).padStart(2, '0')}`;
    const rows = db
      .prepare(
        `SELECT e.*, c.name AS category_name, c.icon AS category_icon
         FROM expenses e JOIN expense_categories c ON c.id = e.category_id
         WHERE e.user_id = ? AND e.date >= ? AND e.date <= ?
         ORDER BY e.date DESC, e.created_at DESC`
      )
      .all(req.user.id, start, end);
    res.json({ expenses: rows });
  })
);

router.get(
  '/summary',
  asyncHandler(async (req, res) => {
    const { year, month } = monthBounds(req.query.month);
    res.json({ summary: getMonthFinanceSummary(req.user.id, year, month) });
  })
);

router.post(
  '/',
  asyncHandler(async (req, res) => {
    const v = validateExpense(req.body || {});
    ensureCategory(req.user.id, v.categoryId);
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO expenses (id, user_id, category_id, amount, description, date, notes, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(id, req.user.id, v.categoryId, v.amount, v.description, v.date, v.notes, now, now);
    const row = db.prepare('SELECT * FROM expenses WHERE id = ?').get(id);
    res.status(201).json({ expense: row });
  })
);

router.put(
  '/:id',
  asyncHandler(async (req, res) => {
    const existing = db.prepare('SELECT * FROM expenses WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
    if (!existing) throw notFound('Expense not found.');
    const v = validateExpense(req.body || {});
    ensureCategory(req.user.id, v.categoryId);
    db.prepare(
      'UPDATE expenses SET category_id = ?, amount = ?, description = ?, date = ?, notes = ?, updated_at = ? WHERE id = ?'
    ).run(v.categoryId, v.amount, v.description, v.date, v.notes, new Date().toISOString(), existing.id);
    res.json({ expense: db.prepare('SELECT * FROM expenses WHERE id = ?').get(existing.id) });
  })
);

router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const existing = db.prepare('SELECT * FROM expenses WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
    if (!existing) throw notFound('Expense not found.');
    db.prepare('DELETE FROM expenses WHERE id = ?').run(existing.id);
    res.json({ success: true });
  })
);

export default router;
