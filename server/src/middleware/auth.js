import jwt from 'jsonwebtoken';
import { userRef } from '../store.js';
import { unauthorized } from '../lib/http.js';

const EXPIRES = '30d';

function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (secret && secret.trim()) return secret;
  if (process.env.NODE_ENV === 'production' || process.env.VERCEL) {
    throw new Error('JWT_SECRET environment variable is required in production.');
  }
  return 'dev-only-insecure-secret-change-me';
}

export function signToken(userId) {
  return jwt.sign({ sub: userId }, getJwtSecret(), { expiresIn: EXPIRES });
}

export async function authRequired(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return next(unauthorized());

  let payload;
  try {
    payload = jwt.verify(token, getJwtSecret());
  } catch (err) {
    if (err && err.message && err.message.includes('JWT_SECRET')) return next(err);
    return next(unauthorized('Your session has expired. Please sign in again.'));
  }

  try {
    const snap = await userRef(payload.sub).get();
    if (!snap.exists) {
      return next(unauthorized('Your session is no longer valid. Please sign in again.'));
    }
    const d = snap.data();
    if (d.emailVerified !== true) {
      return next(unauthorized('Please verify your email address before continuing.'));
    }
    req.user = {
      id: snap.id,
      name: d.name,
      email: d.email,
      emailVerified: true,
      createdAt: d.createdAt,
      updatedAt: d.updatedAt,
      lastLoginAt: d.lastLoginAt,
    };
    return next();
  } catch (err) {
    return next(err);
  }
}
