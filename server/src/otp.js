import crypto from 'node:crypto';

export const OTP_LENGTH = 6;
export const OTP_TTL_MS = Number(process.env.OTP_TTL_MS || 5 * 60 * 1000); // 5 minutes
export const OTP_MAX_ATTEMPTS = Number(process.env.OTP_MAX_ATTEMPTS || 5);
export const OTP_MAX_RESENDS = Number(process.env.OTP_MAX_RESENDS || 5);
export const OTP_RESEND_COOLDOWN_MS = Number(process.env.OTP_RESEND_COOLDOWN_MS || 60 * 1000); // 60s

function getOtpSecret() {
  const secret = process.env.OTP_SECRET || process.env.JWT_SECRET;
  if (secret && secret.trim()) return secret;
  if (process.env.NODE_ENV === 'production' || process.env.VERCEL) {
    throw new Error('JWT_SECRET (or OTP_SECRET) environment variable is required in production.');
  }
  return 'dev-only-insecure-otp-secret';
}

/** Generate a cryptographically secure 6-digit numeric OTP. */
export function generateOtp() {
  const n = crypto.randomInt(0, 10 ** OTP_LENGTH);
  return String(n).padStart(OTP_LENGTH, '0');
}

/** Hash an OTP with a server-side key so the plaintext is never stored. */
export function hashOtp(otp) {
  return crypto.createHmac('sha256', getOtpSecret()).update(String(otp)).digest('hex');
}

/** Constant-time comparison of a candidate OTP against a stored hash. */
export function verifyOtp(otp, expectedHash) {
  const actual = Buffer.from(hashOtp(otp), 'hex');
  const expected = Buffer.from(String(expectedHash || ''), 'hex');
  if (actual.length !== expected.length || actual.length === 0) return false;
  return crypto.timingSafeEqual(actual, expected);
}
