/**
 * Helper terpusat SEO, JSON-LD Schema, dan AEO (AI Search) untuk Cloudflare Pages Functions.
 *
 * Ketentuan Arsitektur:
 * - WAJIB 0 Read D1 & 0 Write D1 (murni membaca Edge Cache `public:contents_v1`
 *   dengan fallback aman ke data statis `src/data/*.js`).
 * - Seluruh string yang disuntikkan ke HTML, XML, atau JSON-LD wajib di-escape aman (anti-XSS).
 */

import { getEdgeJsonCache } from './edgeCache.js';
import {
  FAQS,
  GOOGLE_REVIEWS_URL,
  PRIORITY_1A,
  PRIORITY_1B,
  ROBOTICS_TIERS,
  SITE,
  waUrl,
} from '../../src/data/siteContent.js';
import { BLOG_POSTS } from '../../src/data/blogPosts.js';
import { MARKETPLACE_ITEMS } from '../../src/data/marketplaceItems.js';
import {
  formatPackagePriceLabel,
  parsePackageBodyBlocks,
} from '../../src/lib/packageFormat.js';
import {
  parseInlineTokens,
  parseMarkdownBlocks,
  stripMarkdown,
} from '../../src/lib/markdownText.js';
import {
  buildLogoUrl,
  getSiteBranding,
  SITE_BRANDING_SLUG,
} from '../../src/lib/branding.js';

export const SITE_ORIGIN = 'https://lpklibra.com';
const PUBLISH_CACHE_NAMESPACE = 'public';
const PUBLISH_CACHE_KEY = 'contents_v1';
const GOOGLE_REVIEWS_SLUG = 'google-reviews-url';

const UPLOAD_MARKER = '/image/upload/';
const VERSION_SEGMENT_RE = /^v\d+$/;
const TRANSFORM_TOKEN_RE = /^(?:[a-z]{1,3}|fl|if|fn|t)_[^,/]+$/;
const OG_CLOUDINARY_TRANSFORM = 'w_1200,h_630,c_fill,g_auto,f_auto,q_auto:good';

export const STATIC_PUBLIC_ROUTES = [
  { path: '/', changefreq: 'weekly', priority: '1.0' },
  { path: '/perkantoran-bisnis', changefreq: 'weekly', priority: '0.9' },
  { path: '/robotika', changefreq: 'weekly', priority: '0.9' },
  { path: '/blog', changefreq: 'weekly', priority: '0.8' },
  { path: '/marketplace', changefreq: 'weekly', priority: '0.8' },
  { path: '/cek-sertifikat', changefreq: 'monthly', priority: '0.6' },
];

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

function toArray(value) {
  return Array.isArray(value) ? value : [];
}

function filterOutBranding(value) {
  return toArray(value).filter((row) => row && row.slug !== SITE_BRANDING_SLUG);
}

function findBrandingInRawItems(rawItems) {
  for (const value of Object.values(rawItems)) {
    if (Array.isArray(value)) {
      const found = value.find((row) => row && row.slug === SITE_BRANDING_SLUG);
      if (found) return found;
    }
  }
  return null;
}

function normalizeSnapshot(data) {
  const rawItems = data?.items && typeof data.items === 'object' ? data.items : {};
  const branding =
    data?.branding && typeof data.branding === 'object'
      ? data.branding
      : findBrandingInRawItems(rawItems);
  return {
    ...EMPTY_PUBLIC_SNAPSHOT,
    ...(data && typeof data === 'object' ? data : {}),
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

/**
 * Ambil snapshot konten publik terbit dari Edge Cache `public:contents_v1`.
 * Dijamin 0 Read D1.
 */
export async function getPublicContentSnapshot() {
  const cached = await getEdgeJsonCache(PUBLISH_CACHE_NAMESPACE, PUBLISH_CACHE_KEY);
  if (cached?.data) {
    return {
      snapshot: normalizeSnapshot(cached.data),
      cacheStatus: 'HIT',
    };
  }
  return {
    snapshot: EMPTY_PUBLIC_SNAPSHOT,
    cacheStatus: 'MISS',
  };
}

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function escapeXml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Serialisasi JSON-LD anti-XSS agar tidak mungkin keluar dari tag <script>.
 */
export function safeJsonLdStringify(data) {
  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function isTransformationSegment(segment) {
  if (!segment || VERSION_SEGMENT_RE.test(segment)) {
    return false;
  }
  const tokens = segment.split(',');
  return tokens.length > 0 && tokens.every((token) => TRANSFORM_TOKEN_RE.test(token));
}

export function isSafeImageUrl(url) {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/')) {
    return !trimmed.startsWith('//') && !trimmed.startsWith('/\\');
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function isSafeHttpsUrl(url) {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Mengoptimalkan URL gambar Cloudinary untuk Open Graph / WhatsApp / Facebook (1200x630).
 * Jika bukan Cloudinary, mengembalikan URL absolut yang aman (atau string kosong jika tidak valid).
 */
export function buildOgImageUrl(rawUrl) {
  if (!isSafeImageUrl(rawUrl)) return '';
  const trimmed = rawUrl.trim();
  if (trimmed.startsWith('/')) {
    return `${SITE_ORIGIN}${trimmed}`;
  }

  try {
    const parsed = new URL(trimmed);
    if (
      parsed.hostname.toLowerCase() === 'res.cloudinary.com' &&
      parsed.pathname.includes(UPLOAD_MARKER)
    ) {
      const markerIndex = parsed.pathname.indexOf(UPLOAD_MARKER);
      const prefix = parsed.pathname.slice(0, markerIndex + UPLOAD_MARKER.length);
      const remainder = parsed.pathname.slice(markerIndex + UPLOAD_MARKER.length);
      const segments = remainder.split('/').filter(Boolean);
      if (segments.length === 0) return trimmed;

      const versionIdx = segments.findIndex((seg) => VERSION_SEGMENT_RE.test(seg));
      let assetSegments;
      if (versionIdx !== -1) {
        assetSegments = segments.slice(versionIdx);
      } else {
        let firstAssetIdx = 0;
        while (
          firstAssetIdx < segments.length - 1 &&
          isTransformationSegment(segments[firstAssetIdx])
        ) {
          firstAssetIdx += 1;
        }
        assetSegments = segments.slice(firstAssetIdx);
      }
      parsed.pathname = `${prefix}${OG_CLOUDINARY_TRANSFORM}/${assetSegments.join('/')}`;
      return parsed.toString();
    }
    return parsed.toString();
  } catch {
    return '';
  }
}

/**
 * Mem-parsing angka nominal harga IDR dari string seperti "Rp 500.000", "500000",
 * "Rp 350.000 / bulan", atau "450.000 per paket".
 */
export function parseIdrPrice(rawValue) {
  if (typeof rawValue === 'number' && Number.isFinite(rawValue) && rawValue > 0) {
    return Math.round(rawValue);
  }
  if (typeof rawValue !== 'string') return null;
  const text = rawValue.trim();
  if (!text) return null;

  const match = text.match(/(?:rp\.?\s*)?(\d{1,3}(?:[.,]\d{3})+|\d{4,9})/i);
  if (!match) return null;

  const digits = match[1].replace(/[.,]/g, '');
  const numeric = Number(digits);
  if (!Number.isSafeInteger(numeric) || numeric <= 0) {
    return null;
  }
  return numeric;
}

function isPublishedItem(item) {
  if (!item || typeof item !== 'object') return false;
  if (typeof item.status === 'string' && item.status.trim() !== '') {
    return item.status.trim() === 'terbit';
  }
  return true;
}

function splitParagraphs(text) {
  if (typeof text !== 'string') return [];
  return text
    .split(/\r?\n\s*\r?\n|\r?\n/)
    .map((part) => part.trim())
    .filter(Boolean);
}

function truncateText(text, maxLen = 160) {
  const clean = stripMarkdown(String(text || '')).replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, Math.max(0, maxLen - 1)).trimEnd()}…`;
}

function renderInlineTokensToSafeHtml(tokens) {
  return tokens
    .map((token) => {
      switch (token.type) {
        case 'strong':
          return `<strong>${renderInlineTokensToSafeHtml(token.children)}</strong>`;
        case 'em':
          return `<em>${renderInlineTokensToSafeHtml(token.children)}</em>`;
        case 'code':
          return `<code>${escapeHtml(token.value)}</code>`;
        case 'link': {
          const safeHref = escapeHtml(token.href);
          const safeLabel = escapeHtml(token.label);
          return token.external
            ? `<a href="${safeHref}" target="_blank" rel="noopener noreferrer">${safeLabel}</a>`
            : `<a href="${safeHref}">${safeLabel}</a>`;
        }
        case 'text':
        default:
          return escapeHtml(token.value);
      }
    })
    .join('');
}

/**
 * Mengonversi konten Markdown menjadi struktur HTML semantik aman untuk <noscript> SEO crawler.
 * Seluruh teks di-escape penuh dengan escapeHtml sebelum dibungkus tag HTML.
 */
export function renderMarkdownToSafeHtml(rawText) {
  const blocks = parseMarkdownBlocks(rawText);
  if (blocks.length === 0) return '';

  return blocks
    .map((block) => {
      if (block.type === 'heading') {
        const tag = block.level === 2 ? 'h2' : block.level === 3 ? 'h3' : 'h4';
        return `<${tag}>${renderInlineTokensToSafeHtml(parseInlineTokens(block.text))}</${tag}>`;
      }
      if (block.type === 'ul') {
        const items = block.items
          .map((item) => `<li>${renderInlineTokensToSafeHtml(parseInlineTokens(item))}</li>`)
          .join('');
        return `<ul>${items}</ul>`;
      }
      if (block.type === 'ol') {
        const items = block.items
          .map((item) => `<li>${renderInlineTokensToSafeHtml(parseInlineTokens(item))}</li>`)
          .join('');
        return `<ol>${items}</ol>`;
      }
      if (block.type === 'blockquote') {
        const lines = block.lines
          .map((line) => `<p>${renderInlineTokensToSafeHtml(parseInlineTokens(line))}</p>`)
          .join('');
        return `<blockquote>${lines}</blockquote>`;
      }
      if (block.type === 'table') {
        const headCells = block.headers
          .map((cell) => `<th>${renderInlineTokensToSafeHtml(parseInlineTokens(cell))}</th>`)
          .join('');
        const bodyRows = block.rows
          .map(
            (row) =>
              `<tr>${row
                .map((cell) => `<td>${renderInlineTokensToSafeHtml(parseInlineTokens(cell))}</td>`)
                .join('')}</tr>`
          )
          .join('');
        return `<table><thead><tr>${headCells}</tr></thead><tbody>${bodyRows}</tbody></table>`;
      }
      if (block.type === 'hr') {
        return '<hr />';
      }
      return `<p>${renderInlineTokensToSafeHtml(parseInlineTokens(block.text))}</p>`;
    })
    .join('');
}

export function normalizePublicPath(pathname) {
  if (!pathname || pathname === '/') return '/';
  const cleaned = pathname.replace(/\/+$/, '');
  return cleaned || '/';
}

/**
 * Menggabungkan snapshot Edge Cache dengan fallback statis aman untuk SEO & AEO.
 */
export function resolveEffectivePublicData(snapshot) {
  const items = snapshot?.items || EMPTY_PUBLIC_SNAPSHOT.items;
  const isPublished = Boolean(snapshot?.published);

  const promos = toArray(items.promo).filter(isPublishedItem);
  const packages = toArray(items.paket_harga).filter(isPublishedItem);
  const mainPromosAndPackages = [
    ...promos.filter((i) => i.track_code !== 'robotika'),
    ...packages.filter((i) => i.track_code !== 'robotika'),
  ];
  const roboticsPromosAndPackages = [
    ...promos.filter((i) => i.track_code === 'robotika'),
    ...packages.filter((i) => i.track_code === 'robotika'),
  ];

  const blogs = isPublished
    ? toArray(items.blog)
        .filter(isPublishedItem)
        .map((row) => {
          const rawBody = String(row.body || '').trim();
          const paragraphs = splitParagraphs(rawBody);
          const cleanSummary = stripMarkdown(row.summary || paragraphs[0] || '');
          return {
            slug: String(row.slug || '').trim(),
            title: String(row.title || '').trim(),
            summary: cleanSummary,
            body: rawBody || String(row.summary || '').trim(),
            paragraphs: paragraphs.length > 0 ? paragraphs : row.summary ? [row.summary] : [],
            image_url: isSafeImageUrl(row.image_url) ? row.image_url.trim() : '',
            track_code: row.track_code || 'perkantoran',
            updated_at: row.updated_at || snapshot.published_at || null,
          };
        })
        .filter((b) => b.slug && b.title)
    : BLOG_POSTS.map((post) => ({
        slug: post.id,
        title: post.title,
        summary: stripMarkdown(post.excerpt || ''),
        body: Array.isArray(post.content) ? post.content.join('\n\n') : '',
        paragraphs: post.content,
        image_url: '',
        track_code: post.cluster === 'STEM & Robotika' ? 'robotika' : 'perkantoran',
        updated_at: null,
      }));

  const marketplaceItems = isPublished
    ? [
        ...toArray(items.kreasi_alumni)
          .filter(isPublishedItem)
          .map((row) => ({
            slug: String(row.slug || row.id || '').trim(),
            category: 'Kreasi Alumni',
            title: String(row.title || '').trim(),
            summary: stripMarkdown(row.summary || splitParagraphs(row.body)[0] || ''),
            image_url: isSafeImageUrl(row.image_url) ? row.image_url.trim() : '',
            updated_at: row.updated_at || null,
          })),
        ...toArray(items.kit_robotika)
          .filter(isPublishedItem)
          .map((row) => ({
            slug: String(row.slug || row.id || '').trim(),
            category: 'Kit Robotika',
            title: String(row.title || '').trim(),
            summary: stripMarkdown(row.summary || splitParagraphs(row.body)[0] || ''),
            image_url: isSafeImageUrl(row.image_url) ? row.image_url.trim() : '',
            updated_at: row.updated_at || null,
          })),
      ].filter((item) => item.title)
    : MARKETPLACE_ITEMS.map((item) => ({
        slug: item.id,
        category: item.categoryLabel,
        title: item.title,
        summary: stripMarkdown(item.summary || ''),
        image_url: '',
        updated_at: null,
      }));

  let googleReviewsUrl = GOOGLE_REVIEWS_URL;
  for (const row of toArray(items.testimoni)) {
    if (row && row.slug === GOOGLE_REVIEWS_SLUG && isSafeHttpsUrl(row.summary)) {
      googleReviewsUrl = row.summary.trim();
      break;
    }
  }

  return {
    published: isPublished,
    published_at: snapshot?.published_at || null,
    promos,
    packages,
    mainPromosAndPackages,
    roboticsPromosAndPackages,
    blogs,
    marketplaceItems,
    googleReviewsUrl,
  };
}

function buildOrganizationSchema(googleReviewsUrl, branding) {
  const sameAs = [
    SITE.links.maps,
    googleReviewsUrl,
    SITE.links.instagram,
    SITE.links.facebook,
  ].filter((u, idx, arr) => isSafeHttpsUrl(u) && arr.indexOf(u) === idx);

  const resolvedName = branding?.siteName || SITE.brandName;
  const schema = {
    '@type': ['EducationalOrganization', 'LocalBusiness'],
    '@id': `${SITE_ORIGIN}/#organization`,
    name: resolvedName,
    alternateName: resolvedName === 'LPK Libra Computer Ngawi' ? SITE.brandName : 'LPK Libra Computer Ngawi',
    url: SITE_ORIGIN,
    foundingDate: '2007',
    telephone: '+62-856-3493-093',
    address: {
      '@type': 'PostalAddress',
      streetAddress: 'Jl. Raden Patah Gg Wijayakusuma No. 18',
      addressLocality: 'Ngawi',
      addressRegion: 'Jawa Timur',
      addressCountry: 'ID',
    },
    geo: {
      '@type': 'GeoCoordinates',
      latitude: -7.4034,
      longitude: 111.4461,
    },
    areaServed: [
      { '@type': 'AdministrativeArea', name: 'Kabupaten Ngawi' },
      { '@type': 'AdministrativeArea', name: 'Magetan' },
      { '@type': 'AdministrativeArea', name: 'Madiun' },
      { '@type': 'AdministrativeArea', name: 'Sragen' },
    ],
    knowsAbout: [
      'Microsoft Office',
      'Google Workspace',
      'Sistem ERP & Koperasi',
      'Robotika Edukasi',
      'Otomasi & Rancang Bangun',
    ],
    sameAs,
  };

  if (branding?.logoUrl) {
    const rawLogo = branding.logoUrl.startsWith('/')
      ? `${SITE_ORIGIN}${branding.logoUrl}`
      : buildLogoUrl(branding.logoUrl, 256);
    if (rawLogo) {
      schema.logo = rawLogo;
    }
  }

  return schema;
}

function buildBreadcrumbSchema(items, id) {
  return {
    '@type': 'BreadcrumbList',
    '@id': id,
    itemListElement: items.map((entry, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: entry.name,
      item: entry.item,
    })),
  };
}

function buildCertificateHowToSchema() {
  return {
    '@type': 'HowTo',
    '@id': `${SITE_ORIGIN}/cek-sertifikat#howto`,
    name: 'Cara Cek Keaslian Sertifikat LPK Libra Computer Ngawi Secara Online',
    description:
      'Panduan 3 langkah untuk mengecek keaslian sertifikat resmi LPK Libra Computer Ngawi secara online menggunakan Nomor Sertifikat.',
    totalTime: 'PT1M',
    step: [
      {
        '@type': 'HowToStep',
        position: 1,
        name: 'Buka Halaman Cek Sertifikat Online',
        text: 'Kunjungi halaman verifikasi resmi di https://lpklibra.com/cek-sertifikat melalui browser HP atau komputer, atau pindai QR code yang tertera pada lembar sertifikat.',
        url: `${SITE_ORIGIN}/cek-sertifikat`,
      },
      {
        '@type': 'HowToStep',
        position: 2,
        name: 'Masukkan Nomor Sertifikat Resmi',
        text: 'Ketik Nomor Sertifikat resmi yang tercetak pada sertifikat LPK Libra Computer (contoh: LBR-2026-0001) pada kolom input Nomor Sertifikat.',
        url: `${SITE_ORIGIN}/cek-sertifikat`,
      },
      {
        '@type': 'HowToStep',
        position: 3,
        name: 'Klik Cek Keaslian & Lihat Hasil Verifikasi',
        text: 'Tekan tombol Cek Keaslian Sertifikat untuk menampilkan status validitas, nama lulusan, tanggal terbit, program pelatihan, dan rincian modul kompetensi.',
        url: `${SITE_ORIGIN}/cek-sertifikat`,
      },
    ],
  };
}

function buildCourseOffer(pkg, fallbackUrl, fallbackDescription) {
  const numericPrice = pkg ? parseIdrPrice(pkg.summary) : null;
  const offer = {
    '@type': 'Offer',
    priceCurrency: 'IDR',
    availability: 'https://schema.org/InStock',
    url: fallbackUrl,
    description: truncateText(
      pkg?.body || pkg?.summary || fallbackDescription,
      240
    ),
  };
  if (numericPrice !== null) {
    offer.price = numericPrice;
  }
  return offer;
}

function buildCourseSchema({ id, name, description, url, packages, courseWorkload }) {
  const offers =
    packages.length > 0
      ? packages.slice(0, 4).map((pkg) => buildCourseOffer(pkg, url, description))
      : [buildCourseOffer(null, url, description)];

  return {
    '@type': 'Course',
    '@id': `${SITE_ORIGIN}/#course-${id}`,
    name,
    description,
    url,
    provider: { '@id': `${SITE_ORIGIN}/#organization` },
    hasCourseInstance: {
      '@type': 'CourseInstance',
      courseMode: 'onsite',
      courseWorkload,
      location: {
        '@type': 'Place',
        name: 'LPK Libra Computer Ngawi',
        address: {
          '@type': 'PostalAddress',
          streetAddress: 'Jl. Raden Patah Gg Wijayakusuma No. 18',
          addressLocality: 'Ngawi',
          addressRegion: 'Jawa Timur',
          addressCountry: 'ID',
        },
      },
    },
    offers: offers.length === 1 ? offers[0] : offers,
  };
}

function buildFaqSchema() {
  return {
    '@type': 'FAQPage',
    '@id': `${SITE_ORIGIN}/#faq`,
    mainEntity: FAQS.map((item) => ({
      '@type': 'Question',
      name: item.q,
      acceptedAnswer: {
        '@type': 'Answer',
        text: item.a,
      },
    })),
  };
}

function buildPackagesNoscriptList(list) {
  if (!list || list.length === 0) return '';
  const rows = list
    .slice(0, 6)
    .map((pkg) => {
      const priceLabel = formatPackagePriceLabel(pkg.summary);
      const blocks = parsePackageBodyBlocks(pkg.body);
      const highlights = blocks
        .filter((b) => b.type === 'list')
        .flatMap((b) => b.items)
        .slice(0, 4)
        .map((pt) => (pt.title ? `${pt.title} — ${pt.detail}` : pt.detail));
      const detailText =
        highlights.length > 0
          ? highlights.join('; ')
          : truncateText(pkg.body || '', 180);
      return `<li><strong>${escapeHtml(pkg.title)}</strong>${
        priceLabel ? ` — ${escapeHtml(priceLabel)}` : ''
      }${detailText ? `: ${escapeHtml(detailText)}` : ''}</li>`;
    })
    .join('');
  return `<ul>${rows}</ul>`;
}

function buildCommonFooterNoscript() {
  return (
    `<section>` +
    `<h2>Lokasi &amp; Kontak LPK Libra Computer Ngawi</h2>` +
    `<p>Alamat: ${escapeHtml(SITE.address)} (${escapeHtml(SITE.landmark)}).</p>` +
    `<p>WhatsApp Pendaftaran: <a href="${escapeHtml(waUrl('office'))}">${escapeHtml(SITE.whatsappDisplay)}</a> (+62-856-3493-093).</p>` +
    `<nav aria-label="Tautan utama">` +
    `<a href="/">Beranda</a> | ` +
    `<a href="/perkantoran-bisnis">Perkantoran &amp; Bisnis</a> | ` +
    `<a href="/robotika">Robotika</a> | ` +
    `<a href="/marketplace">Kreasi Alumni &amp; Kit</a> | ` +
    `<a href="/blog">Blog</a> | ` +
    `<a href="/cek-sertifikat">Cek Sertifikat</a>` +
    `</nav>` +
    `</section>`
  );
}

/**
 * Menentukan apakah pathname merupakan rute publik yang ditangani middleware SEO.
 */
export function isPublicSeoRoute(pathname) {
  const norm = normalizePublicPath(pathname);
  if (
    norm === '/' ||
    norm === '/perkantoran-bisnis' ||
    norm === '/robotika' ||
    norm === '/blog' ||
    norm === '/marketplace' ||
    norm === '/cek-sertifikat'
  ) {
    return true;
  }
  return /^\/blog\/[^/]+$/.test(norm);
}

/**
 * Membangun metadata lengkap (meta tags, OG/Twitter, JSON-LD @graph, dan <noscript> AEO)
 * untuk setiap rute publik berdasarkan Edge Cache `public:contents_v1`.
 */
export function buildRouteSeoPayload(pathname, snapshot) {
  const normPath = normalizePublicPath(pathname);
  const canonical = normPath === '/' ? `${SITE_ORIGIN}/` : `${SITE_ORIGIN}${normPath}`;
  const data = resolveEffectivePublicData(snapshot);
  const branding = getSiteBranding(snapshot);
  const orgSchema = buildOrganizationSchema(data.googleReviewsUrl, branding);

  const firstPromoImage =
    data.promos.find((p) => isSafeImageUrl(p.image_url))?.image_url ||
    data.packages.find((p) => isSafeImageUrl(p.image_url))?.image_url ||
    '';

  const officePackages = data.mainPromosAndPackages.filter(
    (p) => p.track_code !== 'bisnis_erp'
  );
  const businessPackages = data.mainPromosAndPackages.filter(
    (p) => p.track_code === 'bisnis_erp'
  );

  // 1. Detail Artikel Blog: /blog/:slug
  const blogSlugMatch = normPath.match(/^\/blog\/([^/]+)$/);
  if (blogSlugMatch) {
    let decodedSlug = blogSlugMatch[1];
    try {
      decodedSlug = decodeURIComponent(blogSlugMatch[1]);
    } catch {
      // Gunakan slug mentah bila encoding tidak valid.
    }
    const post = data.blogs.find((b) => b.slug === decodedSlug);
    if (post) {
      const title = `${post.title} — Blog LPK Libra Ngawi`;
      const description = truncateText(
        post.summary || post.paragraphs[0] || 'Artikel panduan karier, bisnis, dan robotika dari LPK Libra Ngawi.',
        160
      );
      const ogImage = buildOgImageUrl(post.image_url || firstPromoImage);
      const blogPosting = {
        '@type': 'BlogPosting',
        '@id': `${canonical}#article`,
        headline: post.title,
        description,
        mainEntityOfPage: {
          '@type': 'WebPage',
          '@id': canonical,
        },
        author: { '@id': `${SITE_ORIGIN}/#organization` },
        publisher: { '@id': `${SITE_ORIGIN}/#organization` },
        inLanguage: 'id-ID',
      };
      if (post.updated_at) {
        blogPosting.dateModified = post.updated_at;
        blogPosting.datePublished = post.updated_at;
      }
      if (ogImage) {
        blogPosting.image = ogImage;
      }

      const bodyHtml = renderMarkdownToSafeHtml(post.body || post.paragraphs);

      const breadcrumbSchema = buildBreadcrumbSchema(
        [
          { name: 'Beranda', item: `${SITE_ORIGIN}/` },
          { name: 'Blog', item: `${SITE_ORIGIN}/blog` },
          { name: post.title, item: canonical },
        ],
        `${canonical}#breadcrumb`
      );

      return {
        title,
        description,
        canonical,
        ogType: 'article',
        ogImage,
        jsonLd: {
          '@context': 'https://schema.org',
          '@graph': [orgSchema, breadcrumbSchema, blogPosting],
        },
        noscriptHtml:
          `<main>` +
          `<article>` +
          `<h1>${escapeHtml(post.title)}</h1>` +
          (post.summary ? `<p><strong>${escapeHtml(post.summary)}</strong></p>` : '') +
          bodyHtml +
          `</article>` +
          buildCommonFooterNoscript() +
          `</main>`,
      };
    }

    const fallbackBreadcrumb = buildBreadcrumbSchema(
      [
        { name: 'Beranda', item: `${SITE_ORIGIN}/` },
        { name: 'Blog', item: `${SITE_ORIGIN}/blog` },
        { name: 'Artikel Blog', item: canonical },
      ],
      `${canonical}#breadcrumb`
    );

    return {
      title: 'Artikel Blog — LPK Libra Ngawi',
      description: 'Artikel panduan Microsoft Office, Google Workspace, ERP/Koperasi, dan Robotika dari LPK Libra Ngawi.',
      canonical,
      ogType: 'article',
      ogImage: buildOgImageUrl(firstPromoImage),
      jsonLd: {
        '@context': 'https://schema.org',
        '@graph': [orgSchema, fallbackBreadcrumb],
      },
      noscriptHtml:
        `<main>` +
        `<h1>Artikel Blog LPK Libra Ngawi</h1>` +
        `<p>Jelajahi artikel panduan karier, bisnis, dan robotika di <a href="/blog">halaman Blog LPK Libra</a>.</p>` +
        buildCommonFooterNoscript() +
        `</main>`,
    };
  }

  // 2. Halaman Perkantoran & Bisnis: /perkantoran-bisnis
  if (normPath === '/perkantoran-bisnis') {
    const title = 'Kursus Perkantoran Modern & Aplikasi Bisnis (ERP, Toserba, Koperasi) — LPK Libra Ngawi';
    const description =
      'Pelatihan kilat 2 minggu Microsoft Office, Google Workspace, dan Aplikasi Bisnis (POS Toserba, Pembukuan Koperasi & SHU, ERP) di Ngawi. Maks. 8 peserta, laptop disediakan.';
    const mainImage =
      data.mainPromosAndPackages.find((p) => isSafeImageUrl(p.image_url))?.image_url ||
      firstPromoImage;
    const ogImage = buildOgImageUrl(mainImage);

    const courseOffice = buildCourseSchema({
      id: 'perkantoran-modern',
      name: PRIORITY_1A.title,
      description: `${PRIORITY_1A.tagline} ${PRIORITY_1A.audience}`,
      url: `${SITE_ORIGIN}/perkantoran-bisnis#perkantoran`,
      packages: officePackages.length > 0 ? officePackages : data.mainPromosAndPackages,
      courseWorkload: 'P2W',
    });

    const courseBusiness = buildCourseSchema({
      id: 'aplikasi-bisnis-erp',
      name: PRIORITY_1B.title,
      description: `${PRIORITY_1B.tagline} ${PRIORITY_1B.audience}`,
      url: `${SITE_ORIGIN}/perkantoran-bisnis#bisnis`,
      packages: businessPackages.length > 0 ? businessPackages : data.mainPromosAndPackages,
      courseWorkload: 'P2W',
    });

    const breadcrumbSchema = buildBreadcrumbSchema(
      [
        { name: 'Beranda', item: `${SITE_ORIGIN}/` },
        { name: 'Perkantoran & Bisnis', item: canonical },
      ],
      `${canonical}#breadcrumb`
    );

    return {
      title,
      description,
      canonical,
      ogType: 'website',
      ogImage,
      jsonLd: {
        '@context': 'https://schema.org',
        '@graph': [orgSchema, breadcrumbSchema, courseOffice, courseBusiness],
      },
      noscriptHtml:
        `<main>` +
        `<h1>Perkantoran Modern &amp; Aplikasi Bisnis — LPK Libra Ngawi</h1>` +
        `<p>${escapeHtml(description)}</p>` +
        (data.mainPromosAndPackages.length > 0
          ? `<section><h2>Paket Biaya &amp; Promo Aktif</h2>${buildPackagesNoscriptList(data.mainPromosAndPackages)}</section>`
          : '') +
        `<section><h2>${escapeHtml(PRIORITY_1A.title)}</h2><p>${escapeHtml(PRIORITY_1A.tagline)}</p><ul>${PRIORITY_1A.highlights.map((h) => `<li>${escapeHtml(h)}</li>`).join('')}</ul></section>` +
        `<section><h2>${escapeHtml(PRIORITY_1B.title)}</h2><p>${escapeHtml(PRIORITY_1B.tagline)}</p><ul>${PRIORITY_1B.highlights.map((h) => `<li>${escapeHtml(h)}</li>`).join('')}</ul></section>` +
        buildCommonFooterNoscript() +
        `</main>`,
    };
  }

  // 3. Halaman Robotika: /robotika
  if (normPath === '/robotika') {
    const title = 'Kelas & Ekskul Robotika Pelajar, Otomasi Custom & Kit Belajar — LPK Libra Ngawi';
    const description =
      'Kelas & kemitraan ekstrakurikuler robotika SD–SMK di Ngawi lengkap dengan raport perkembangan dan sertifikat resmi, jasa rancang bangun otomasi, serta kit robotika siap rakit.';
    const roboticsImage =
      data.roboticsPromosAndPackages.find((p) => isSafeImageUrl(p.image_url))?.image_url ||
      firstPromoImage;
    const ogImage = buildOgImageUrl(roboticsImage);

    const courseRobotics = buildCourseSchema({
      id: 'robotika-stem',
      name: ROBOTICS_TIERS.tier1.title,
      description: ROBOTICS_TIERS.tier1.desc,
      url: `${SITE_ORIGIN}/robotika`,
      packages: data.roboticsPromosAndPackages,
      courseWorkload: 'P1M',
    });

    const breadcrumbSchema = buildBreadcrumbSchema(
      [
        { name: 'Beranda', item: `${SITE_ORIGIN}/` },
        { name: 'Robotika', item: canonical },
      ],
      `${canonical}#breadcrumb`
    );

    return {
      title,
      description,
      canonical,
      ogType: 'website',
      ogImage,
      jsonLd: {
        '@context': 'https://schema.org',
        '@graph': [orgSchema, breadcrumbSchema, courseRobotics],
      },
      noscriptHtml:
        `<main>` +
        `<h1>${escapeHtml(ROBOTICS_TIERS.tier1.title)} — LPK Libra Ngawi</h1>` +
        `<p>${escapeHtml(ROBOTICS_TIERS.tier1.desc)}</p>` +
        `<ul>${ROBOTICS_TIERS.tier1.points.map((pt) => `<li>${escapeHtml(pt)}</li>`).join('')}</ul>` +
        (data.roboticsPromosAndPackages.length > 0
          ? `<section><h2>Paket Biaya &amp; Promo Robotika Aktif</h2>${buildPackagesNoscriptList(data.roboticsPromosAndPackages)}</section>`
          : '') +
        `<section><h2>${escapeHtml(ROBOTICS_TIERS.tier2.title)}</h2><p>${escapeHtml(ROBOTICS_TIERS.tier2.desc)}</p></section>` +
        buildCommonFooterNoscript() +
        `</main>`,
    };
  }

  // 4. Halaman Daftar Blog: /blog
  if (normPath === '/blog') {
    const title = 'Blog & Panduan Karier, Bisnis, dan Robotika — LPK Libra Ngawi';
    const description =
      'Artikel praktis seputar Microsoft Excel & Google Workspace, pembukuan toserba dan koperasi, sertifikasi kerja, serta edukasi robotika di Ngawi.';
    const blogImage =
      data.blogs.find((b) => isSafeImageUrl(b.image_url))?.image_url || firstPromoImage;
    const ogImage = buildOgImageUrl(blogImage);

    const breadcrumbSchema = buildBreadcrumbSchema(
      [
        { name: 'Beranda', item: `${SITE_ORIGIN}/` },
        { name: 'Blog', item: canonical },
      ],
      `${canonical}#breadcrumb`
    );

    return {
      title,
      description,
      canonical,
      ogType: 'website',
      ogImage,
      jsonLd: {
        '@context': 'https://schema.org',
        '@graph': [orgSchema, breadcrumbSchema],
      },
      noscriptHtml:
        `<main>` +
        `<h1>Blog &amp; Panduan Praktis LPK Libra Ngawi</h1>` +
        `<p>${escapeHtml(description)}</p>` +
        `<ul>${data.blogs
          .slice(0, 20)
          .map(
            (b) =>
              `<li><a href="/blog/${encodeURIComponent(b.slug)}">${escapeHtml(b.title)}</a> — ${escapeHtml(truncateText(b.summary, 140))}</li>`
          )
          .join('')}</ul>` +
        buildCommonFooterNoscript() +
        `</main>`,
    };
  }

  // 5. Halaman Marketplace: /marketplace
  if (normPath === '/marketplace') {
    const title = 'Kreasi Alumni & Kit Robotika Siap Rakit — Marketplace LPK Libra Ngawi';
    const description =
      'Etalase karya aplikasi alumni LPK Libra (kasir toserba, pembukuan koperasi, dasbor kantor) serta katalog kit robotika siap rakit untuk latihan mandiri & ekskul sekolah.';
    const marketImage =
      data.marketplaceItems.find((m) => isSafeImageUrl(m.image_url))?.image_url ||
      firstPromoImage;
    const ogImage = buildOgImageUrl(marketImage);

    const itemListSchema = {
      '@type': 'ItemList',
      '@id': `${SITE_ORIGIN}/marketplace#itemlist`,
      name: 'Katalog Kreasi Alumni & Kit Robotika LPK Libra Ngawi',
      numberOfItems: data.marketplaceItems.length,
      itemListElement: data.marketplaceItems.slice(0, 30).map((item, idx) => {
        const productImage = buildOgImageUrl(item.image_url);
        const product = {
          '@type': 'Product',
          name: item.title,
          category: item.category,
          description: truncateText(item.summary, 200),
          brand: { '@id': `${SITE_ORIGIN}/#organization` },
          url: `${SITE_ORIGIN}/marketplace#${encodeURIComponent(item.slug)}`,
          offers: {
            '@type': 'Offer',
            priceCurrency: 'IDR',
            availability: 'https://schema.org/InStock',
            url: `${SITE_ORIGIN}/marketplace#${encodeURIComponent(item.slug)}`,
          },
        };
        const parsedPrice = parseIdrPrice(item.summary);
        if (parsedPrice !== null) {
          product.offers.price = parsedPrice;
        }
        if (productImage) {
          product.image = productImage;
        }
        return {
          '@type': 'ListItem',
          position: idx + 1,
          item: product,
        };
      }),
    };

    const breadcrumbSchema = buildBreadcrumbSchema(
      [
        { name: 'Beranda', item: `${SITE_ORIGIN}/` },
        { name: 'Kreasi Alumni & Kit Robotika', item: canonical },
      ],
      `${canonical}#breadcrumb`
    );

    return {
      title,
      description,
      canonical,
      ogType: 'website',
      ogImage,
      jsonLd: {
        '@context': 'https://schema.org',
        '@graph': [orgSchema, breadcrumbSchema, itemListSchema],
      },
      noscriptHtml:
        `<main>` +
        `<h1>Kreasi Alumni &amp; Kit Robotika LPK Libra Ngawi</h1>` +
        `<p>${escapeHtml(description)}</p>` +
        `<ul>${data.marketplaceItems
          .slice(0, 20)
          .map(
            (item) =>
              `<li><strong>${escapeHtml(item.title)}</strong> (${escapeHtml(item.category)}): ${escapeHtml(item.summary)}</li>`
          )
          .join('')}</ul>` +
        buildCommonFooterNoscript() +
        `</main>`,
    };
  }

  // 6. Halaman Cek Sertifikat: /cek-sertifikat
  if (normPath === '/cek-sertifikat') {
    const title = 'Cek Keaslian Sertifikat Online — LPK Libra Ngawi';
    const description =
      'Verifikasi keaslian sertifikat pelatihan komputer, aplikasi bisnis, dan robotika LPK Libra Computer Ngawi secara online untuk HRD perusahaan dan instansi.';
    const breadcrumbSchema = buildBreadcrumbSchema(
      [
        { name: 'Beranda', item: `${SITE_ORIGIN}/` },
        { name: 'Cek Keaslian Sertifikat', item: canonical },
      ],
      `${canonical}#breadcrumb`
    );
    const howToSchema = buildCertificateHowToSchema();

    return {
      title,
      description,
      canonical,
      ogType: 'website',
      ogImage: buildOgImageUrl(firstPromoImage),
      jsonLd: {
        '@context': 'https://schema.org',
        '@graph': [orgSchema, breadcrumbSchema, howToSchema],
      },
      noscriptHtml:
        `<main>` +
        `<h1>Cek Keaslian Sertifikat Online LPK Libra Ngawi</h1>` +
        `<p>${escapeHtml(description)}</p>` +
        `<section><h2>Cara Cek Keaslian Sertifikat dalam 3 Langkah</h2><ol>` +
        `<li>Buka halaman resmi <a href="/cek-sertifikat">lpklibra.com/cek-sertifikat</a> atau pindai QR code pada lembar sertifikat.</li>` +
        `<li>Masukkan Nomor Sertifikat resmi yang tertera pada dokumen sertifikat (contoh: LBR-2026-0001).</li>` +
        `<li>Klik tombol Cek Keaslian Sertifikat untuk melihat nama lulusan, program pelatihan, tanggal terbit, dan rincian modul kompetensi.</li>` +
        `</ol></section>` +
        `<p>Aktifkan JavaScript untuk memeriksa nomor sertifikat secara langsung atau hubungi admin WhatsApp ${escapeHtml(SITE.whatsappDisplay)} untuk verifikasi manual.</p>` +
        buildCommonFooterNoscript() +
        `</main>`,
    };
  }

  // 7. Beranda: /
  const homeTitle = 'LPK Libra Ngawi — Kursus Perkantoran Modern, Aplikasi Bisnis & Robotika';
  const homeDescription =
    'LPK Libra (Libra Computer Ngawi) — Pelatihan kilat 2 minggu Microsoft Office & Google Workspace, Aplikasi Bisnis (ERP, Toserba & Koperasi), serta Kelas & Ekskul Robotika. Kelas maks. 8 peserta, laptop disediakan, 2.500+ alumni.';
  const ogImage = buildOgImageUrl(firstPromoImage);

  const courseOffice = buildCourseSchema({
    id: 'perkantoran-modern',
    name: PRIORITY_1A.title,
    description: `${PRIORITY_1A.tagline} ${PRIORITY_1A.audience}`,
    url: `${SITE_ORIGIN}/perkantoran-bisnis#perkantoran`,
    packages: officePackages.length > 0 ? officePackages : data.mainPromosAndPackages,
    courseWorkload: 'P2W',
  });

  const courseBusiness = buildCourseSchema({
    id: 'aplikasi-bisnis-erp',
    name: PRIORITY_1B.title,
    description: `${PRIORITY_1B.tagline} ${PRIORITY_1B.audience}`,
    url: `${SITE_ORIGIN}/perkantoran-bisnis#bisnis`,
    packages: businessPackages.length > 0 ? businessPackages : data.mainPromosAndPackages,
    courseWorkload: 'P2W',
  });

  const courseRobotics = buildCourseSchema({
    id: 'robotika-stem',
    name: ROBOTICS_TIERS.tier1.title,
    description: ROBOTICS_TIERS.tier1.desc,
    url: `${SITE_ORIGIN}/robotika`,
    packages: data.roboticsPromosAndPackages,
    courseWorkload: 'P1M',
  });

  const allActivePackages = [...data.promos, ...data.packages];

  return {
    title: homeTitle,
    description: homeDescription,
    canonical: `${SITE_ORIGIN}/`,
    ogType: 'website',
    ogImage,
    jsonLd: {
      '@context': 'https://schema.org',
      '@graph': [orgSchema, courseOffice, courseBusiness, courseRobotics, buildFaqSchema()],
    },
    noscriptHtml:
      `<main>` +
      `<h1>LPK Libra Computer Ngawi — Kursus Perkantoran Modern, Aplikasi Bisnis &amp; Robotika</h1>` +
      `<p>${escapeHtml(homeDescription)}</p>` +
      (allActivePackages.length > 0
        ? `<section><h2>Program &amp; Promo Aktif Terbaru</h2>${buildPackagesNoscriptList(allActivePackages)}</section>`
        : '') +
      `<section><h2>Program Utama</h2><ul>` +
      `<li><strong>${escapeHtml(PRIORITY_1A.title)}</strong>: ${escapeHtml(PRIORITY_1A.tagline)}</li>` +
      `<li><strong>${escapeHtml(PRIORITY_1B.title)}</strong>: ${escapeHtml(PRIORITY_1B.tagline)}</li>` +
      `<li><strong>${escapeHtml(ROBOTICS_TIERS.tier1.title)}</strong>: ${escapeHtml(ROBOTICS_TIERS.tier1.desc)}</li>` +
      `</ul></section>` +
      `<section><h2>Pertanyaan Umum (FAQ)</h2><ul>${FAQS.map(
        (f) => `<li><strong>${escapeHtml(f.q)}</strong> ${escapeHtml(f.a)}</li>`
      ).join('')}</ul></section>` +
      buildCommonFooterNoscript() +
      `</main>`,
  };
}
