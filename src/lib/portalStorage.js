/**
 * Penyimpanan cache lokal Lab-Safe untuk Portal Akademik LPK Libra.
 * - Mode normal: window.localStorage
 * - Mode komputer lab/bersama: window.sessionStorage
 * - Logout selalu membersihkan seluruh key berawalan `lpklibra_portal_v2_`
 *   dari KEDUA storage agar tidak ada jejak data pada komputer bersama.
 */

export const PORTAL_STORAGE_PREFIX = 'lpklibra_portal_v2_';
const MODE_KEY = `${PORTAL_STORAGE_PREFIX}mode`;
const SESSION_KEY = `${PORTAL_STORAGE_PREFIX}session`;
const CACHE_KEY_PREFIX = `${PORTAL_STORAGE_PREFIX}cache_`;

function getBrowserStorage(type) {
  if (typeof window === 'undefined') {
    return null;
  }
  try {
    return type === 'session' ? window.sessionStorage : window.localStorage;
  } catch {
    return null;
  }
}

function safeGet(storage, key) {
  if (!storage) return null;
  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
}

function safeSet(storage, key, value) {
  if (!storage) return false;
  try {
    storage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

function safeRemove(storage, key) {
  if (!storage) return;
  try {
    storage.removeItem(key);
  } catch {
    // Abaikan error penyimpanan browser privat/penuh
  }
}

function parseJsonSafe(raw) {
  if (typeof raw !== 'string' || raw.length === 0) {
    return null;
  }
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/**
 * Menentukan apakah sesi aktif saat ini memakai mode komputer lab/bersama.
 */
export function isLabStorageActive() {
  const sessionStore = getBrowserStorage('session');
  return safeGet(sessionStore, MODE_KEY) === 'lab';
}

/**
 * Mengembalikan storage aktif berdasarkan flag `isLabComputer` (atau mode tersimpan).
 */
export function getActiveStorage(isLabComputer) {
  if (typeof isLabComputer === 'boolean') {
    return getBrowserStorage(isLabComputer ? 'session' : 'local');
  }
  return getBrowserStorage(isLabStorageActive() ? 'session' : 'local');
}

/**
 * Menyimpan profil sesi ringan pengguna dan menetapkan flag mode storage.
 */
export function setPortalSession(user, isLabComputer = false) {
  const useLab = Boolean(isLabComputer || user?.lab);
  const localStore = getBrowserStorage('local');
  const sessionStore = getBrowserStorage('session');

  if (useLab) {
    safeRemove(localStore, MODE_KEY);
    safeRemove(localStore, SESSION_KEY);
    safeSet(sessionStore, MODE_KEY, 'lab');
    safeSet(
      sessionStore,
      SESSION_KEY,
      JSON.stringify({
        id: user.id,
        login_id: user.login_id,
        role: user.role,
        display_name: user.display_name,
        lab: true,
      })
    );
  } else {
    safeRemove(sessionStore, MODE_KEY);
    safeRemove(sessionStore, SESSION_KEY);
    safeSet(localStore, MODE_KEY, 'normal');
    safeSet(
      localStore,
      SESSION_KEY,
      JSON.stringify({
        id: user.id,
        login_id: user.login_id,
        role: user.role,
        display_name: user.display_name,
        lab: false,
      })
    );
  }
}

/**
 * Membaca profil sesi ringan dari storage aktif (prioritas sessionStorage jika mode lab).
 */
export function readPortalSession() {
  const sessionStore = getBrowserStorage('session');
  const localStore = getBrowserStorage('local');

  const rawSession =
    safeGet(sessionStore, MODE_KEY) === 'lab'
      ? safeGet(sessionStore, SESSION_KEY)
      : safeGet(localStore, SESSION_KEY) ?? safeGet(sessionStore, SESSION_KEY);

  const parsed = parseJsonSafe(rawSession);
  if (!parsed || !parsed.id || !parsed.role) {
    return null;
  }
  return {
    id: String(parsed.id),
    login_id: String(parsed.login_id || ''),
    role: String(parsed.role),
    display_name: String(parsed.display_name || ''),
    lab: Boolean(parsed.lab || safeGet(sessionStore, MODE_KEY) === 'lab'),
  };
}

/**
 * Membaca cache data portal milik `userId` dari storage aktif.
 * Mengembalikan `{ data, last_synced_version, synced_at }` atau `null`.
 */
export function readPortalCache(userId, isLabComputer) {
  if (!userId) return null;
  const storage = getActiveStorage(isLabComputer);
  const parsed = parseJsonSafe(safeGet(storage, `${CACHE_KEY_PREFIX}${userId}`));
  if (!parsed || typeof parsed !== 'object' || !('data' in parsed)) {
    return null;
  }
  const version = Number(parsed.last_synced_version);
  return {
    data: parsed.data,
    last_synced_version: Number.isFinite(version) && version >= 0 ? version : 0,
    synced_at: typeof parsed.synced_at === 'string' ? parsed.synced_at : null,
  };
}

/**
 * Menulis cache data portal milik `userId` ke storage aktif.
 */
export function writePortalCache(userId, payload, isLabComputer) {
  if (!userId || !payload || typeof payload !== 'object') {
    return null;
  }
  const storage = getActiveStorage(isLabComputer);
  const version = Number(payload.last_synced_version);
  const record = {
    data: payload.data,
    last_synced_version: Number.isFinite(version) && version >= 0 ? version : 0,
    synced_at:
      typeof payload.synced_at === 'string' ? payload.synced_at : new Date().toISOString(),
  };
  safeSet(storage, `${CACHE_KEY_PREFIX}${userId}`, JSON.stringify(record));
  return record;
}

/**
 * Menghapus SEMUA key berawalan `lpklibra_portal_v2_` dari localStorage DAN sessionStorage.
 */
export function clearAllPortalCaches() {
  const stores = [getBrowserStorage('local'), getBrowserStorage('session')];
  for (const store of stores) {
    if (!store) continue;
    try {
      const keysToRemove = [];
      for (let i = 0; i < store.length; i += 1) {
        const key = store.key(i);
        if (typeof key === 'string' && key.startsWith(PORTAL_STORAGE_PREFIX)) {
          keysToRemove.push(key);
        }
      }
      for (const key of keysToRemove) {
        store.removeItem(key);
      }
    } catch {
      // Abaikan error jika storage terkunci oleh kebijakan browser
    }
  }
}
