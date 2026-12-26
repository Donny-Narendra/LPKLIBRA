/**
 * Deteksi & pembersihan data user lama/mock yang tersisa di window.localStorage
 * untuk migrasi satu kali ke tabel `users` di Cloudflare D1.
 *
 * - Mengabaikan seluruh key resmi read-cache portal (`lpklibra_portal_v2_*`).
 * - Tidak pernah menulis data user ke localStorage; hanya membaca untuk migrasi
 *   dan menghapus key lama setelah D1 mengonfirmasi sukses.
 */

import { PORTAL_STORAGE_PREFIX } from './portalStorage';

const KNOWN_LEGACY_USER_KEYS = new Set([
  'lpklibra_users',
  'lpklibra_mock_users',
  'lpklibra_local_users',
  'lpk_users',
  'lpk_mock_users',
  'mock_users',
  'local_users',
  'users',
]);

function extractUserCandidate(entry) {
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
    return null;
  }

  const loginId =
    typeof entry.login_id === 'string'
      ? entry.login_id.trim()
      : typeof entry.email === 'string'
        ? entry.email.trim()
        : typeof entry.username === 'string'
          ? entry.username.trim()
          : '';

  const displayName =
    typeof entry.display_name === 'string'
      ? entry.display_name.trim()
      : typeof entry.name === 'string'
        ? entry.name.trim()
        : typeof entry.nama === 'string'
          ? entry.nama.trim()
          : '';

  const password = typeof entry.password === 'string' ? entry.password : '';
  const role =
    typeof entry.role === 'string' && ['admin', 'instruktur', 'siswa'].includes(entry.role.trim().toLowerCase())
      ? entry.role.trim().toLowerCase()
      : 'siswa';

  const rawContact =
    entry.contact ?? entry.whatsapp ?? entry.phone ?? entry.wa ?? '';
  const contact = rawContact !== null && rawContact !== undefined ? String(rawContact).trim() : '';

  if (!loginId || !displayName) {
    return null;
  }

  return {
    login_id: loginId,
    display_name: displayName,
    role,
    password,
    contact,
    is_active: entry.is_active === 0 || entry.is_active === false ? 0 : 1,
  };
}

function parseCandidateArray(rawValue) {
  if (typeof rawValue !== 'string' || rawValue.trim() === '') {
    return [];
  }
  try {
    const parsed = JSON.parse(rawValue);
    if (Array.isArray(parsed)) {
      return parsed;
    }
    if (parsed && typeof parsed === 'object' && Array.isArray(parsed.users)) {
      return parsed.users;
    }
    return [];
  } catch {
    return [];
  }
}

/**
 * Memindai window.localStorage untuk mendeteksi sisa data user mock/lokal.
 * Mengembalikan `{ keys: string[], users: Array<object> }`.
 */
export function detectLegacyLocalUsers() {
  if (typeof window === 'undefined') {
    return { keys: [], users: [] };
  }

  let storage;
  try {
    storage = window.localStorage;
  } catch {
    return { keys: [], users: [] };
  }

  if (!storage) {
    return { keys: [], users: [] };
  }

  const detectedKeys = [];
  const extractedUsers = [];
  const seenLoginIds = new Set();

  for (let i = 0; i < storage.length; i += 1) {
    const key = storage.key(i);
    if (!key || key.startsWith(PORTAL_STORAGE_PREFIX)) {
      continue;
    }

    const lowerKey = key.toLowerCase();
    const isKnownKey =
      KNOWN_LEGACY_USER_KEYS.has(lowerKey) ||
      (lowerKey.includes('user') && (lowerKey.includes('mock') || lowerKey.includes('lpk') || lowerKey.includes('local')));

    if (!isKnownKey) {
      continue;
    }

    let rawValue = null;
    try {
      rawValue = storage.getItem(key);
    } catch {
      continue;
    }

    const rawItems = parseCandidateArray(rawValue);
    const validForKey = [];
    for (const item of rawItems) {
      const candidate = extractUserCandidate(item);
      if (!candidate) continue;
      validForKey.push(candidate);
      const dedupKey = candidate.login_id.toLowerCase();
      if (!seenLoginIds.has(dedupKey)) {
        seenLoginIds.add(dedupKey);
        extractedUsers.push(candidate);
      }
    }

    if (validForKey.length > 0) {
      detectedKeys.push(key);
    }
  }

  return { keys: detectedKeys, users: extractedUsers };
}

/**
 * Menghapus kunci mock/user lama dari window.localStorage setelah D1 mengonfirmasi migrasi sukses.
 */
export function removeLegacyLocalUserKeys(keys) {
  if (typeof window === 'undefined' || !Array.isArray(keys)) {
    return;
  }
  try {
    for (const key of keys) {
      if (typeof key === 'string' && key && !key.startsWith(PORTAL_STORAGE_PREFIX)) {
        window.localStorage.removeItem(key);
      }
    }
  } catch {
    // Abaikan jika browser memblokir akses storage
  }
}
