/**
 * GET /api/public/content
 * Endpoint publik (tanpa login) yang murni membaca Cloudflare Edge Cache.
 * Dijamin 0 Read dan 0 Write ke basis data, baik saat cache HIT maupun MISS.
 */

import { getEdgeJsonCache } from '../../_lib/edgeCache.js';

const PUBLISH_CACHE_NAMESPACE = 'public';
const PUBLISH_CACHE_KEY = 'contents_v1';

const EMPTY_PUBLIC_SNAPSHOT = {
  published: false,
  publish_version: 0,
  published_at: null,
  items: {
    blog: [],
    kreasi_alumni: [],
    custom_project: [],
    kit_robotika: [],
    promo: [],
    paket_harga: [],
    testimoni: [],
    mitra_sekolah: [],
  },
};

function withNormalizedItems(data) {
  const rawItems = data?.items && typeof data.items === 'object' ? data.items : {};
  return {
    ...EMPTY_PUBLIC_SNAPSHOT,
    ...data,
    items: {
      blog: Array.isArray(rawItems.blog) ? rawItems.blog : [],
      kreasi_alumni: Array.isArray(rawItems.kreasi_alumni) ? rawItems.kreasi_alumni : [],
      custom_project: Array.isArray(rawItems.custom_project) ? rawItems.custom_project : [],
      kit_robotika: Array.isArray(rawItems.kit_robotika) ? rawItems.kit_robotika : [],
      promo: Array.isArray(rawItems.promo) ? rawItems.promo : [],
      paket_harga: Array.isArray(rawItems.paket_harga) ? rawItems.paket_harga : [],
      testimoni: Array.isArray(rawItems.testimoni) ? rawItems.testimoni : [],
      mitra_sekolah: Array.isArray(rawItems.mitra_sekolah) ? rawItems.mitra_sekolah : [],
    },
  };
}

export async function onRequestGet() {
  const cached = await getEdgeJsonCache(PUBLISH_CACHE_NAMESPACE, PUBLISH_CACHE_KEY);

  if (cached?.data) {
    return new Response(JSON.stringify(withNormalizedItems(cached.data)), {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'public, max-age=300, s-maxage=86400, stale-while-revalidate=600',
        'X-Content-Type-Options': 'nosniff',
        'X-Edge-Cache': 'HIT',
        'X-D1-Reads': '0',
        'X-D1-Writes': '0',
      },
    });
  }

  return new Response(JSON.stringify(EMPTY_PUBLIC_SNAPSHOT), {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'public, max-age=60',
      'X-Content-Type-Options': 'nosniff',
      'X-Edge-Cache': 'MISS',
      'X-D1-Reads': '0',
      'X-D1-Writes': '0',
    },
  });
}
