import './env.js';
import { initializeApp, getApps, cert, applicationDefault } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

// Use a named app so hot-reload / repeated imports in serverless reuse one instance.
const APP_NAME = 'moneypline';

let firestoreInstance = null;

/**
 * Build a service-account credential object from environment variables.
 * Supports either a single JSON blob (FIREBASE_SERVICE_ACCOUNT) or the
 * individual FIREBASE_PROJECT_ID / FIREBASE_CLIENT_EMAIL / FIREBASE_PRIVATE_KEY vars.
 */
function parseServiceAccount() {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (raw && raw.trim()) {
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new Error('FIREBASE_SERVICE_ACCOUNT is not valid JSON.');
    }
    if (parsed && parsed.private_key) {
      parsed.private_key = String(parsed.private_key).replace(/\\n/g, '\n');
    }
    return parsed;
  }

  const projectId = process.env.FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY;
  if (projectId && clientEmail && privateKey) {
    return {
      projectId,
      clientEmail,
      privateKey: String(privateKey).replace(/\\n/g, '\n'),
    };
  }
  return null;
}

function getApp() {
  const existing = getApps().find((a) => a && a.name === APP_NAME);
  if (existing) return existing;

  const credential = parseServiceAccount();
  if (credential) {
    return initializeApp(
      {
        credential: cert(credential),
        projectId: credential.project_id || credential.projectId,
      },
      APP_NAME
    );
  }

  // Local testing against the Firestore emulator (no credentials required).
  if (process.env.FIRESTORE_EMULATOR_HOST) {
    return initializeApp(
      { projectId: process.env.FIREBASE_PROJECT_ID || 'demo-moneypline' },
      APP_NAME
    );
  }

  // Fallback for environments that provide GOOGLE_APPLICATION_CREDENTIALS.
  if (process.env.GOOGLE_APPLICATION_CREDENTIALS) {
    return initializeApp(
      { credential: applicationDefault() },
      APP_NAME
    );
  }

  throw new Error(
    'Firebase Admin is not configured. Set FIREBASE_SERVICE_ACCOUNT (recommended) or ' +
      'FIREBASE_PROJECT_ID + FIREBASE_CLIENT_EMAIL + FIREBASE_PRIVATE_KEY.'
  );
}

/** Lazily return a singleton Firestore instance. */
export function getDb() {
  if (firestoreInstance) return firestoreInstance;
  const app = getApp();
  firestoreInstance = getFirestore(app);
  firestoreInstance.settings({ ignoreUndefinedProperties: true });
  return firestoreInstance;
}
