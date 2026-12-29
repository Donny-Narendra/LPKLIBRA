/**
 * Wrapper fetch standar untuk Portal Akademik LPK Libra.
 * - Mengirim cookie HttpOnly secara otomatis (`credentials: 'include'`).
 * - Mem-parse JSON secara aman.
 * - Mengekstrak header diagnostic `x-d1-reads`, `x-d1-writes`, dan `x-edge-cache`.
 * - Mencatat setiap permintaan ke ring buffer memori `d1AuditLog` (0 Read D1 tambahan).
 */

import { recordD1AuditEntry } from './d1AuditLog';
import { clearAllPortalCaches } from './portalStorage';

const ALLOWED_EDGE_CACHE = new Set(['HIT', 'MISS', 'BYPASS']);

function parseMetricHeader(headers, name) {
  if (!headers || typeof headers.get !== 'function') {
    return null;
  }
  const raw = headers.get(name);
  if (raw === null || raw === '') {
    return null;
  }
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

function parseEdgeCacheHeader(headers) {
  if (!headers || typeof headers.get !== 'function') {
    return null;
  }
  const raw = headers.get('x-edge-cache');
  if (typeof raw !== 'string' || raw.trim() === '') {
    return null;
  }
  const normalized = raw.trim().toUpperCase();
  return ALLOWED_EDGE_CACHE.has(normalized) ? normalized : null;
}

function safeRecordAudit(payload) {
  try {
    recordD1AuditEntry(payload);
  } catch {
    // Jangan ganggu alur API utama jika pencatatan diagnostik gagal.
  }
}

export async function portalRequest(url, options = {}) {
  const { body, headers: customHeaders, method = 'GET', ...rest } = options;
  const headers = new Headers(customHeaders || {});
  headers.set('Accept', 'application/json');

  let serializedBody = body;
  if (body !== undefined && body !== null && typeof body !== 'string' && !(body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
    serializedBody = JSON.stringify(body);
  }

  const normalizedMethod = String(method || 'GET').toUpperCase();

  try {
    const response = await fetch(url, {
      method: normalizedMethod,
      credentials: 'include',
      headers,
      body: serializedBody,
      ...rest,
    });

    const d1Reads = parseMetricHeader(response.headers, 'x-d1-reads') ?? 0;
    const d1Writes = parseMetricHeader(response.headers, 'x-d1-writes') ?? 0;
    const edgeCache = parseEdgeCacheHeader(response.headers);

    safeRecordAudit({
      method: normalizedMethod,
      path: url,
      status: response.status,
      d1Reads,
      d1Writes,
      edgeCache,
    });

    let data = null;
    let jsonParseFailed = false;
    const contentType = (response.headers.get('content-type') || '').toLowerCase();
    const text = await response.text();
    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        data = null;
        jsonParseFailed = true;
      }
    }

    if (!response.ok) {
      // Saat endpoint portal mengembalikan HTTP 401 (sesi kedaluwarsa/tidak sah),
      // bersihkan seluruh cache & metadata tampilan lokal agar Navbar ikut sinkron.
      if (
        response.status === 401 &&
        !String(url).includes('/api/auth/login') &&
        !String(url).includes('/api/parent/') &&
        data?.code !== 'INVALID_ADMIN_PASSWORD'
      ) {
        clearAllPortalCaches();
      }
      return {
        ok: false,
        status: response.status,
        data,
        error:
          (data && typeof data.error === 'string' && data.error) ||
          `Permintaan gagal diproses oleh server (HTTP ${response.status}).`,
        d1Reads,
        d1Writes,
        edgeCache,
      };
    }

    // Fail loudly: cegah respons non-JSON (mis. fallback HTML dari Vite dev server tanpa Wrangler)
    // dianggap sebagai sukses palsu.
    const isJsonContentType = contentType.includes('application/json');
    if (jsonParseFailed || (text && !isJsonContentType)) {
      return {
        ok: false,
        status: 503,
        data: null,
        error:
          'Server API tidak mengembalikan JSON yang valid (HTTP 503). Pastikan aplikasi dijalankan melalui Cloudflare Pages / Wrangler dengan binding D1 aktif.',
        d1Reads: 0,
        d1Writes: 0,
        edgeCache: null,
      };
    }

    return {
      ok: true,
      status: response.status,
      data,
      error: null,
      d1Reads,
      d1Writes,
      edgeCache,
    };
  } catch {
    safeRecordAudit({
      method: normalizedMethod,
      path: url,
      status: 0,
      d1Reads: 0,
      d1Writes: 0,
      edgeCache: null,
    });
    return {
      ok: false,
      status: 0,
      data: null,
      error: 'Tidak dapat terhubung ke server. Periksa koneksi internet Anda.',
      d1Reads: 0,
      d1Writes: 0,
      edgeCache: null,
    };
  }
}

export function portalGet(url, options = {}) {
  return portalRequest(url, { ...options, method: 'GET' });
}

export function portalPost(url, body, options = {}) {
  return portalRequest(url, { ...options, method: 'POST', body });
}

export function portalPatch(url, body, options = {}) {
  return portalRequest(url, { ...options, method: 'PATCH', body });
}

export function portalPut(url, body, options = {}) {
  return portalRequest(url, { ...options, method: 'PUT', body });
}

export function portalDelete(url, options = {}) {
  return portalRequest(url, { ...options, method: 'DELETE' });
}
