/**
 * GET / HEAD /favicon.ico
 * Rute otomatis konversi Favicon `.ico` berbasis Cloudinary & Edge Cache.
 *
 * Ketentuan Arsitektur:
 * - WAJIB 0 Read D1 & 0 Write D1 (`X-D1-Reads: 0`, `X-D1-Writes: 0`).
 * - Membaca branding dari Edge Cache `public:contents_v1`.
 * - Jika `effectiveFaviconUrl` merupakan URL Cloudinary valid:
 *   konversi otomatis dengan `c_pad,b_transparent,w_48,h_48,f_ico` dan kembalikan `image/x-icon`.
 * - Jika fetch Cloudinary gagal sementara atau branding belum diatur:
 *   fallback aman ke aset statis `env.ASSETS.fetch(request)` tanpa pernah menghasilkan HTTP 500.
 */

import { getEdgeJsonCache } from './_lib/edgeCache.js';
import {
  buildFaviconUrl,
  getSiteBranding,
  isCloudinaryBrandingUrl,
} from '../src/lib/branding.js';

const PUBLISH_CACHE_NAMESPACE = 'public';
const PUBLISH_CACHE_KEY = 'contents_v1';

async function fallbackToStaticAsset(request, env, reason) {
  if (env?.ASSETS && typeof env.ASSETS.fetch === 'function') {
    try {
      const assetResponse = await env.ASSETS.fetch(request);
      const headers = new Headers(assetResponse.headers);
      headers.set('X-D1-Reads', '0');
      headers.set('X-D1-Writes', '0');
      headers.set('X-Favicon-Source', reason);
      return new Response(request.method === 'HEAD' ? null : assetResponse.body, {
        status: assetResponse.status,
        statusText: assetResponse.statusText,
        headers,
      });
    } catch {
      // Lanjut fallback 204 aman di bawah jika env.ASSETS gagal
    }
  }

  return new Response(null, {
    status: 204,
    headers: {
      'Cache-Control': 'public, max-age=300',
      'X-D1-Reads': '0',
      'X-D1-Writes': '0',
      'X-Favicon-Source': 'empty-fallback',
    },
  });
}

async function handleFaviconRequest({ request, env }) {
  const cached = await getEdgeJsonCache(PUBLISH_CACHE_NAMESPACE, PUBLISH_CACHE_KEY);
  const branding = getSiteBranding(cached?.data);
  const sourceUrl = branding.effectiveFaviconUrl;

  if (sourceUrl && isCloudinaryBrandingUrl(sourceUrl)) {
    const icoUrl = buildFaviconUrl(sourceUrl, 48, 'ico');
    try {
      const controller = typeof AbortController === 'function' ? new AbortController() : null;
      const timer = controller ? setTimeout(() => controller.abort(), 4500) : null;
      let upstream;
      try {
        upstream = await fetch(icoUrl, {
          method: request.method === 'HEAD' ? 'HEAD' : 'GET',
          signal: controller?.signal,
        });
      } finally {
        if (timer) clearTimeout(timer);
      }

      if (upstream && upstream.ok) {
        return new Response(request.method === 'HEAD' ? null : upstream.body, {
          status: 200,
          headers: {
            'Content-Type': 'image/x-icon',
            'Cache-Control': 'public, max-age=3600, stale-while-revalidate=86400',
            'X-Content-Type-Options': 'nosniff',
            'X-D1-Reads': '0',
            'X-D1-Writes': '0',
            'X-Favicon-Source': 'cloudinary',
          },
        });
      }
    } catch {
      // Fallback aman ke aset statis tanpa HTTP 500
    }
    return fallbackToStaticAsset(request, env, 'static-fallback-after-cloudinary-error');
  }

  return fallbackToStaticAsset(request, env, 'static-default');
}

export async function onRequestGet(context) {
  return handleFaviconRequest(context);
}

export async function onRequestHead(context) {
  return handleFaviconRequest(context);
}
