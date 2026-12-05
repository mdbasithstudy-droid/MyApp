import express from 'express';
import db from '../db.js';
import { asyncHandler, badRequest } from '../lib/http.js';
import { authRequired } from '../middleware/auth.js';

const router = express.Router();
router.use(authRequired);

const THEMES = ['system', 'light', 'dark'];

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const s = db.prepare('SELECT * FROM user_settings WHERE user_id = ?').get(req.user.id);
    res.json({
      settings: {
        theme: s.theme,
        currency: s.currency,
        notificationsEnabled: !!s.notifications_enabled,
        defaultReminderMinutes: s.default_reminder_minutes,
        weekStart: s.week_start,
      },
    });
  })
);

router.put(
  '/',
  asyncHandler(async (req, res) => {
    const s = db.prepare('SELECT * FROM user_settings WHERE user_id = ?').get(req.user.id);
    const body = req.body || {};
    const theme = THEMES.includes(body.theme) ? body.theme : s.theme;
    const currency = typeof body.currency === 'string' && body.currency.trim()
      ? body.currency.trim().toUpperCase().slice(0, 5)
      : s.currency;
    const notificationsEnabled =
      body.notificationsEnabled === undefined ? s.notifications_enabled : body.notificationsEnabled ? 1 : 0;
    let defaultReminderMinutes = s.default_reminder_minutes;
    if (body.defaultReminderMinutes !== undefined) {
      const n = Number(body.defaultReminderMinutes);
      if (!Number.isFinite(n) || n < 0 || n > 1440) throw badRequest('Invalid default reminder time.');
      defaultReminderMinutes = Math.round(n);
    }
    let weekStart = s.week_start;
    if (body.weekStart !== undefined) {
      const n = Number(body.weekStart);
      if (![0, 1].includes(n)) throw badRequest('Invalid week start.');
      weekStart = n;
    }
    db.prepare(
      'UPDATE user_settings SET theme = ?, currency = ?, notifications_enabled = ?, default_reminder_minutes = ?, week_start = ? WHERE user_id = ?'
    ).run(theme, currency, notificationsEnabled, defaultReminderMinutes, weekStart, req.user.id);
    res.json({ success: true });
  })
);

// Full data export (JSON download payload)
router.get(
  '/export',
  asyncHandler(async (req, res) => {
    const uid = req.user.id;
    const payload = {
      exportedAt: new Date().toISOString(),
      user: db.prepare('SELECT id, name, email, created_at FROM users WHERE id = ?').get(uid),
      settings: db.prepare('SELECT * FROM user_settings WHERE user_id = ?').get(uid),
      activities: db.prepare('SELECT * FROM activities WHERE user_id = ?').all(uid),
      occurrences: db.prepare('SELECT * FROM activity_occurrences WHERE user_id = ?').all(uid),
      categories: db.prepare('SELECT * FROM expense_categories WHERE user_id = ?').all(uid),
      expenses: db.prepare('SELECT * FROM expenses WHERE user_id = ?').all(uid),
      finance: db.prepare('SELECT * FROM monthly_finance WHERE user_id = ?').all(uid),
    };
    res.json(payload);
  })
);

export default router;
