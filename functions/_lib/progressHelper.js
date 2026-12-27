/**
 * Helper Server Pemantauan KPI & Progres Siswa LPK Libra.
 * - Sesi JWT stateless khusus Orang Tua (`libra_parent_session`) — 0 Read D1.
 * - Rate limit percobaan PIN gagal di Cloudflare Edge Cache (maks. 5 gagal / 15 menit, 0 Write D1).
 * - Penanda Versi Edge (`progress:ver:<student_id>`) + Edge Cache terisolasi peran (`parent` vs `student`).
 * - Sanitasi & isolasi ketat kolom `pembayaran_json` dan `parent_pin_hash`.
 */

import { AuthError } from './auth.js';
import { getEdgeJsonCache, putEdgeJsonCache, deleteEdgeJsonCache } from './edgeCache.js';
import { getEdgeVersion, setEdgeVersion } from './edgeVersion.js';
import { isSecureRequest, parseCookies, signJwt, verifyJwt } from './jwt.js';
import {
  createEmptyPembayaran,
  formatStudentCode,
} from '../../src/lib/progressSchema.js';

export const PARENT_COOKIE_NAME = 'libra_parent_session';
export const PARENT_SESSION_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 hari

const RATE_LIMIT_NAMESPACE = 'parent_pin_ratelimit';
const RATE_LIMIT_MAX_FAILURES = 5;
const RATE_LIMIT_WINDOW_SECONDS = 15 * 60; // 15 menit

const PROGRESS_EDGE_DATA_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 hari (versioned key: v<row_version>)

export function getParentTokenFromRequest(request) {
  const cookieHeader = request?.headers?.get('Cookie') ?? '';
  const cookies = parseCookies(cookieHeader);
  return cookies[PARENT_COOKIE_NAME] || null;
}

export function buildParentSessionCookie(token, { isSecure = true } = {}) {
  const parts = [
    `${PARENT_COOKIE_NAME}=${token}`,
    'HttpOnly',
    'Path=/',
    'SameSite=Lax',
    `Max-Age=${PARENT_SESSION_TTL_SECONDS}`,
  ];
  if (isSecure) {
    parts.push('Secure');
  }
  return parts.join('; ');
}

export function buildClearParentSessionCookie({ isSecure = true } = {}) {
  const parts = [
    `${PARENT_COOKIE_NAME}=`,
    'HttpOnly',
    'Path=/',
    'SameSite=Lax',
    'Max-Age=0',
  ];
  if (isSecure) {
    parts.push('Secure');
  }
  return parts.join('; ');
}

export async function signParentSessionJwt(
  { studentId, displayName },
  secret
) {
  return signJwt(
    {
      role: 'orang_tua',
      student_id: studentId,
      display_name: displayName || '',
    },
    secret,
    PARENT_SESSION_TTL_SECONDS
  );
}

/**
 * Verifikasi cookie `libra_parent_session` secara stateless (0 Read D1).
 */
export async function requireParentAuth(request, env) {
  const jwtSecret = env?.JWT_SECRET;
  if (typeof jwtSecret !== 'string' || jwtSecret.length === 0) {
    throw new AuthError(500, 'Konfigurasi keamanan sesi server belum lengkap.');
  }

  const token = getParentTokenFromRequest(request);
  if (!token) {
    throw new AuthError(401, 'Sesi pantau orang tua tidak ditemukan. Silakan masuk terlebih dahulu.');
  }

  const payload = await verifyJwt(token, jwtSecret);
  if (
    !payload ||
    payload.role !== 'orang_tua' ||
    typeof payload.student_id !== 'string' ||
    payload.student_id.length === 0
  ) {
    throw new AuthError(401, 'Sesi pantau orang tua tidak valid atau telah berakhir.');
  }

  return {
    role: 'orang_tua',
    studentId: payload.student_id,
    displayName: typeof payload.display_name === 'string' ? payload.display_name : '',
  };
}

export function getClientIp(request) {
  const cfIp = request.headers.get('CF-Connecting-IP');
  if (cfIp && cfIp.trim()) return cfIp.trim();
  const xff = request.headers.get('X-Forwarded-For');
  if (xff && xff.trim()) return xff.split(',')[0].trim();
  return 'local-client';
}

function buildRateLimitKey(ip, studentId) {
  return `${ip}::${studentId}`;
}

/**
 * Cek apakah kombinasi IP + student_id sedang dibatasi karena >= 5 percobaan PIN gagal dalam 15 menit.
 * 0 Read D1, 0 Write D1 (Cloudflare Edge Cache).
 */
export async function checkParentPinRateLimit(request, studentId) {
  const ip = getClientIp(request);
  const key = buildRateLimitKey(ip, studentId);
  const entry = await getEdgeJsonCache(RATE_LIMIT_NAMESPACE, key);
  const now = Date.now();
  if (!entry || !entry.data) {
    return { blocked: false, failures: 0, retryAfterSeconds: 0 };
  }
  const { count = 0, resetAt = 0 } = entry.data;
  if (now >= resetAt) {
    await deleteEdgeJsonCache(RATE_LIMIT_NAMESPACE, key);
    return { blocked: false, failures: 0, retryAfterSeconds: 0 };
  }
  if (count >= RATE_LIMIT_MAX_FAILURES) {
    return {
      blocked: true,
      failures: count,
      retryAfterSeconds: Math.max(1, Math.ceil((resetAt - now) / 1000)),
    };
  }
  return { blocked: false, failures: count, retryAfterSeconds: 0 };
}

export async function recordParentPinFailure(request, studentId) {
  const ip = getClientIp(request);
  const key = buildRateLimitKey(ip, studentId);
  const now = Date.now();
  const existing = await getEdgeJsonCache(RATE_LIMIT_NAMESPACE, key);

  let nextCount = 1;
  let resetAt = now + RATE_LIMIT_WINDOW_SECONDS * 1000;

  if (existing && existing.data && now < Number(existing.data.resetAt || 0)) {
    nextCount = Number(existing.data.count || 0) + 1;
    resetAt = Number(existing.data.resetAt);
  }

  const remainingSeconds = Math.max(1, Math.ceil((resetAt - now) / 1000));
  await putEdgeJsonCache(
    RATE_LIMIT_NAMESPACE,
    key,
    { count: nextCount, resetAt },
    { ttlSeconds: remainingSeconds }
  );

  return {
    failures: nextCount,
    blocked: nextCount >= RATE_LIMIT_MAX_FAILURES,
    retryAfterSeconds: remainingSeconds,
  };
}

export async function clearParentPinFailures(request, studentId) {
  const ip = getClientIp(request);
  const key = buildRateLimitKey(ip, studentId);
  await deleteEdgeJsonCache(RATE_LIMIT_NAMESPACE, key);
}

/**
 * Penanda Versi Edge khusus progres siswa: `progress:ver:<student_id>`.
 */
export async function getProgressEdgeVersion(studentId) {
  return getEdgeVersion('progress:ver', studentId);
}

export async function setProgressEdgeVersion(studentId, rowVersion) {
  return setEdgeVersion('progress:ver', studentId, rowVersion);
}

/**
 * Edge Cache data progres terisolasi peran:
 * - kamar `parent`: `progress:data:parent:<student_id>:v<row_version>` (5 pilar termasuk pembayaran)
 * - kamar `student`: `progress:data:student:<student_id>:v<row_version>` (4 pilar akademik tanpa pembayaran)
 */
export async function getProgressRoleEdgeCache(chamber, studentId, rowVersion) {
  if (chamber !== 'parent' && chamber !== 'student') {
    throw new Error('Kamar Edge Cache progres tidak valid.');
  }
  const key = `${studentId}:v${rowVersion}`;
  return getEdgeJsonCache(`progress:data:${chamber}`, key);
}

export async function putProgressRoleEdgeCache(chamber, studentId, rowVersion, payload) {
  if (chamber !== 'parent' && chamber !== 'student') {
    throw new Error('Kamar Edge Cache progres tidak valid.');
  }
  const key = `${studentId}:v${rowVersion}`;
  return putEdgeJsonCache(`progress:data:${chamber}`, key, payload, {
    ttlSeconds: PROGRESS_EDGE_DATA_TTL_SECONDS,
  });
}

function safeJsonParse(raw, fallback) {
  if (typeof raw !== 'string' || raw.trim().length === 0) {
    return fallback;
  }
  try {
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

/**
 * Bangun objek respons progres yang disanitasi ketat sesuai peran.
 * - `parent_pin_hash` TIDAK PERNAH dikembalikan ke respons mana pun.
 * - `pembayaran` HANYA dikembalikan kepada `admin` dan `orang_tua`.
 */
export function buildProgressPayloadForRole(studentInfo, progressRow, role) {
  const includePayment = role === 'admin' || role === 'orang_tua';

  const absensi = safeJsonParse(progressRow?.absensi_json, []);
  const materi = safeJsonParse(progressRow?.materi_json, []);
  const tugasTes = safeJsonParse(progressRow?.tugas_tes_json, []);
  const alumniTasks = safeJsonParse(progressRow?.alumni_tasks_json, []);
  const mentorNote = typeof progressRow?.mentor_note === 'string' ? progressRow.mentor_note : '';

  const payload = {
    student: {
      id: studentInfo.id,
      student_code: formatStudentCode(studentInfo.id),
      display_name: studentInfo.display_name || '',
      is_active: Number(studentInfo.is_active ?? 1),
    },
    absensi: Array.isArray(absensi) ? absensi : [],
    materi: Array.isArray(materi) ? materi : [],
    tugas_tes: Array.isArray(tugasTes) ? tugasTes : [],
    alumni_tasks: Array.isArray(alumniTasks) ? alumniTasks : [],
    mentor_note: mentorNote,
    row_version: Number(progressRow?.row_version ?? 0),
    updated_at: progressRow?.updated_at ?? null,
    updated_by: progressRow?.updated_by ?? null,
  };

  if (includePayment) {
    const rawPay = safeJsonParse(progressRow?.pembayaran_json, null);
    payload.pembayaran =
      rawPay && typeof rawPay === 'object' && !Array.isArray(rawPay)
        ? {
            total_biaya: Number(rawPay.total_biaya ?? 0),
            jatuh_tempo: rawPay.jatuh_tempo ?? null,
            riwayat: Array.isArray(rawPay.riwayat) ? rawPay.riwayat : [],
          }
        : createEmptyPembayaran();
  }

  if (role === 'admin') {
    payload.has_parent_pin = Boolean(
      typeof progressRow?.parent_pin_hash === 'string' &&
        progressRow.parent_pin_hash.trim().length > 0
    );
  }

  return payload;
}

export { isSecureRequest };
