import { WohrxDatabaseState } from '../types/bdc';
import { INITIAL_WOHRX_DB } from './seedData';

const STORAGE_KEY = 'wohrx_bdc_db_v4';
const SESSION_USER_KEY = 'wohrx_bdc_active_user_v4';

/**
 * Capa de datos local desacoplada.
 * Mantiene la misma estructura relacional prevista para Firestore/Backend
 * de modo que migrar a un servicio remoto solo requiere reemplazar loadState/saveState.
 */
export function loadDatabaseState(): WohrxDatabaseState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(INITIAL_WOHRX_DB));
      return INITIAL_WOHRX_DB;
    }
    const parsed = JSON.parse(raw) as WohrxDatabaseState;
    if (
      !parsed ||
      !Array.isArray(parsed.users) ||
      parsed.users.length === 0 ||
      !Array.isArray(parsed.scales) ||
      parsed.scales.length === 0
    ) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(INITIAL_WOHRX_DB));
      return INITIAL_WOHRX_DB;
    }
    return parsed;
  } catch {
    return INITIAL_WOHRX_DB;
  }
}

export function saveDatabaseState(state: WohrxDatabaseState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Silencioso si el almacenamiento está restringido
  }
}

export function resetDatabaseState(): WohrxDatabaseState {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(INITIAL_WOHRX_DB));
  } catch {
    // Ignore
  }
  return INITIAL_WOHRX_DB;
}

export function loadSavedSessionUserId(): string | null {
  try {
    return localStorage.getItem(SESSION_USER_KEY);
  } catch {
    return null;
  }
}

export function saveSessionUserId(userId: string | null): void {
  try {
    if (userId) {
      localStorage.setItem(SESSION_USER_KEY, userId);
    } else {
      localStorage.removeItem(SESSION_USER_KEY);
    }
  } catch {
    // Ignore
  }
}
