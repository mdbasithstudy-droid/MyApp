import express from 'express';
import { randomUUID } from 'node:crypto';
import { userSub, docData } from '../store.js';
import { asyncHandler, badRequest, notFound } from '../lib/http.js';
import { authRequired } from '../middleware/auth.js';
import { isValidDateStr, monthRange } from '../lib/dates.js';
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

async function ensureCategory(userId, categoryId) {
  const snap = await userSub(userId, 'categories').doc(categoryId).get();
  if (!snap.exists || snap.data().active === false) throw badRequest('Please choose a valid category.');
  return docData(snap);
}

function mapExpense(d, category) {
  const out = {
    id: d.id,
    category_id: d.category_id,
    amount: d.amount,
    description: d.description || '',
    date: d.date,
    notes: d.notes || '',
    created_at: d.created_at,
    updated_at: d.updated_at,
  };
  if (category) {
    out.category_name = category.name;
    out.category_icon = category.icon;
  }
  return out;
}

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const { year, month } = monthBounds(req.query.month);
    const { start, end } = monthRange(year, month);

    const [expSnap, catSnap] = await Promise.all([
      userSub(req.user.id, 'expenses').where('date', '>=', start).where('date', '<=', end).get(),
      userSub(req.user.id, 'categories').get(),
    ]);
    const catById = new Map(catSnap.docs.map((d) => { const c = docData(d); return [c.id, c]; }));

    const rows = expSnap.docs
      .map(docData)
      .map((d) => mapExpense(d, catById.get(d.category_id)))
      // Firestore has no multi-field sort without a composite index; data per month is small.
      .sort(
        (a, b) =>
          String(b.date).localeCompare(String(a.date)) ||
          String(b.created_at).localeCompare(String(a.created_at))
      );

    res.json({ expenses: rows });
  })
);

router.get(
  '/summary',
  asyncHandler(async (req, res) => {
    const { year, month } = monthBounds(req.query.month);
    res.json({ summary: await getMonthFinanceSummary(req.user.id, year, month) });
  })
);

router.post(
  '/',
  asyncHandler(async (req, res) => {
    const v = validateExpense(req.body || {});
    await ensureCategory(req.user.id, v.categoryId);
    const id = randomUUID();
    const now = new Date().toISOString();
    const data = {
      category_id: v.categoryId,
      amount: v.amount,
      description: v.description,
      date: v.date,
      notes: v.notes,
      created_at: now,
      updated_at: now,
    };
    await userSub(req.user.id, 'expenses').doc(id).set(data);
    res.status(201).json({ expense: mapExpense({ id, ...data }) });
  })
);

router.put(
  '/:id',
  asyncHandler(async (req, res) => {
    const ref = userSub(req.user.id, 'expenses').doc(req.params.id);
    const snap = await ref.get();
    if (!snap.exists) throw notFound('Expense not found.');
    const v = validateExpense(req.body || {});
    await ensureCategory(req.user.id, v.categoryId);
    await ref.update({
      category_id: v.categoryId,
      amount: v.amount,
      description: v.description,
      date: v.date,
      notes: v.notes,
      updated_at: new Date().toISOString(),
    });
    const updated = await ref.get();
    res.json({ expense: mapExpense(docData(updated)) });
  })
);

router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const ref = userSub(req.user.id, 'expenses').doc(req.params.id);
    const snap = await ref.get();
    if (!snap.exists) throw notFound('Expense not found.');
    await ref.delete();
    res.json({ success: true });
  })
);

export default router;
