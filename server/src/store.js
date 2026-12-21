import { getDb } from './firebase.js';

/**
 * Firestore data model (all user data scoped under users/{uid}):
 *   users/{uid}                         profile + auth (email, emailLower, passwordHash,
 *                                       emailVerified, createdAt, updatedAt, lastLoginAt)
 *   users/{uid}/settings/preferences    theme, currency, notifications, weekStart
 *   users/{uid}/activities/{id}
 *   users/{uid}/occurrences/{activityId_date}
 *   users/{uid}/categories/{id}
 *   users/{uid}/expenses/{id}
 *   users/{uid}/monthlyFinance/{YYYY-MM}
 *   users/{uid}/meta/finance            { months: string[] }
 *   otpVerifications/{emailLower}       pending registration + hashed OTP
 */

export const usersCol = () => getDb().collection('users');
export const userRef = (uid) => usersCol().doc(uid);
export const userSub = (uid, name) => userRef(uid).collection(name);

/** Convert a Firestore DocumentSnapshot into a plain object including its id. */
export function docData(snap) {
  if (!snap.exists) return null;
  return { id: snap.id, ...snap.data() };
}

export const monthKey = (year, month) => `${year}-${String(month).padStart(2, '0')}`;

export const DEFAULT_SETTINGS = {
  theme: 'system',
  currency: 'INR',
  notificationsEnabled: true,
  defaultReminderMinutes: 10,
  weekStart: 1,
};

const THEMES = ['system', 'light', 'dark'];

/** Normalise a settings object, filling any missing/invalid fields with defaults. */
export function normalizeSettings(raw) {
  const s = raw || {};
  return {
    theme: THEMES.includes(s.theme) ? s.theme : DEFAULT_SETTINGS.theme,
    currency:
      typeof s.currency === 'string' && s.currency.trim() ? s.currency : DEFAULT_SETTINGS.currency,
    notificationsEnabled:
      s.notificationsEnabled === undefined
        ? DEFAULT_SETTINGS.notificationsEnabled
        : !!s.notificationsEnabled,
    defaultReminderMinutes:
      typeof s.defaultReminderMinutes === 'number'
        ? s.defaultReminderMinutes
        : DEFAULT_SETTINGS.defaultReminderMinutes,
    weekStart: typeof s.weekStart === 'number' ? s.weekStart : DEFAULT_SETTINGS.weekStart,
  };
}

export const settingsRef = (uid) => userSub(uid, 'settings').doc('preferences');

export async function getSettings(uid) {
  const snap = await settingsRef(uid).get();
  return normalizeSettings(snap.exists ? snap.data() : {});
}

/** Convert a Firestore Timestamp / date value into an ISO string for JSON responses. */
export function toIso(value) {
  if (value === undefined || value === null) return null;
  if (typeof value === 'string') return value;
  if (typeof value.toDate === 'function') return value.toDate().toISOString();
  if (typeof value === 'number') return new Date(value).toISOString();
  return value;
}

/** Shape a user document for public API responses (never exposes passwordHash or OTP hashes). */
export function mapUser(id, data, settings) {
  return {
    id,
    name: data.name,
    email: data.email,
    emailVerified: !!data.emailVerified,
    createdAt: toIso(data.createdAt),
    updatedAt: toIso(data.updatedAt),
    lastLoginAt: toIso(data.lastLoginAt),
    settings: settings ? normalizeSettings(settings) : null,
  };
}

/** Delete a list of document snapshots in batches (Firestore max 500 writes/batch). */
export async function batchDeleteDocs(docs, batchSize = 400) {
  const db = getDb();
  for (let i = 0; i < docs.length; i += batchSize) {
    const batch = db.batch();
    docs.slice(i, i + batchSize).forEach((d) => batch.delete(d.ref));
    await batch.commit();
  }
}

/** Delete every document in a collection. */
export async function deleteCollection(colRef, batchSize = 400) {
  // eslint-disable-next-line no-constant-condition
  while (true) {
    const snap = await colRef.limit(batchSize).get();
    if (snap.empty) return;
    await batchDeleteDocs(snap.docs, batchSize);
    if (snap.size < batchSize) return;
  }
}

/** Remove every subcollection belonging to a user (Firestore has no cascading delete). */
export async function deleteUserData(uid) {
  const subcollections = [
    'activities',
    'occurrences',
    'categories',
    'expenses',
    'monthlyFinance',
    'meta',
    'settings',
  ];
  for (const name of subcollections) {
    await deleteCollection(userSub(uid, name));
  }
}
