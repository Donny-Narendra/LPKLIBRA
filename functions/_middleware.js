/**
 * Cloudflare Pages Edge SEO & AEO Middleware (`functions/_middleware.js`).
 *
 * - Lewati langsung (`return next()`) untuk `/api/*`, aset statis, dan metode non-GET.
 * - Tambahkan header `X-Robots-Tag: noindex, nofollow, noarchive` pada rute privat
 *   (`/login`, `/portal`, `/portal/*`, `/pantau-progres`).
 * - Terapkan `HTMLRewriter` pada permintaan GET HTML rute publik untuk menyuntikkan:
 *   1. Metadata dinamis per rute (`<title>`, description, canonical, Open Graph, Twitter Card).
 *   2. JSON-LD Schema Markup (`EducationalOrganization`/`LocalBusiness`, `BreadcrumbList`,
 *      `Course`, `FAQPage`, `HowTo`, `BlogPosting`, `ItemList`/`Product`).
 *   3. Semantic HTML `<noscript>` fallback di dalam `#root` untuk AI crawlers non-JS.
 * - Dijamin 0 Read D1 & 0 Write D1 (murni membaca Edge Cache `public:contents_v1`).
 */

import {
  buildRouteSeoPayload,
  escapeHtml,
  getPublicContentSnapshot,
  isPublicSeoRoute,
  normalizePublicPath,
  safeJsonLdStringify,
} from './_lib/seoHelper.js';
import { buildFaviconUrl, getSiteBranding } from '../src/lib/branding.js';

const STATIC_EXT_RE =
  /\.(?:js|mjs|css|png|jpe?g|webp|avif|gif|svg|ico|xml|txt|json|woff2?|ttf|eot|map|pdf)$/i;

function isPrivateNoIndexRoute(pathname) {
  const norm = normalizePublicPath(pathname);
  return (
    norm === '/login' ||
    norm === '/portal' ||
    norm.startsWith('/portal/') ||
    norm.startsWith('/admin/') ||
    norm.startsWith('/instruktur/') ||
    norm.startsWith('/siswa/') ||
    norm === '/pantau-progres'
  );
}

function buildHeadInjectionHtml(seo, branding) {
  const siteName = branding?.siteName || 'LPK Libra Ngawi';
  const tags = [
    `<title>${escapeHtml(seo.title)}</title>`,
    `<meta name="description" content="${escapeHtml(seo.description)}" />`,
    `<link rel="canonical" href="${escapeHtml(seo.canonical)}" />`,
    `<meta property="og:type" content="${escapeHtml(seo.ogType || 'website')}" />`,
    `<meta property="og:site_name" content="${escapeHtml(siteName)}" />`,
    `<meta property="og:locale" content="id_ID" />`,
    `<meta property="og:title" content="${escapeHtml(seo.title)}" />`,
    `<meta property="og:description" content="${escapeHtml(seo.description)}" />`,
    `<meta property="og:url" content="${escapeHtml(seo.canonical)}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${escapeHtml(seo.title)}" />`,
    `<meta name="twitter:description" content="${escapeHtml(seo.description)}" />`,
  ];

  if (branding?.effectiveFaviconUrl) {
    const icon48 = buildFaviconUrl(branding.effectiveFaviconUrl, 48, 'png');
    const icon192 = buildFaviconUrl(branding.effectiveFaviconUrl, 192, 'png');
    const apple180 = buildFaviconUrl(branding.effectiveFaviconUrl, 180, 'png');
    if (icon48) {
      tags.push(`<link rel="icon" type="image/png" sizes="48x48" href="${escapeHtml(icon48)}" />`);
    }
    if (icon192) {
      tags.push(`<link rel="icon" type="image/png" sizes="192x192" href="${escapeHtml(icon192)}" />`);
    }
    if (apple180) {
      tags.push(`<link rel="apple-touch-icon" sizes="180x180" href="${escapeHtml(apple180)}" />`);
    }
    tags.push(`<link rel="shortcut icon" href="/favicon.ico" />`);
  }

  if (seo.ogImage) {
    tags.push(`<meta property="og:image" content="${escapeHtml(seo.ogImage)}" />`);
    tags.push(`<meta property="og:image:width" content="1200" />`);
    tags.push(`<meta property="og:image:height" content="630" />`);
    tags.push(`<meta name="twitter:image" content="${escapeHtml(seo.ogImage)}" />`);
  }

  tags.push(
    `<script type="application/ld+json">${safeJsonLdStringify(seo.jsonLd)}</script>`
  );

  return `\n    ${tags.join('\n    ')}\n  `;
}

export async function onRequest(context) {
  const { request, next } = context;

  // Lewati non-GET
  if (request.method !== 'GET') {
    return next();
  }

  const url = new URL(request.url);
  const { pathname } = url;

  // Lewati API dan aset statis
  if (
    pathname.startsWith('/api/') ||
    pathname.startsWith('/assets/') ||
    pathname.startsWith('/images/') ||
    STATIC_EXT_RE.test(pathname)
  ) {
    return next();
  }

  // Rute privat: pastikan tidak pernah terindeks mesin pencari
  if (isPrivateNoIndexRoute(pathname)) {
    const response = await next();
    const headers = new Headers(response.headers);
    headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
    headers.set('X-D1-Reads', '0');
    headers.set('X-D1-Writes', '0');
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  }

  // Hanya transformasi rute publik yang dikenal
  if (!isPublicSeoRoute(pathname)) {
    return next();
  }

  const response = await next();
  const contentType = response.headers.get('content-type') || '';
  if (!contentType.toLowerCase().includes('text/html')) {
    return response;
  }

  // Ambil snapshot terbit dari Edge Cache (0 Read D1, fallback aman ke data statis)
  const { snapshot, cacheStatus } = await getPublicContentSnapshot();
  const branding = getSiteBranding(snapshot);
  const seo = buildRouteSeoPayload(pathname, snapshot);
  const headHtml = buildHeadInjectionHtml(seo, branding);
  const noscriptBlock = `<noscript>${seo.noscriptHtml}</noscript>`;

  let rewriter = new HTMLRewriter()
    .on('head title', {
      element(el) {
        el.remove();
      },
    })
    .on('head meta[name="description"]', {
      element(el) {
        el.remove();
      },
    })
    .on('head link[rel="canonical"]', {
      element(el) {
        el.remove();
      },
    });

  if (branding.effectiveFaviconUrl) {
    rewriter = rewriter
      .on('head link[rel="icon"]', {
        element(el) {
          el.remove();
        },
      })
      .on('head link[rel="shortcut icon"]', {
        element(el) {
          el.remove();
        },
      })
      .on('head link[rel="apple-touch-icon"]', {
        element(el) {
          el.remove();
        },
      });
  }

  const rewritten = rewriter
    .on('head', {
      element(el) {
        el.append(headHtml, { html: true });
      },
    })
    .on('#root', {
      element(el) {
        el.append(noscriptBlock, { html: true });
      },
    })
    .transform(response);

  const headers = new Headers(rewritten.headers);
  headers.set('X-D1-Reads', '0');
  headers.set('X-D1-Writes', '0');
  headers.set('X-Edge-Cache', cacheStatus);
  headers.set('X-SEO-Middleware', 'active');

  return new Response(rewritten.body, {
    status: rewritten.status,
    statusText: rewritten.statusText,
    headers,
  });
}
