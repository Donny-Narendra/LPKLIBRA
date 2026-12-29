/**
 * Helper profil pengguna & rate-limit Edge Cache untuk pemulihan akun.
 * - Validasi ketat avatar_url (hanya kosong atau https://res.cloudinary.com/...).
 * - Kompatibilitas mundur dekripsi/enkripsi kontak (string WA lama atau JSON { whatsapp, address }).
 * - Rate limit Edge Cache berbasis IP + login_id (0 transaksi D1 saat limit tercapai).
 */

import { decryptContact } from './crypto.js';
import {
  deleteEdgeJsonCache,
  getEdgeJsonCache,
  putEdgeJsonCache,
} from './edgeCache.js';

export const ALLOWED_PROFILE_ROLES = ['admin', 'instruktur', 'siswa'];
export const MIN_PASSWORD_LENGTH = 8;
export const MAX_AVATAR_URL_LENGTH = 500;
export const RECOVERY_RATE_LIMIT_MAX = 5;
export const RECOVERY_RATE_LIMIT_TTL_SECONDS = 15 * 60; // 15 menit

const CLOUDINARY_HOST = 'res.cloudinary.com';
const CLOUDINARY_UPLOAD_PATH = '/image/upload/';

/**
 * Validasi avatar_url: hanya boleh kosong atau URL HTTPS valid ke res.cloudinary.com.
 * Menolak tegas data:, javascript:, http:, host lain, atau karakter kontrol.
 */
export function validateAvatarUrl(rawUrl) {
  if (rawUrl === null || rawUrl === undefined) {
    return { valid: true, value: '' };
  }
  if (typeof rawUrl !== 'string') {
    return { valid: false, error: 'URL foto profil harus berupa teks.' };
  }
  const trimmed = rawUrl.trim();
  if (trimmed.length === 0) {
    return { valid: true, value: '' };
  }
  if (trimmed.length > MAX_AVATAR_URL_LENGTH) {
    return {
      valid: false,
      error: `URL foto profil maksimal ${MAX_AVATAR_URL_LENGTH} karakter.`,
    };
  }
  if (/[\u0000-\u001f\u007f]/.test(trimmed)) {
    return { valid: false, error: 'URL foto profil mengandung karakter tidak valid.' };
  }

  const lower = trimmed.toLowerCase();
  if (lower.startsWith('data:') || lower.startsWith('javascript:') || lower.startsWith('vbscript:')) {
    return {
      valid: false,
      error: 'URL foto profil tidak valid. Unggah gambar melalui Cloudinary (bukan data:/base64).',
    };
  }

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, error: 'Format URL foto profil tidak valid.' };
  }

  if (parsed.protocol !== 'https:') {
    return {
      valid: false,
      error: 'URL foto profil wajib menggunakan protokol HTTPS (https://res.cloudinary.com/...).',
    };
  }

  if (parsed.hostname.toLowerCase() !== CLOUDINARY_HOST) {
    return {
      valid: false,
      error: 'URL foto profil wajib berasal dari https://res.cloudinary.com/.',
    };
  }

  if (!parsed.pathname.includes(CLOUDINARY_UPLOAD_PATH)) {
    return {
      valid: false,
      error: 'Path URL Cloudinary foto profil tidak valid.',
    };
  }

  return { valid: true, value: parsed.toString() };
}

/**
 * Parse payload kontak hasil dekripsi AES-GCM-256.
 * Mendukung format lama (string nomor WA langsung) maupun format JSON { whatsapp, address }.
 */
export function parseDecryptedContact(rawDecrypted) {
  if (typeof rawDecrypted !== 'string' || rawDecrypted.trim().length === 0) {
    return { whatsapp: '', address: '' };
  }
  const trimmed = rawDecrypted.trim();
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const whatsapp =
          typeof parsed.whatsapp === 'string'
            ? parsed.whatsapp.trim()
            : typeof parsed.wa === 'string'
              ? parsed.wa.trim()
              : '';
        const address =
          typeof parsed.address === 'string' ? parsed.address.trim() : '';
        return { whatsapp, address };
      }
    } catch {
      // Jatuhkan ke fallback string mentah
    }
  }
  return { whatsapp: trimmed, address: '' };
}

/**
 * Dekripsi contact_encrypted secara aman menjadi { whatsapp, address }.
 */
export async function decryptUserContactFields(contactEncrypted, encKeyB64) {
  if (
    !contactEncrypted ||
    typeof encKeyB64 !== 'string' ||
    encKeyB64.trim().length === 0
  ) {
    return { whatsapp: '', address: '' };
  }
  try {
    const plaintext = await decryptContact(contactEncrypted, encKeyB64);
    return parseDecryptedContact(plaintext);
  } catch {
    return { whatsapp: '', address: '' };
  }
}

/**
 * Serialisasi { whatsapp, address } menjadi string untuk dienkripsi (atau null bila keduanya kosong).
 */
export function serializeContactFields({ whatsapp = '', address = '' }) {
  const cleanWa = String(whatsapp || '').trim();
  const cleanAddress = String(address || '').trim();
  if (!cleanWa && !cleanAddress) {
    return null;
  }
  if (!cleanAddress) {
    // Jika hanya nomor WA yang terisi, simpan sebagai string polos agar tampilan Admin tetap ringkas.
    return cleanWa;
  }
  return JSON.stringify({
    whatsapp: cleanWa,
    address: cleanAddress,
  });
}

/**
 * Ambil IP klien dari header Cloudflare / proxy untuk kunci rate-limit Edge Cache.
 */
export function getClientIp(request) {
  const cfIp = request.headers.get('CF-Connecting-IP');
  if (cfIp && cfIp.trim()) return cfIp.trim();
  const forwarded = request.headers.get('X-Forwarded-For');
  if (forwarded && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return '127.0.0.1';
}

export function buildRecoveryRateKey(request, loginId) {
  const ip = getClientIp(request);
  const normLogin = String(loginId || '').trim().toLowerCase();
  return `${ip}::${normLogin}`;
}

export async function getRecoveryRateState(namespace, key) {
  const cached = await getEdgeJsonCache(namespace, key);
  if (!cached || !cached.data || typeof cached.data !== 'object') {
    return { count: 0, resetAt: Date.now() + RECOVERY_RATE_LIMIT_TTL_SECONDS * 1000 };
  }
  const count = Number(cached.data.count);
  const resetAt = Number(cached.data.resetAt);
  if (!Number.isFinite(count) || count <= 0) {
    return { count: 0, resetAt: Date.now() + RECOVERY_RATE_LIMIT_TTL_SECONDS * 1000 };
  }
  if (Number.isFinite(resetAt) && Date.now() >= resetAt) {
    await deleteEdgeJsonCache(namespace, key);
    return { count: 0, resetAt: Date.now() + RECOVERY_RATE_LIMIT_TTL_SECONDS * 1000 };
  }
  return {
    count,
    resetAt: Number.isFinite(resetAt)
      ? resetAt
      : Date.now() + RECOVERY_RATE_LIMIT_TTL_SECONDS * 1000,
  };
}

export async function incrementRecoveryRateState(namespace, key, prevState = null) {
  const current = prevState || (await getRecoveryRateState(namespace, key));
  const nextCount = current.count + 1;
  const remainingSec = Math.max(
    1,
    Math.ceil((current.resetAt - Date.now()) / 1000)
  );
  await putEdgeJsonCache(
    namespace,
    key,
    { count: nextCount, resetAt: current.resetAt },
    { ttlSeconds: remainingSec }
  );
  return { count: nextCount, resetAt: current.resetAt, retryAfterSeconds: remainingSec };
}

export async function clearRecoveryRateState(namespace, key) {
  await deleteEdgeJsonCache(namespace, key);
}
