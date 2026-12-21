import express from 'express';
import bcrypt from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import { Timestamp, FieldValue } from 'firebase-admin/firestore';
import { getDb } from '../firebase.js';
import {
  usersCol,
  userRef,
  userSub,
  mapUser,
  deleteUserData,
  getSettings,
  settingsRef,
  DEFAULT_SETTINGS,
} from '../store.js';
import { ApiError, asyncHandler, badRequest, conflict } from '../lib/http.js';
import { signToken, authRequired } from '../middleware/auth.js';
import {
  generateOtp,
  hashOtp,
  verifyOtp,
  OTP_TTL_MS,
  OTP_MAX_ATTEMPTS,
  OTP_MAX_RESENDS,
  OTP_RESEND_COOLDOWN_MS,
} from '../otp.js';
import { sendOtpEmail } from '../email.js';
import { rateLimit } from '../lib/rateLimit.js';

const router = express.Router();

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DEFAULT_CATEGORIES = [
  { name: 'Food', icon: '🍔' },
  { name: 'Studies', icon: '📚' },
  { name: 'Outing', icon: '🎉' },
  { name: 'Other', icon: '🧾' },
];

const otpRef = (emailLower) => getDb().collection('otpVerifications').doc(emailLower);

function validateRegistration({ name, email, password, confirmPassword }) {
  if (!name || !name.trim()) throw badRequest('Please enter your name.');
  if (!email || !EMAIL_RE.test(email.trim())) throw badRequest('Please enter a valid email address.');
  if (!password || password.length < 6) throw badRequest('Password must be at least 6 characters long.');
  if (confirmPassword !== undefined && password !== confirmPassword)
    throw badRequest('Passwords do not match.');
}

async function emailAlreadyRegistered(emailLower) {
  const existing = await usersCol().where('emailLower', '==', emailLower).limit(1).get();
  return !existing.empty;
}

/** Persist a verified account (user doc + settings + default categories + meta). */
async function createAccount({ id, name, email, emailLower, passwordHash }) {
  const db = getDb();
  const batch = db.batch();
  const timestamp = FieldValue.serverTimestamp();

  batch.set(userRef(id), {
    name,
    email,
    emailLower,
    passwordHash,
    emailVerified: true,
    createdAt: timestamp,
    updatedAt: timestamp,
    lastLoginAt: timestamp,
  });
  batch.set(settingsRef(id), { ...DEFAULT_SETTINGS });
  for (const c of DEFAULT_CATEGORIES) {
    batch.set(userSub(id, 'categories').doc(randomUUID()), {
      name: c.name,
      icon: c.icon,
      is_default: true,
      active: true,
      created_at: new Date().toISOString(),
    });
  }
  batch.set(userSub(id, 'meta').doc('finance'), { months: [] });
  await batch.commit();
}

/**
 * Validate and consume an OTP inside a transaction so it can only be used once
 * (concurrent verify requests cannot both succeed).
 */
async function claimOtp(emailLower, code) {
  const db = getDb();
  const ref = otpRef(emailLower);
  let failure = null;
  let pending = null;

  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    failure = null;
    pending = null;
    if (!snap.exists) {
      failure = badRequest('No verification is pending for this email. Please register again.');
      return;
    }
    const data = snap.data();
    const expiresAtMs =
      data.expiresAt && typeof data.expiresAt.toMillis === 'function' ? data.expiresAt.toMillis() : 0;
    if (!expiresAtMs || Date.now() > expiresAtMs) {
      tx.delete(ref);
      failure = badRequest('This verification code has expired. Please request a new one.');
      return;
    }
    if ((data.attempts || 0) >= OTP_MAX_ATTEMPTS) {
      tx.delete(ref);
      failure = badRequest('Too many incorrect attempts. Please request a new code.');
      return;
    }
    if (!verifyOtp(code, data.otpHash)) {
      tx.update(ref, { attempts: (data.attempts || 0) + 1 });
      failure = badRequest('That verification code is incorrect.');
      return;
    }
    tx.delete(ref);
    pending = data;
  });

  if (failure) throw failure;
  return pending;
}

// Step 1: validate details, hash password, create + email an OTP.
router.post(
  '/register',
  rateLimit({ windowMs: 15 * 60 * 1000, max: 20, keyPrefix: 'register' }),
  asyncHandler(async (req, res) => {
    const { name, email, password, confirmPassword } = req.body || {};
    validateRegistration({ name, email, password, confirmPassword });

    const emailLower = email.trim().toLowerCase();
    const displayName = name.trim();

    if (await emailAlreadyRegistered(emailLower)) {
      throw conflict('An account with this email already exists.');
    }

    const ref = otpRef(emailLower);
    const pendingSnap = await ref.get();
    let resendCount = 0;
    if (pendingSnap.exists) {
      const pending = pendingSnap.data();
      if (pending.lastSentAt && typeof pending.lastSentAt.toMillis === 'function') {
        const elapsed = Date.now() - pending.lastSentAt.toMillis();
        if (elapsed < OTP_RESEND_COOLDOWN_MS) {
          throw new ApiError(429, 'Please wait a moment before requesting another code.');
        }
      }
      resendCount = (pending.resendCount || 0) + 1;
      if (resendCount > OTP_MAX_RESENDS) {
        throw new ApiError(429, 'Too many verification codes requested. Please try again later.');
      }
    }

    const otp = generateOtp();
    const passwordHash = bcrypt.hashSync(password, 10);

    await ref.set({
      name: displayName,
      email: emailLower,
      emailLower,
      passwordHash,
      otpHash: hashOtp(otp),
      expiresAt: Timestamp.fromMillis(Date.now() + OTP_TTL_MS),
      attempts: 0,
      resendCount,
      createdAt: pendingSnap.exists
        ? pendingSnap.data().createdAt || FieldValue.serverTimestamp()
        : FieldValue.serverTimestamp(),
      lastSentAt: FieldValue.serverTimestamp(),
    });

    try {
      await sendOtpEmail({ to: emailLower, name: displayName, otp });
    } catch (err) {
      // Do not leave a pending record behind if the email could not be sent.
      await ref.delete().catch(() => {});
      if (err.code === 'EMAIL_NOT_CONFIGURED') {
        throw new ApiError(
          503,
          'Email delivery is not configured on the server. Please contact the administrator.'
        );
      }
      throw new ApiError(502, 'Unable to send the verification email. Please try again later.');
    }

    res.status(201).json({
      requiresVerification: true,
      email: emailLower,
      message: 'Verification code sent. Please check your email.',
    });
  })
);

// Step 2: verify the OTP and create the permanent account.
router.post(
  '/verify-otp',
  rateLimit({ windowMs: 10 * 60 * 1000, max: 30, keyPrefix: 'verify' }),
  asyncHandler(async (req, res) => {
    const { email, otp } = req.body || {};
    if (!email || !otp) throw badRequest('Please enter your email and the verification code.');
    const emailLower = String(email).trim().toLowerCase();
    const code = String(otp).trim();
    if (!/^\d{6}$/.test(code)) throw badRequest('Please enter the 6-digit verification code.');

    const pending = await claimOtp(emailLower, code);
    if (!pending) throw badRequest('No verification is pending for this email. Please register again.');

    if (await emailAlreadyRegistered(emailLower)) {
      throw conflict('An account with this email already exists.');
    }

    const id = randomUUID();
    await createAccount({
      id,
      name: pending.name,
      email: emailLower,
      emailLower,
      passwordHash: pending.passwordHash,
    });

    const userSnap = await userRef(id).get();
    const settings = await getSettings(id);
    res.status(201).json({
      token: signToken(id),
      user: mapUser(id, userSnap.data(), settings),
    });
  })
);

// Resend a fresh OTP (subject to cooldown + max resends).
router.post(
  '/resend-otp',
  rateLimit({ windowMs: 10 * 60 * 1000, max: 20, keyPrefix: 'resend' }),
  asyncHandler(async (req, res) => {
    const { email } = req.body || {};
    if (!email || !EMAIL_RE.test(String(email).trim())) {
      throw badRequest('Please enter a valid email address.');
    }
    const emailLower = String(email).trim().toLowerCase();

    if (await emailAlreadyRegistered(emailLower)) {
      throw conflict('This email is already registered. Please sign in.');
    }

    const ref = otpRef(emailLower);
    const snap = await ref.get();
    if (!snap.exists) {
      throw badRequest('No verification is pending for this email. Please register again.');
    }
    const pending = snap.data();

    if (pending.lastSentAt && typeof pending.lastSentAt.toMillis === 'function') {
      const elapsed = Date.now() - pending.lastSentAt.toMillis();
      if (elapsed < OTP_RESEND_COOLDOWN_MS) {
        const wait = Math.ceil((OTP_RESEND_COOLDOWN_MS - elapsed) / 1000);
        throw new ApiError(429, `Please wait ${wait}s before requesting another code.`);
      }
    }
    const resendCount = (pending.resendCount || 0) + 1;
    if (resendCount > OTP_MAX_RESENDS) {
      throw new ApiError(429, 'Too many verification codes requested. Please try again later.');
    }

    const otp = generateOtp();
    await ref.set({
      ...pending,
      otpHash: hashOtp(otp),
      expiresAt: Timestamp.fromMillis(Date.now() + OTP_TTL_MS),
      attempts: 0,
      resendCount,
      lastSentAt: FieldValue.serverTimestamp(),
    });

    try {
      await sendOtpEmail({ to: emailLower, name: pending.name, otp });
    } catch (err) {
      if (err.code === 'EMAIL_NOT_CONFIGURED') {
        throw new ApiError(
          503,
          'Email delivery is not configured on the server. Please contact the administrator.'
        );
      }
      throw new ApiError(502, 'Unable to send the verification email. Please try again later.');
    }

    res.json({
      requiresVerification: true,
      email: emailLower,
      message: 'A new verification code has been sent.',
    });
  })
);

router.post(
  '/login',
  rateLimit({ windowMs: 15 * 60 * 1000, max: 30, keyPrefix: 'login' }),
  asyncHandler(async (req, res) => {
    const { email, password } = req.body || {};
    if (!email || !password) throw badRequest('Please enter your email and password.');
    const emailLower = String(email).trim().toLowerCase();

    const snap = await usersCol().where('emailLower', '==', emailLower).limit(1).get();
    const doc = snap.docs[0];
    if (!doc || !bcrypt.compareSync(password, doc.data().passwordHash)) {
      throw badRequest('Incorrect email or password.');
    }
    if (doc.data().emailVerified !== true) {
      throw badRequest('Please verify your email address before signing in.');
    }

    await userRef(doc.id).update({ lastLoginAt: FieldValue.serverTimestamp() });
    const userSnap = await userRef(doc.id).get();
    const settings = await getSettings(doc.id);
    res.json({ token: signToken(doc.id), user: mapUser(doc.id, userSnap.data(), settings) });
  })
);

router.get(
  '/me',
  authRequired,
  asyncHandler(async (req, res) => {
    const settings = await getSettings(req.user.id);
    res.json({ user: mapUser(req.user.id, req.user, settings) });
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

    const clashSnap = await usersCol().where('emailLower', '==', normalizedEmail).limit(2).get();
    const clash = clashSnap.docs.find((d) => d.id !== req.user.id);
    if (clash) throw conflict('That email is already in use.');

    await userRef(req.user.id).update({
      name: name.trim(),
      email: normalizedEmail,
      emailLower: normalizedEmail,
      updatedAt: FieldValue.serverTimestamp(),
    });
    const updated = await userRef(req.user.id).get();
    const settings = await getSettings(req.user.id);
    res.json({ user: mapUser(req.user.id, updated.data(), settings) });
  })
);

router.put(
  '/password',
  authRequired,
  asyncHandler(async (req, res) => {
    const { currentPassword, newPassword } = req.body || {};
    if (!currentPassword || !newPassword) throw badRequest('Please fill in both password fields.');
    if (newPassword.length < 6) throw badRequest('New password must be at least 6 characters long.');

    const snap = await userRef(req.user.id).get();
    if (!snap.exists) throw badRequest('Your account could not be found.');
    if (!bcrypt.compareSync(currentPassword, snap.data().passwordHash)) {
      throw badRequest('Your current password is incorrect.');
    }
    await userRef(req.user.id).update({
      passwordHash: bcrypt.hashSync(newPassword, 10),
      updatedAt: FieldValue.serverTimestamp(),
    });
    res.json({ success: true });
  })
);

router.delete(
  '/account',
  authRequired,
  asyncHandler(async (req, res) => {
    // Firestore does not cascade deletes; remove every subcollection first.
    await deleteUserData(req.user.id);
    await userRef(req.user.id).delete();
    res.json({ success: true });
  })
);

export default router;
