/**
 * Ring buffer in-memory untuk audit transparan metrik kuota D1 (`rows_read` & `rows_written`)
 * serta status `X-Edge-Cache` selama sesi aktif portal.
 * - Murni in-memory (tanpa localStorage, tanpa sessionStorage, tanpa query D1 tambahan).
 * - Menyimpan maksimal 50 entri terbaru.
 * - Wajib dibersihkan saat Logout.
 */

const MAX_AUDIT_ENTRIES = 50;
const ALLOWED_EDGE_CACHE = new Set(['HIT', 'MISS', 'BYPASS']);
const MAX_PATH_LENGTH = 160;

let auditEntries = [];
let nextSequenceId = 1;

function normalizeNonNegativeInt(value) {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) {
    return 0;
  }
  return Math.floor(num);
}

function normalizeEdgeCache(value) {
  if (typeof value !== 'string') {
    return null;
  }
  const normalized = value.trim().toUpperCase();
  return ALLOWED_EDGE_CACHE.has(normalized) ? normalized : null;
}

function sanitizePath(rawPath) {
  if (typeof rawPath !== 'string' || rawPath.trim() === '') {
    return '/';
  }
  const trimmed = rawPath.trim();
  let sanitized = trimmed;
  try {
    const parsed = new URL(trimmed, 'https://local.invalid');
    sanitized = `${parsed.pathname}${parsed.search}`;
  } catch {
    sanitized = trimmed.replace(/^[a-zA-Z][a-zA-Z\d+\-.]*:\/\/[^/]+/, '');
    if (!sanitized.startsWith('/')) {
      sanitized = `/${sanitized}`;
    }
  }
  if (sanitized.length > MAX_PATH_LENGTH) {
    return `${sanitized.slice(0, MAX_PATH_LENGTH - 1)}…`;
  }
  return sanitized;
}

export function recordD1AuditEntry({
  method = 'GET',
  path = '/',
  status = 0,
  d1Reads = 0,
  d1Writes = 0,
  edgeCache = null,
} = {}) {
  const parsedStatus = Number(status);
  const entry = {
    id: nextSequenceId++,
    timestamp: new Date().toISOString(),
    method: String(method || 'GET').toUpperCase(),
    path: sanitizePath(path),
    status: Number.isFinite(parsedStatus) ? Math.floor(parsedStatus) : 0,
    d1Reads: normalizeNonNegativeInt(d1Reads),
    d1Writes: normalizeNonNegativeInt(d1Writes),
    edgeCache: normalizeEdgeCache(edgeCache),
  };

  auditEntries.unshift(entry);
  if (auditEntries.length > MAX_AUDIT_ENTRIES) {
    auditEntries.length = MAX_AUDIT_ENTRIES;
  }
  return { ...entry };
}

export function getD1AuditEntries() {
  return auditEntries.map((entry) => ({ ...entry }));
}

export function getD1AuditSummary() {
  let totalReads = 0;
  let totalWrites = 0;
  let zeroReadCount = 0;
  let edgeHitCount = 0;

  for (const entry of auditEntries) {
    totalReads += entry.d1Reads;
    totalWrites += entry.d1Writes;
    if (entry.d1Reads === 0) {
      zeroReadCount += 1;
    }
    if (entry.edgeCache === 'HIT') {
      edgeHitCount += 1;
    }
  }

  return {
    totalRequests: auditEntries.length,
    totalReads,
    totalWrites,
    zeroReadCount,
    edgeHitCount,
    maxEntries: MAX_AUDIT_ENTRIES,
  };
}

export function clearD1AuditLog() {
  auditEntries = [];
}
