import express from 'express';
import { userRef, userSub, docData, getSettings, settingsRef, normalizeSettings, toIso } from '../store.js';
import { asyncHandler, badRequest } from '../lib/http.js';
import { authRequired } from '../middleware/auth.js';

const router = express.Router();
router.use(authRequired);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    res.json({ settings: await getSettings(req.user.id) });
  })
);

router.put(
  '/',
  asyncHandler(async (req, res) => {
    const s = await getSettings(req.user.id);
    const body = req.body || {};

    const theme = ['system', 'light', 'dark'].includes(body.theme) ? body.theme : s.theme;
    const currency =
      typeof body.currency === 'string' && body.currency.trim()
        ? body.currency.trim().toUpperCase().slice(0, 5)
        : s.currency;
    const notificationsEnabled =
      body.notificationsEnabled === undefined ? s.notificationsEnabled : !!body.notificationsEnabled;

    let defaultReminderMinutes = s.defaultReminderMinutes;
    if (body.defaultReminderMinutes !== undefined) {
      const n = Number(body.defaultReminderMinutes);
      if (!Number.isFinite(n) || n < 0 || n > 1440) throw badRequest('Invalid default reminder time.');
      defaultReminderMinutes = Math.round(n);
    }
    let weekStart = s.weekStart;
    if (body.weekStart !== undefined) {
      const n = Number(body.weekStart);
      if (![0, 1].includes(n)) throw badRequest('Invalid week start.');
      weekStart = n;
    }

    const next = normalizeSettings({
      theme,
      currency,
      notificationsEnabled,
      defaultReminderMinutes,
      weekStart,
    });
    await settingsRef(req.user.id).set(next, { merge: true });
    res.json({ success: true });
  })
);

// Full data export (JSON download payload)
router.get(
  '/export',
  asyncHandler(async (req, res) => {
    const uid = req.user.id;
    const [userSnap, settings, acts, occs, cats, exps, fin] = await Promise.all([
      userRef(uid).get(),
      getSettings(uid),
      userSub(uid, 'activities').get(),
      userSub(uid, 'occurrences').get(),
      userSub(uid, 'categories').get(),
      userSub(uid, 'expenses').get(),
      userSub(uid, 'monthlyFinance').get(),
    ]);
    const u = userSnap.data() || {};
    res.json({
      exportedAt: new Date().toISOString(),
      user: {
        id: uid,
        name: u.name,
        email: u.email,
        emailVerified: !!u.emailVerified,
        createdAt: toIso(u.createdAt),
        updatedAt: toIso(u.updatedAt),
        lastLoginAt: toIso(u.lastLoginAt),
      },
      settings,
      activities: acts.docs.map(docData),
      occurrences: occs.docs.map(docData),
      categories: cats.docs.map(docData),
      expenses: exps.docs.map(docData),
      finance: fin.docs.map(docData),
    });
  })
);

export default router;
