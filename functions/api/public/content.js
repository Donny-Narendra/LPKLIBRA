/**
 * GET /api/public/content
 * Endpoint publik (tanpa login) yang murni membaca Cloudflare Edge Cache.
 * Dijamin 0 Read dan 0 Write ke basis data, baik saat cache HIT maupun MISS.
 */

import { getEdgeJsonCache } from '../../_lib/edgeCache.js';
import { SITE_BRANDING_SLUG } from '../../../src/lib/branding.js';

const PUBLISH_CACHE_NAMESPACE = 'public';
const PUBLISH_CACHE_KEY = 'contents_v1';

const EMPTY_PUBLIC_SNAPSHOT = {
  published: false,
  publish_version: 0,
  published_at: null,
  branding: null,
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

function filterOutBranding(list) {
  if (!Array.isArray(list)) return [];
  return list.filter((row) => row && row.slug !== SITE_BRANDING_SLUG);
}

function findBrandingInItems(rawItems) {
  for (const value of Object.values(rawItems)) {
    if (Array.isArray(value)) {
      const found = value.find((row) => row && row.slug === SITE_BRANDING_SLUG);
      if (found) return found;
    }
  }
  return null;
}

function withNormalizedItems(data) {
  const rawItems = data?.items && typeof data.items === 'object' ? data.items : {};
  const branding =
    data?.branding && typeof data.branding === 'object'
      ? data.branding
      : findBrandingInItems(rawItems);

  return {
    ...EMPTY_PUBLIC_SNAPSHOT,
    ...data,
    branding: branding || null,
    items: {
      blog: filterOutBranding(rawItems.blog),
      kreasi_alumni: filterOutBranding(rawItems.kreasi_alumni),
      custom_project: filterOutBranding(rawItems.custom_project),
      kit_robotika: filterOutBranding(rawItems.kit_robotika),
      promo: filterOutBranding(rawItems.promo),
      paket_harga: filterOutBranding(rawItems.paket_harga),
      testimoni: filterOutBranding(rawItems.testimoni),
      mitra_sekolah: filterOutBranding(rawItems.mitra_sekolah),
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
