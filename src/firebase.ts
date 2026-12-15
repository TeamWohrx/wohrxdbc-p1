import { initializeApp } from 'firebase/app';
import { doc, getDocFromServer, initializeFirestore } from 'firebase/firestore';

const CUSTOM_DB_STORAGE_KEY = 'wohrx_bdc_firestore_db_id';

export const FIREBASE_PROJECT_ID =
  import.meta.env.VITE_FIREBASE_PROJECT_ID || 'wohrxdbc-p1';

export const DEFAULT_FIRESTORE_DATABASE_ID =
  'ai-studio-wohrxbdc-081562d0-770c-4de4-930f-f029b497d50d';

function resolveDatabaseId(): string {
  const envDb = import.meta.env.VITE_FIREBASE_DATABASE_ID;
  if (envDb && typeof envDb === 'string' && envDb.trim()) {
    return envDb.trim();
  }
  try {
    const saved = window.localStorage.getItem(CUSTOM_DB_STORAGE_KEY);
    if (saved && saved.trim()) {
      return saved.trim();
    }
  } catch {
    // ignore storage restrictions
  }
  return DEFAULT_FIRESTORE_DATABASE_ID;
}

export const ACTIVE_FIRESTORE_DATABASE_ID = resolveDatabaseId();

export function setCustomFirestoreDatabaseId(dbId: string): void {
  const clean = dbId.trim();
  try {
    if (!clean || clean === DEFAULT_FIRESTORE_DATABASE_ID) {
      window.localStorage.removeItem(CUSTOM_DB_STORAGE_KEY);
    } else {
      window.localStorage.setItem(CUSTOM_DB_STORAGE_KEY, clean);
    }
  } catch {
    // ignore storage restrictions
  }
  window.location.reload();
}

const firebaseConfig = {
  apiKey:
    import.meta.env.VITE_FIREBASE_API_KEY ||
    'AIzaSyBDzDDuI2IOm5zZ1MvIpfxAYOedJiwMpr8',
  authDomain:
    import.meta.env.VITE_FIREBASE_AUTH_DOMAIN ||
    'wohrxdbc-p1.firebaseapp.com',
  projectId: FIREBASE_PROJECT_ID,
  storageBucket:
    import.meta.env.VITE_FIREBASE_STORAGE_BUCKET ||
    'wohrxdbc-p1.firebasestorage.app',
  messagingSenderId:
    import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '909873208766',
  appId:
    import.meta.env.VITE_FIREBASE_APP_ID ||
    '1:909873208766:web:664a6e026eae7c71a52def',
};

export const app = initializeApp(firebaseConfig);
export const db = initializeFirestore(
  app,
  { experimentalAutoDetectLongPolling: true },
  ACTIVE_FIRESTORE_DATABASE_ID
);

async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes('the client is offline')
    ) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  projectId: string;
  databaseId: string;
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    projectId: FIREBASE_PROJECT_ID,
    databaseId: ACTIVE_FIRESTORE_DATABASE_ID,
  };
  throw new Error(JSON.stringify(errInfo));
}

export type FirestoreDiagnosticResult =
  | { status: 'ok' }
  | { status: 'missing_database'; detail: string }
  | { status: 'permission_denied'; detail: string }
  | { status: 'network_error'; detail: string };

/**
 * Verificación rápida por REST para distinguir entre:
 * - Base de datos Firestore no creada (404 "does not exist")
 * - Reglas de seguridad pendientes de publicar (403)
 * - Base lista (200 o 404 de documento "system/bootstrap" aún no creado)
 */
export async function diagnoseFirestoreDatabase(): Promise<FirestoreDiagnosticResult> {
  const encodedDb = encodeURIComponent(ACTIVE_FIRESTORE_DATABASE_ID);
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    FIREBASE_PROJECT_ID
  )}/databases/${encodedDb}/documents/system/bootstrap`;

  try {
    const res = await fetch(url, { method: 'GET' });
    if (res.ok) {
      return { status: 'ok' };
    }
    const text = await res.text();
    const lower = text.toLowerCase();

    if (res.status === 404 && lower.includes('does not exist')) {
      return {
        status: 'missing_database',
        detail: `La base de datos "${ACTIVE_FIRESTORE_DATABASE_ID}" todavía no existe en el proyecto ${FIREBASE_PROJECT_ID}.`,
      };
    }

    if (
      res.status === 403 ||
      lower.includes('permission_denied') ||
      lower.includes('missing or insufficient permissions')
    ) {
      return {
        status: 'permission_denied',
        detail: `Firestore respondió permiso denegado en ${FIREBASE_PROJECT_ID} (${ACTIVE_FIRESTORE_DATABASE_ID}). Publicá firestore.rules en Firebase Console.`,
      };
    }

    // 404 de documento "system/bootstrap" significa que la base SÍ existe pero falta bootstrap
    return { status: 'ok' };
  } catch {
    return {
      status: 'network_error',
      detail: 'No se pudo contactar con Firestore. Verificá tu conexión a internet.',
    };
  }
}
