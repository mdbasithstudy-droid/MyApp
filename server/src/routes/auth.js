import express from 'express';
import bcrypt from 'bcryptjs';
import db from '../db.js';
import { asyncHandler, badRequest, conflict, notFound } from '../lib/http.js';
import { signToken, authRequired } from '../middleware/auth.js';

const router = express.Router();

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DEFAULT_CATEGORIES = [
  { name: 'Food', icon: '🍔' },
  { name: 'Studies', icon: '📚' },
  { name: 'Outing', icon: '🎉' },
  { name: 'Other', icon: '🧾' },
];

function publicUser(u) {
  const settings = db.prepare('SELECT * FROM user_settings WHERE user_id = ?').get(u.id);
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    createdAt: u.created_at,
    settings: settings
      ? {
          theme: settings.theme,
          currency: settings.currency,
          notificationsEnabled: !!settings.notifications_enabled,
          defaultReminderMinutes: settings.default_reminder_minutes,
          weekStart: settings.week_start,
        }
      : null,
  };
}

function validateRegistration({ name, email, password, confirmPassword }) {
  if (!name || !name.trim()) throw badRequest('Please enter your name.');
  if (!email || !EMAIL_RE.test(email.trim())) throw badRequest('Please enter a valid email address.');
  if (!password || password.length < 6) throw badRequest('Password must be at least 6 characters long.');
  if (confirmPassword !== undefined && password !== confirmPassword)
    throw badRequest('Passwords do not match.');
}

router.post(
  '/register',
  asyncHandler(async (req, res) => {
    const { name, email, password, confirmPassword } = req.body || {};
    validateRegistration({ name, email, password, confirmPassword });

    const normalizedEmail = email.trim().toLowerCase();
    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail);
    if (existing) throw conflict('An account with this email already exists.');

    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const hash = bcrypt.hashSync(password, 10);

    db.prepare('INSERT INTO users (id, name, email, password_hash, created_at) VALUES (?, ?, ?, ?, ?)').run(
      id,
      name.trim(),
      normalizedEmail,
      hash,
      now
    );
    db.prepare('INSERT INTO user_settings (user_id) VALUES (?)').run(id);

    const insertCat = db.prepare(
      'INSERT INTO expense_categories (id, user_id, name, icon, is_default, created_at) VALUES (?, ?, ?, ?, 1, ?)'
    );
    for (const c of DEFAULT_CATEGORIES) insertCat.run(crypto.randomUUID(), id, c.name, c.icon, now);

    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    res.status(201).json({ token: signToken(id), user: publicUser(user) });
  })
);

router.post(
  '/login',
  asyncHandler(async (req, res) => {
    const { email, password } = req.body || {};
    if (!email || !password) throw badRequest('Please enter your email and password.');
    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(String(email).trim().toLowerCase());
    if (!user || !bcrypt.compareSync(password, user.password_hash))
      throw badRequest('Incorrect email or password.');
    res.json({ token: signToken(user.id), user: publicUser(user) });
  })
);

router.get(
  '/me',
  authRequired,
  asyncHandler(async (req, res) => {
    res.json({ user: publicUser(req.user) });
  })
);

router.put(
  '/profile',
  authRequired,
  asyncHandler(async (req, res) => {
    const { name, email } = req.body || {};
    if (!name || !name.trim()) throw badRequest('Please enter your name.');
    if (!email || !EMAIL_RE.test(email.trim())) throw badRequest('Please enter a valid email address.');
    const normalizedEmail = email.trim().toLowerCase();
    const clash = db.prepare('SELECT id FROM users WHERE email = ? AND id != ?').get(normalizedEmail, req.user.id);
    if (clash) throw conflict('That email is already in use.');
    db.prepare('UPDATE users SET name = ?, email = ? WHERE id = ?').run(name.trim(), normalizedEmail, req.user.id);
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
    res.json({ user: publicUser(user) });
  })
);

router.put(
  '/password',
  authRequired,
  asyncHandler(async (req, res) => {
    const { currentPassword, newPassword } = req.body || {};
    if (!currentPassword || !newPassword) throw badRequest('Please fill in both password fields.');
    if (newPassword.length < 6) throw badRequest('New password must be at least 6 characters long.');
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
    if (!bcrypt.compareSync(currentPassword, user.password_hash))
      throw badRequest('Your current password is incorrect.');
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(bcrypt.hashSync(newPassword, 10), req.user.id);
    res.json({ success: true });
  })
);

router.delete(
  '/account',
  authRequired,
  asyncHandler(async (req, res) => {
    db.prepare('DELETE FROM users WHERE id = ?').run(req.user.id);
    res.json({ success: true });
  })
);

export default router;
