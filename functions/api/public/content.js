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
  },
};

export async function onRequestGet() {
  const cached = await getEdgeJsonCache(PUBLISH_CACHE_NAMESPACE, PUBLISH_CACHE_KEY);

  if (cached?.data) {
    return new Response(JSON.stringify(cached.data), {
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
