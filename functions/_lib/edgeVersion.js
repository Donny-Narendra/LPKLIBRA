/**
 * Mesin Penanda Versi Cloudflare Edge (Opsi B — 0 Read D1 saat reload tanpa perubahan).
 * Menggunakan Cloudflare `caches.default` dengan synthetic key URL + fallback in-memory
 * `globalThis.__LPK_EDGE_VERSION_FALLBACK__` (Map) untuk determinisme di local dev.
 */

const EDGE_VERSION_BASE_URL = 'https://edge-version.lpklibra.internal/v1';

function getFallbackStore() {
  if (!(globalThis.__LPK_EDGE_VERSION_FALLBACK__ instanceof Map)) {
    globalThis.__LPK_EDGE_VERSION_FALLBACK__ = new Map();
  }
  return globalThis.__LPK_EDGE_VERSION_FALLBACK__;
}

function getEdgeCache() {
  if (typeof caches !== 'undefined' && caches && caches.default) {
    return caches.default;
  }
  return null;
}

export function buildEdgeVersionKey(scopeType, scopeId) {
  if (typeof scopeType !== 'string' || scopeType.trim().length === 0) {
    throw new Error('scopeType wajib diisi untuk Penanda Versi Edge.');
  }
  if (scopeId === null || scopeId === undefined || String(scopeId).trim().length === 0) {
    throw new Error('scopeId wajib diisi untuk Penanda Versi Edge.');
  }
  return `${EDGE_VERSION_BASE_URL}/${encodeURIComponent(scopeType.trim())}/${encodeURIComponent(String(scopeId).trim())}`;
}

/**
 * Baca Penanda Versi dari Cloudflare Edge Cache (0 Read D1).
 * Jika cache dan fallback lokal sama-sama ada, pilih angka versi tertinggi agar tetap monoton.
 */
export async function getEdgeVersion(scopeType, scopeId) {
  const keyUrl = buildEdgeVersionKey(scopeType, scopeId);
  let cachedEntry = null;

  const cache = getEdgeCache();
  if (cache) {
    try {
      const response = await cache.match(new Request(keyUrl, { method: 'GET' }));
      if (response) {
        const data = await response.json();
        if (data && typeof data.version === 'number' && Number.isFinite(data.version)) {
          cachedEntry = {
            version: data.version,
            updated_at: typeof data.updated_at === 'string' ? data.updated_at : null,
            source: 'edge_cache',
          };
        }
      }
    } catch {
      // Abaikan kegagalan lokal caches.default dan lanjutkan ke fallback Map.
    }
  }

  const fallback = getFallbackStore().get(keyUrl);
  const fallbackEntry =
    fallback && typeof fallback.version === 'number' && Number.isFinite(fallback.version)
      ? {
          version: fallback.version,
          updated_at: typeof fallback.updated_at === 'string' ? fallback.updated_at : null,
          source: 'edge_cache',
        }
      : null;

  if (cachedEntry && fallbackEntry) {
    return fallbackEntry.version > cachedEntry.version ? fallbackEntry : cachedEntry;
  }
  if (cachedEntry) {
    return cachedEntry;
  }
  if (fallbackEntry) {
    return fallbackEntry;
  }

  return { version: null, updated_at: null, source: 'miss' };
}

/**
 * Simpan angka Penanda Versi ke Cloudflare Edge Cache dan fallback Map lokal.
 */
export async function setEdgeVersion(scopeType, scopeId, version) {
  const numericVersion = Number(version);
  if (!Number.isFinite(numericVersion) || numericVersion < 0) {
    throw new Error('Nilai versi Edge harus berupa angka non-negatif.');
  }

  const keyUrl = buildEdgeVersionKey(scopeType, scopeId);
  const entry = {
    version: numericVersion,
    updated_at: new Date().toISOString(),
  };

  getFallbackStore().set(keyUrl, entry);

  const cache = getEdgeCache();
  if (cache) {
    try {
      const response = new Response(JSON.stringify(entry), {
        status: 200,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'public, max-age=31536000',
        },
      });
      await cache.put(new Request(keyUrl, { method: 'GET' }), response);
    } catch {
      // Pada sebagian simulator lokal caches.default tidak mendukung synthetic origin.
    }
  }

  return entry;
}

/**
 * Naikkan Penanda Versi secara monoton di Edge Cache.
 * nextVersion = Math.max((current ?? 0) + 1, minVersion)
 */
export async function bumpEdgeVersion(scopeType, scopeId, minVersion = 1) {
  const current = await getEdgeVersion(scopeType, scopeId);
  const min = Number.isFinite(Number(minVersion)) ? Number(minVersion) : 1;
  const nextVersion = Math.max((current.version ?? 0) + 1, min);
  await setEdgeVersion(scopeType, scopeId, nextVersion);
  return nextVersion;
}
