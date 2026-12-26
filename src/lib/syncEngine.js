/**
 * Engine Sinkronisasi Portal berbasis Penanda Versi Cloudflare Edge (Opsi B).
 * Alur reload:
 * 1. Render instan dari cache lokal (`onLocalReady`).
 * 2. Cek GET /api/version (0 Read D1).
 * 3. STOP seketika bila `edgeVersion <= localVersion`.
 * 4. Jalankan Delta Sync hanya jika cache kosong, edgeVersion null, edgeVersion lebih baru,
 *    atau diminta secara eksplisit (`forceDelta = true`).
 */

import { portalGet } from './portalApi';
import { readPortalCache, writePortalCache } from './portalStorage';

export const ROLE_HOME_MAP = {
  siswa: '/portal/siswa',
  instruktur: '/portal/instruktur',
  admin: '/portal/admin',
};

/**
 * Menggabungkan baris delta ke array lokal berdasarkan `id`, sambil mempertahankan
 * properti metadata yang mungkin tidak disertakan ulang oleh respons parsial.
 */
export function mergeRowsById(existingRows, incomingRows) {
  const map = new Map();
  if (Array.isArray(existingRows)) {
    for (const row of existingRows) {
      if (row && row.id) {
        map.set(row.id, row);
      }
    }
  }
  if (Array.isArray(incomingRows)) {
    for (const row of incomingRows) {
      if (row && row.id) {
        const prev = map.get(row.id) || {};
        map.set(row.id, { ...prev, ...row });
      }
    }
  }
  return Array.from(map.values());
}

function mergePayloadByRole(role, prevData, deltaPayload) {
  if (role === 'siswa') {
    const prev = prevData && typeof prevData === 'object' ? prevData : {};
    return {
      enrollments: mergeRowsById(prev.enrollments, deltaPayload?.enrollments),
      classes: mergeRowsById(prev.classes, deltaPayload?.classes),
      certificates: mergeRowsById(prev.certificates, deltaPayload?.certificates),
    };
  }

  const prev = prevData && typeof prevData === 'object' ? prevData : {};
  return {
    classes: mergeRowsById(prev.classes, deltaPayload?.classes),
    enrollments: mergeRowsById(prev.enrollments, deltaPayload?.enrollments),
  };
}

function buildSyncEndpoint(role, sinceVersion) {
  const safeVersion = Number.isFinite(sinceVersion) && sinceVersion > 0 ? Math.floor(sinceVersion) : 0;
  if (role === 'siswa') {
    return `/api/student/sync?since_version=${encodeURIComponent(String(safeVersion))}`;
  }
  return `/api/instructor/sync?scope=active&since_version=${encodeURIComponent(String(safeVersion))}`;
}

export async function syncPortalWithEdge({
  role,
  userId,
  isLabComputer,
  forceDelta = false,
  onLocalReady,
}) {
  const cached = readPortalCache(userId, isLabComputer);
  if (cached && typeof onLocalReady === 'function') {
    onLocalReady(cached);
  }

  // Langkah 2: Cek Penanda Versi Edge (0 Read D1).
  const versionRes = await portalGet('/api/version');
  if (versionRes.status === 401) {
    return {
      unauthorized: true,
      error: versionRes.error,
      data: cached?.data ?? null,
      version: cached?.last_synced_version ?? 0,
      status: 'unauthorized',
      d1Reads: 0,
      d1Writes: 0,
    };
  }

  const rawEdgeVersion = versionRes.ok ? versionRes.data?.version : null;
  const edgeVersion =
    rawEdgeVersion !== null && rawEdgeVersion !== undefined && Number.isFinite(Number(rawEdgeVersion))
      ? Number(rawEdgeVersion)
      : null;

  // Langkah 3: STOP bila versi lokal sudah mutakhir (0 Read D1).
  if (
    !forceDelta &&
    cached &&
    edgeVersion !== null &&
    edgeVersion <= cached.last_synced_version
  ) {
    return {
      unauthorized: false,
      data: cached.data,
      version: cached.last_synced_version,
      syncedAt: cached.synced_at,
      status: 'up_to_date_0_read',
      d1Reads: 0,
      d1Writes: 0,
    };
  }

  // Langkah 4: Jalankan Delta Sync bila ada pembaruan atau cache kosong.
  const sinceVersion = cached ? cached.last_synced_version : 0;
  const syncRes = await portalGet(buildSyncEndpoint(role, sinceVersion));

  if (syncRes.status === 401) {
    return {
      unauthorized: true,
      error: syncRes.error,
      data: cached?.data ?? null,
      version: cached?.last_synced_version ?? 0,
      status: 'unauthorized',
      d1Reads: syncRes.d1Reads,
      d1Writes: syncRes.d1Writes,
    };
  }

  if (!syncRes.ok) {
    return {
      unauthorized: false,
      error: syncRes.error || 'Gagal menyinkronkan data dari server.',
      data: cached?.data ?? null,
      version: cached?.last_synced_version ?? 0,
      syncedAt: cached?.synced_at ?? null,
      status: 'error',
      d1Reads: syncRes.d1Reads,
      d1Writes: syncRes.d1Writes,
    };
  }

  const merged = mergePayloadByRole(role, cached?.data, syncRes.data);
  const nextVersion = Math.max(
    cached?.last_synced_version ?? 0,
    Number(syncRes.data?.latest_version) || 0
  );
  const saved = writePortalCache(
    userId,
    {
      data: merged,
      last_synced_version: nextVersion,
      synced_at: new Date().toISOString(),
    },
    isLabComputer
  );

  return {
    unauthorized: false,
    data: merged,
    version: saved?.last_synced_version ?? nextVersion,
    syncedAt: saved?.synced_at ?? null,
    status: sinceVersion > 0 ? 'synced_delta' : 'synced_initial',
    d1Reads: syncRes.d1Reads,
    d1Writes: syncRes.d1Writes,
  };
}
