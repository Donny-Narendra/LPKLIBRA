/**
 * Helper Shared Public Edge Cache (0 Read D1 pada HIT).
 * Menggunakan Cloudflare `caches.default` dengan URL key sintetis dan fallback
 * in-memory `globalThis.__LPK_PUBLIC_EDGE_CACHE__` (Map) yang menghormati TTL
 * agar pengujian lokal maupun produksi sama-sama deterministik.
 *
 * Catatan: Hanya untuk payload JSON ringan — dilarang menyimpan data biner (PDF/gambar)
 * atau mengakses binding D1 di dalam helper ini.
 */

const EDGE_CACHE_BASE_URL = 'https://lpklibra.com/__edge_cache/v1';
const DEFAULT_TTL_SECONDS = 86400;

function getFallbackStore() {
  if (!(globalThis.__LPK_PUBLIC_EDGE_CACHE__ instanceof Map)) {
    globalThis.__LPK_PUBLIC_EDGE_CACHE__ = new Map();
  }
  return globalThis.__LPK_PUBLIC_EDGE_CACHE__;
}

function getEdgeCache() {
  if (typeof caches !== 'undefined' && caches && caches.default) {
    return caches.default;
  }
  return null;
}

function normalizeTtlSeconds(ttlSeconds) {
  const numeric = Number(ttlSeconds);
  if (!Number.isFinite(numeric) || numeric <= 0) {
    return DEFAULT_TTL_SECONDS;
  }
  return Math.floor(numeric);
}

/**
 * Bangun URL key sintetis terstandar untuk namespace & key publik.
 */
export function buildEdgeCacheKey(namespace, key) {
  if (typeof namespace !== 'string' || namespace.trim().length === 0) {
    throw new Error('namespace wajib diisi untuk Edge Cache.');
  }
  if (key === null || key === undefined || String(key).trim().length === 0) {
    throw new Error('key wajib diisi untuk Edge Cache.');
  }
  return `${EDGE_CACHE_BASE_URL}/${encodeURIComponent(namespace.trim())}/${encodeURIComponent(String(key).trim())}`;
}

/**
 * Ambil payload JSON dari fallback Map (dengan cek TTL) atau Cloudflare `caches.default`.
 * Mengembalikan `{ data, cached_at, source: 'edge_cache' }` bila HIT, atau `null` bila MISS.
 */
export async function getEdgeJsonCache(namespace, key) {
  const cacheUrl = buildEdgeCacheKey(namespace, key);
  const store = getFallbackStore();

  const localEntry = store.get(cacheUrl);
  if (localEntry) {
    if (Date.now() < localEntry.expiresAt) {
      return {
        data: localEntry.data,
        cached_at: localEntry.cached_at ?? null,
        source: 'edge_cache',
      };
    }
    store.delete(cacheUrl);
  }

  const cache = getEdgeCache();
  if (cache) {
    try {
      const response = await cache.match(new Request(cacheUrl, { method: 'GET' }));
      if (response) {
        const parsed = await response.json();
        if (parsed && typeof parsed === 'object' && 'data' in parsed) {
          return {
            data: parsed.data,
            cached_at: typeof parsed.cached_at === 'string' ? parsed.cached_at : null,
            source: 'edge_cache',
          };
        }
      }
    } catch {
      // Abaikan kegagalan lokal caches.default dan anggap MISS.
    }
  }

  return null;
}

/**
 * Simpan payload JSON ke fallback Map (dengan expiresAt) dan Cloudflare `caches.default`.
 */
export async function putEdgeJsonCache(
  namespace,
  key,
  data,
  { ttlSeconds = DEFAULT_TTL_SECONDS } = {}
) {
  const cacheUrl = buildEdgeCacheKey(namespace, key);
  const safeTtl = normalizeTtlSeconds(ttlSeconds);
  const cached_at = new Date().toISOString();
  const expiresAt = Date.now() + safeTtl * 1000;
  const serialized = JSON.stringify({ data, cached_at });
  const clonedData = JSON.parse(serialized).data;

  getFallbackStore().set(cacheUrl, {
    data: clonedData,
    cached_at,
    expiresAt,
  });

  const cache = getEdgeCache();
  if (cache) {
    try {
      const response = new Response(serialized, {
        status: 200,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': `public, max-age=${safeTtl}, s-maxage=${safeTtl}`,
        },
      });
      await cache.put(new Request(cacheUrl, { method: 'GET' }), response);
    } catch {
      // Pada sebagian simulator lokal caches.default dapat menolak synthetic origin.
    }
  }

  return { data: clonedData, cached_at, expiresAt };
}

/**
 * Hapus payload JSON dari fallback Map dan Cloudflare `caches.default`.
 */
export async function deleteEdgeJsonCache(namespace, key) {
  const cacheUrl = buildEdgeCacheKey(namespace, key);
  getFallbackStore().delete(cacheUrl);

  const cache = getEdgeCache();
  if (cache) {
    try {
      await cache.delete(new Request(cacheUrl, { method: 'GET' }));
    } catch {
      // Abaikan kegagalan lokal caches.default saat menghapus cache.
    }
  }
}
