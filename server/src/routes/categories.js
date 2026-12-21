import express from 'express';
import { randomUUID } from 'node:crypto';
import { getDb } from '../firebase.js';
import { userSub, docData, batchDeleteDocs } from '../store.js';
import { asyncHandler, badRequest, conflict, notFound } from '../lib/http.js';
import { authRequired } from '../middleware/auth.js';

const router = express.Router();
router.use(authRequired);

const MAX_CATEGORIES = 6;

function mapCategory(d) {
  return {
    id: d.id,
    name: d.name,
    icon: d.icon,
    is_default: d.is_default ? 1 : 0,
    active: d.active ? 1 : 0,
    created_at: d.created_at,
  };
}

async function activeCategories(userId) {
  const snap = await userSub(userId, 'categories').where('active', '==', true).get();
  return snap.docs
    .map(docData)
    .sort(
      (a, b) =>
        Number(!!b.is_default) - Number(!!a.is_default) ||
        String(a.created_at).localeCompare(String(b.created_at))
    );
}

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const cats = await activeCategories(req.user.id);
    res.json({ categories: cats.map(mapCategory), maxCategories: MAX_CATEGORIES });
  })
);

router.post(
  '/',
  asyncHandler(async (req, res) => {
    const { name, icon } = req.body || {};
    const clean = (name || '').trim();
    if (!clean) throw badRequest('Category name cannot be empty.');
    if (clean.length > 30) throw badRequest('Category name is too long.');
    const cats = await activeCategories(req.user.id);
    if (cats.length >= MAX_CATEGORIES)
      throw conflict(`You can have at most ${MAX_CATEGORIES} categories. Delete one first.`);
    if (cats.some((c) => c.name.toLowerCase() === clean.toLowerCase()))
      throw conflict('A category with that name already exists.');

    const id = randomUUID();
    const data = { name: clean, icon: icon || '💸', is_default: false, active: true, created_at: new Date().toISOString() };
    await userSub(req.user.id, 'categories').doc(id).set(data);
    res.status(201).json({ category: mapCategory({ id, ...data }) });
  })
);

router.put(
  '/:id',
  asyncHandler(async (req, res) => {
    const ref = userSub(req.user.id, 'categories').doc(req.params.id);
    const snap = await ref.get();
    if (!snap.exists || snap.data().active === false) throw notFound('Category not found.');
    const cat = docData(snap);
    const { name, icon } = req.body || {};
    const clean = (name || '').trim();
    if (!clean) throw badRequest('Category name cannot be empty.');
    if (clean.length > 30) throw badRequest('Category name is too long.');
    const clash = (await activeCategories(req.user.id)).some(
      (c) => c.id !== cat.id && c.name.toLowerCase() === clean.toLowerCase()
    );
    if (clash) throw conflict('A category with that name already exists.');

    const nextIcon = icon || cat.icon;
    await ref.update({ name: clean, icon: nextIcon });
    res.json({ category: mapCategory({ ...cat, name: clean, icon: nextIcon }) });
  })
);

// DELETE /api/categories/:id  body: { reassignTo?: categoryId, deleteExpenses?: boolean }
router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const ref = userSub(req.user.id, 'categories').doc(req.params.id);
    const snap = await ref.get();
    if (!snap.exists || snap.data().active === false) throw notFound('Category not found.');
    const cat = docData(snap);
    const remaining = (await activeCategories(req.user.id)).filter((c) => c.id !== cat.id);
    if (!remaining.length) throw badRequest('You need at least one category.');

    const expSnap = await userSub(req.user.id, 'expenses').where('category_id', '==', cat.id).get();
    const expenseDocs = expSnap.docs;

    const { reassignTo, deleteExpenses } = req.body || {};
    if (expenseDocs.length > 0) {
      if (deleteExpenses) {
        await batchDeleteDocs(expenseDocs);
      } else if (reassignTo) {
        const target = remaining.find((c) => c.id === reassignTo);
        if (!target) throw badRequest('Please choose a valid category to move the expenses to.');
        const db = getDb();
        for (let i = 0; i < expenseDocs.length; i += 400) {
          const batch = db.batch();
          expenseDocs.slice(i, i + 400).forEach((d) => batch.update(d.ref, { category_id: target.id }));
          await batch.commit();
        }
      } else {
        throw conflict(
          'This category has expenses. Choose another category to move them to, or delete the expenses.'
        );
      }
    }
    await ref.delete();
    res.json({ success: true });
  })
);

export default router;
