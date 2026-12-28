/**
 * GET /sitemap.xml
 * Sitemap XML dinamis dari Cloudflare Edge Cache `public:contents_v1`.
 * Dijamin 0 Read D1 & 0 Write D1.
 */

import {
  SITE_ORIGIN,
  STATIC_PUBLIC_ROUTES,
  escapeXml,
  getPublicContentSnapshot,
  resolveEffectivePublicData,
} from './_lib/seoHelper.js';

function formatIsoDate(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toISOString();
}

export async function onRequestGet() {
  const { snapshot, cacheStatus } = await getPublicContentSnapshot();
  const data = resolveEffectivePublicData(snapshot);
  const siteLastMod = formatIsoDate(data.published_at);

  const urlEntries = [];

  for (const route of STATIC_PUBLIC_ROUTES) {
    const loc = route.path === '/' ? `${SITE_ORIGIN}/` : `${SITE_ORIGIN}${route.path}`;
    const lastmodTag = siteLastMod ? `<lastmod>${escapeXml(siteLastMod)}</lastmod>` : '';
    urlEntries.push(
      `  <url>\n` +
        `    <loc>${escapeXml(loc)}</loc>\n` +
        (lastmodTag ? `    ${lastmodTag}\n` : '') +
        `    <changefreq>${escapeXml(route.changefreq)}</changefreq>\n` +
        `    <priority>${escapeXml(route.priority)}</priority>\n` +
        `  </url>`
    );
  }

  for (const post of data.blogs) {
    if (!post.slug) continue;
    const loc = `${SITE_ORIGIN}/blog/${encodeURIComponent(post.slug)}`;
    const lastmod = formatIsoDate(post.updated_at) || siteLastMod;
    urlEntries.push(
      `  <url>\n` +
        `    <loc>${escapeXml(loc)}</loc>\n` +
        (lastmod ? `    <lastmod>${escapeXml(lastmod)}</lastmod>\n` : '') +
        `    <changefreq>monthly</changefreq>\n` +
        `    <priority>0.7</priority>\n` +
        `  </url>`
    );
  }

  const xml =
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    `${urlEntries.join('\n')}\n` +
    `</urlset>\n`;

  return new Response(xml, {
    status: 200,
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=300',
      'X-Content-Type-Options': 'nosniff',
      'X-Edge-Cache': cacheStatus,
      'X-D1-Reads': '0',
      'X-D1-Writes': '0',
    },
  });
}
