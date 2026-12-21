/**
 * Minimal in-memory rate limiter.
 * Best-effort on serverless (state lives per warm instance); OTP attempt and
 * resend limits are additionally persisted in Firestore for hard enforcement.
 */
const buckets = new Map();

export function rateLimit({ windowMs, max, keyPrefix = 'rl' } = {}) {
  if (!windowMs || !max) {
    throw new Error('rateLimit requires windowMs and max.');
  }
  return (req, res, next) => {
    const now = Date.now();
    const forwarded = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
    const ip = forwarded || req.ip || req.socket?.remoteAddress || 'unknown';
    const key = `${keyPrefix}:${ip}`;

    let entry = buckets.get(key);
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + windowMs };
      buckets.set(key, entry);
    }
    entry.count += 1;

    if (entry.count > max) {
      res.setHeader('Retry-After', String(Math.max(1, Math.ceil((entry.resetAt - now) / 1000))));
      return res.status(429).json({ error: 'Too many requests. Please try again in a moment.' });
    }

    if (buckets.size > 5000) {
      for (const [k, v] of buckets) {
        if (v.resetAt <= now) buckets.delete(k);
      }
    }
    return next();
  };
}
