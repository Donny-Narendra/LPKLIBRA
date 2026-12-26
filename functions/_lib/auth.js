/**
 * Guard autentikasi & RBAC stateless (0 Read D1) + helper JSON response terstandar.
 * Selalu menyertakan header diagnostic X-D1-Reads dan X-D1-Writes.
 */

import { getSessionTokenFromRequest, verifyJwt } from './jwt.js';

function resolveD1Counts(d1Metrics) {
  if (!d1Metrics) {
    return { reads: 0, writes: 0 };
  }
  if (typeof d1Metrics.getMetrics === 'function') {
    const metrics = d1Metrics.getMetrics();
    return {
      reads: Number(metrics?.reads ?? 0),
      writes: Number(metrics?.writes ?? 0),
    };
  }
  return {
    reads: Number(d1Metrics.reads ?? 0),
    writes: Number(d1Metrics.writes ?? 0),
  };
}

/**
 * Helper response JSON standar dengan default Cache-Control: no-store
 * dan header audit kuota X-D1-Reads / X-D1-Writes.
 */
export function jsonResponse(
  data,
  { status = 200, headers = {}, d1Metrics = null } = {}
) {
  const responseHeaders = new Headers();
  responseHeaders.set('Content-Type', 'application/json; charset=utf-8');
  responseHeaders.set('Cache-Control', 'no-store');
  responseHeaders.set('X-Content-Type-Options', 'nosniff');

  if (headers instanceof Headers) {
    headers.forEach((value, key) => {
      if (key.toLowerCase() === 'set-cookie') {
        responseHeaders.append(key, value);
      } else {
        responseHeaders.set(key, value);
      }
    });
  } else if (headers && typeof headers === 'object') {
    for (const [key, value] of Object.entries(headers)) {
      if (value === undefined || value === null) continue;
      if (key.toLowerCase() === 'set-cookie' && Array.isArray(value)) {
        for (const cookieVal of value) {
          responseHeaders.append('Set-Cookie', String(cookieVal));
        }
      } else {
        responseHeaders.set(key, String(value));
      }
    }
  }

  const { reads, writes } = resolveD1Counts(d1Metrics);
  responseHeaders.set('X-D1-Reads', String(reads));
  responseHeaders.set('X-D1-Writes', String(writes));

  return new Response(JSON.stringify(data), {
    status,
    headers: responseHeaders,
  });
}

/**
 * Error autentikasi/otorisasi terstruktur dengan konversi langsung ke JSON Response (0 Read/Write D1).
 */
export class AuthError extends Error {
  constructor(status, message) {
    super(message);
    this.name = 'AuthError';
    this.status = status;
  }

  toResponse() {
    return jsonResponse(
      { error: this.message },
      { status: this.status, d1Metrics: { reads: 0, writes: 0 } }
    );
  }
}

/**
 * Error eksplisit ketika binding Cloudflare D1 (env.DB) tidak tersedia (fail loudly HTTP 503).
 */
export class DbUnavailableError extends Error {
  constructor(
    message = 'Layanan basis data Cloudflare D1 (env.DB) tidak tersedia. Pastikan binding DB aktif.'
  ) {
    super(message);
    this.name = 'DbUnavailableError';
    this.status = 503;
  }

  toResponse(extraHeaders = {}) {
    return jsonResponse(
      { error: this.message, code: 'D1_UNAVAILABLE' },
      { status: 503, headers: extraHeaders, d1Metrics: { reads: 0, writes: 0 } }
    );
  }
}

/**
 * Memastikan binding Cloudflare D1 (`env.DB`) tersedia sebelum operasi database.
 * Melempar DbUnavailableError (HTTP 503) bila tidak tersedia.
 */
export function requireDb(env) {
  if (!env?.DB || typeof env.DB.prepare !== 'function') {
    throw new DbUnavailableError();
  }
  return env.DB;
}

/**
 * Verifikasi sesi dari cookie HttpOnly `lpk_session` dan peran RBAC.
 * Murni stateless JWT verification — 0 Read D1.
 */
export async function requireAuth(request, env, allowedRoles = []) {
  const jwtSecret = env?.JWT_SECRET;
  if (typeof jwtSecret !== 'string' || jwtSecret.length === 0) {
    throw new AuthError(500, 'Konfigurasi keamanan sesi server belum lengkap.');
  }

  const token = getSessionTokenFromRequest(request);
  if (!token) {
    throw new AuthError(401, 'Sesi tidak ditemukan. Silakan masuk terlebih dahulu.');
  }

  const payload = await verifyJwt(token, jwtSecret);
  if (!payload || typeof payload.sub !== 'string' || typeof payload.role !== 'string') {
    throw new AuthError(401, 'Sesi tidak valid atau telah berakhir. Silakan masuk kembali.');
  }

  if (Array.isArray(allowedRoles) && allowedRoles.length > 0 && !allowedRoles.includes(payload.role)) {
    throw new AuthError(403, 'Anda tidak memiliki izin untuk mengakses fitur ini.');
  }

  return {
    userId: payload.sub,
    role: payload.role,
    displayName: typeof payload.name === 'string' ? payload.name : '',
    loginId: typeof payload.login_id === 'string' ? payload.login_id : '',
    lab: Boolean(payload.lab),
  };
}
