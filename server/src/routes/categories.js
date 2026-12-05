import express from 'express';
import db from '../db.js';
import { asyncHandler, badRequest, conflict, notFound } from '../lib/http.js';
import { authRequired } from '../middleware/auth.js';

const router = express.Router();
router.use(authRequired);

const MAX_CATEGORIES = 6;

function activeCategories(userId) {
  return db
    .prepare('SELECT * FROM expense_categories WHERE user_id = ? AND active = 1 ORDER BY is_default DESC, created_at ASC')
    .all(userId);
}

router.get(
  '/',
  asyncHandler(async (req, res) => {
    res.json({ categories: activeCategories(req.user.id), maxCategories: MAX_CATEGORIES });
  })
);

router.post(
  '/',
  asyncHandler(async (req, res) => {
    const { name, icon } = req.body || {};
    const clean = (name || '').trim();
    if (!clean) throw badRequest('Category name cannot be empty.');
    if (clean.length > 30) throw badRequest('Category name is too long.');
    const cats = activeCategories(req.user.id);
    if (cats.length >= MAX_CATEGORIES)
      throw conflict(`You can have at most ${MAX_CATEGORIES} categories. Delete one first.`);
    if (cats.some((c) => c.name.toLowerCase() === clean.toLowerCase()))
      throw conflict('A category with that name already exists.');

    const id = crypto.randomUUID();
    db.prepare(
      'INSERT INTO expense_categories (id, user_id, name, icon, is_default, active, created_at) VALUES (?, ?, ?, ?, 0, 1, ?)'
    ).run(id, req.user.id, clean, icon || '💸', new Date().toISOString());
    res.status(201).json({ category: db.prepare('SELECT * FROM expense_categories WHERE id = ?').get(id) });
  })
);

router.put(
  '/:id',
  asyncHandler(async (req, res) => {
    const cat = db
      .prepare('SELECT * FROM expense_categories WHERE id = ? AND user_id = ? AND active = 1')
      .get(req.params.id, req.user.id);
    if (!cat) throw notFound('Category not found.');
    const { name, icon } = req.body || {};
    const clean = (name || '').trim();
    if (!clean) throw badRequest('Category name cannot be empty.');
    if (clean.length > 30) throw badRequest('Category name is too long.');
    const clash = activeCategories(req.user.id).some(
      (c) => c.id !== cat.id && c.name.toLowerCase() === clean.toLowerCase()
    );
    if (clash) throw conflict('A category with that name already exists.');
    db.prepare('UPDATE expense_categories SET name = ?, icon = ? WHERE id = ?').run(
      clean,
      icon || cat.icon,
      cat.id
    );
    res.json({ category: db.prepare('SELECT * FROM expense_categories WHERE id = ?').get(cat.id) });
  })
);

// DELETE /api/categories/:id  body: { reassignTo?: categoryId, deleteExpenses?: boolean }
router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const cat = db
      .prepare('SELECT * FROM expense_categories WHERE id = ? AND user_id = ? AND active = 1')
      .get(req.params.id, req.user.id);
    if (!cat) throw notFound('Category not found.');
    const remaining = activeCategories(req.user.id).filter((c) => c.id !== cat.id);
    if (!remaining.length) throw badRequest('You need at least one category.');

    const expenseCount = db
      .prepare('SELECT COUNT(*) AS n FROM expenses WHERE category_id = ? AND user_id = ?')
      .get(cat.id, req.user.id).n;

    const { reassignTo, deleteExpenses } = req.body || {};
    if (expenseCount > 0) {
      if (deleteExpenses) {
        db.prepare('DELETE FROM expenses WHERE category_id = ? AND user_id = ?').run(cat.id, req.user.id);
      } else if (reassignTo) {
        const target = remaining.find((c) => c.id === reassignTo);
        if (!target) throw badRequest('Please choose a valid category to move the expenses to.');
        db.prepare('UPDATE expenses SET category_id = ? WHERE category_id = ? AND user_id = ?').run(
          target.id,
          cat.id,
          req.user.id
        );
      } else {
        throw conflict(
          'This category has expenses. Choose another category to move them to, or delete the expenses.'
        );
      }
    }
    db.prepare('DELETE FROM expense_categories WHERE id = ?').run(cat.id);
    res.json({ success: true });
  })
);

export default router;
