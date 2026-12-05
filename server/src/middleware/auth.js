import jwt from 'jsonwebtoken';
import db from '../db.js';
import { unauthorized } from '../lib/http.js';

const SECRET = process.env.JWT_SECRET || 'dev-only-insecure-secret-change-me';
const EXPIRES = '30d';

export function signToken(userId) {
  return jwt.sign({ sub: userId }, SECRET, { expiresIn: EXPIRES });
}

export function authRequired(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return next(unauthorized());
  try {
    const payload = jwt.verify(token, SECRET);
    const user = db.prepare('SELECT id, name, email, created_at FROM users WHERE id = ?').get(payload.sub);
    if (!user) return next(unauthorized('Your session is no longer valid. Please sign in again.'));
    req.user = user;
    next();
  } catch {
    next(unauthorized('Your session has expired. Please sign in again.'));
  }
}
