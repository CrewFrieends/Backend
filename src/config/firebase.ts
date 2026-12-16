import admin from 'firebase-admin';
import { getAuth, type Auth } from 'firebase-admin/auth';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import { env } from './env';

let initialized = false;
let initError: string | null = null;

function parseServiceAccount(): admin.ServiceAccount | null {
  if (env.FIREBASE_SERVICE_ACCOUNT_JSON) {
    const raw = env.FIREBASE_SERVICE_ACCOUNT_JSON.trim();
    const decoded = raw.startsWith('{')
      ? raw
      : Buffer.from(raw, 'base64').toString('utf8');
    const json = JSON.parse(decoded) as {
      project_id?: string;
      client_email?: string;
      private_key?: string;
    };
    if (!json.project_id || !json.client_email || !json.private_key) {
      throw new Error('FIREBASE_SERVICE_ACCOUNT_JSON missing required fields.');
    }
    return {
      projectId: json.project_id,
      clientEmail: json.client_email,
      privateKey: json.private_key.replace(/\\n/g, '\n'),
    };
  }

  if (env.FIREBASE_PROJECT_ID && env.FIREBASE_CLIENT_EMAIL && env.FIREBASE_PRIVATE_KEY) {
    return {
      projectId: env.FIREBASE_PROJECT_ID,
      clientEmail: env.FIREBASE_CLIENT_EMAIL,
      privateKey: env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n'),
    };
  }

  return null;
}

export function initFirebaseAdmin(): boolean {
  if (initialized) return true;
  if (admin.apps.length > 0) {
    initialized = true;
    return true;
  }

  try {
    const serviceAccount = parseServiceAccount();
    if (!serviceAccount) {
      initError =
        'Credenciales de Firebase Admin no configuradas (define FIREBASE_SERVICE_ACCOUNT_JSON o FIREBASE_PROJECT_ID/CLIENT_EMAIL/PRIVATE_KEY).';
      return false;
    }

    admin.initializeApp({
      credential: admin.credential.cert(serviceAccount),
      projectId: serviceAccount.projectId,
    });
    initialized = true;
    initError = null;
    return true;
  } catch (err) {
    initError = err instanceof Error ? err.message : 'Error inicializando Firebase Admin.';
    return false;
  }
}

export function isFirebaseConfigured(): boolean {
  return initFirebaseAdmin();
}

export function getFirebaseInitError(): string | null {
  if (!initialized) initFirebaseAdmin();
  return initError;
}

export function getFirebaseAuth(): Auth {
  if (!initFirebaseAdmin()) {
    throw new Error(initError || 'Firebase Admin Auth no está configurado.');
  }
  return getAuth();
}

export function getFirestoreDb(): Firestore {
  if (!initFirebaseAdmin()) {
    throw new Error(initError || 'Firebase Admin Firestore no está configurado.');
  }
  return getFirestore();
}
