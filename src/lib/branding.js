/**
 * Helper Branding Situs (Identitas Lembaga, Logo & Favicon) — Isomorphic (Browser, Edge, Node).
 *
 * Ketentuan Arsitektur:
 * - Seluruh konfigurasi disimpan dalam 1 record khusus pada tabel `public_contents`
 *   dengan `slug = 'site-branding'` dan `status = 'terbit'`.
 * - DILARANG mengandung import React agar aman diimpor oleh Cloudflare Pages Functions
 *   (`functions/_middleware.js`, `functions/favicon.ico.js`, `functions/api/admin/branding.js`).
 * - Transformasi URL Cloudinary tidak pernah menumpuk segmen transformasi ganda.
 */

export const SITE_BRANDING_SLUG = 'site-branding';
export const BRANDING_LOCAL_CACHE_KEY = 'lpklibra_public_branding_v1';
export const BRANDING_UPDATED_EVENT = 'lpklibra:branding-updated';

export const DEFAULT_SITE_NAME = 'LPK Libra Ngawi';
export const DEFAULT_SITE_TAGLINE = 'Perkantoran, Bisnis & Robotika • Est. 2007';

export const DEFAULT_SITE_BRANDING = Object.freeze({
  siteName: DEFAULT_SITE_NAME,
  tagline: DEFAULT_SITE_TAGLINE,
  logoUrl: '',
  faviconUrl: '',
  useLogoAsFavicon: true,
  effectiveFaviconUrl: '',
});

const UPLOAD_MARKER = '/image/upload/';
const VERSION_SEGMENT_RE = /^v\d+$/;
const TRANSFORM_TOKEN_RE = /^(?:[a-z]{1,3}|fl|if|fn|t)_[^,/]+$/;
const MAX_BRANDING_URL_LENGTH = 500;

function isTransformationSegment(segment) {
  if (!segment || VERSION_SEGMENT_RE.test(segment)) {
    return false;
  }
  const tokens = segment.split(',');
  return tokens.length > 0 && tokens.every((token) => TRANSFORM_TOKEN_RE.test(token));
}

/**
 * Validasi ketat URL aset branding (logo & favicon):
 * Hanya mengizinkan kosong (""), path lokal `/images/...`, atau `https://res.cloudinary.com/...`.
 * Menolak keras `data:`, `javascript:`, `http://`, path traversal, dan host asing.
 */
export function isValidBrandingAssetUrl(rawUrl, { allowEmpty = true } = {}) {
  if (rawUrl === undefined || rawUrl === null) {
    return allowEmpty;
  }
  if (typeof rawUrl !== 'string') {
    return false;
  }
  const trimmed = rawUrl.trim();
  if (trimmed.length === 0) {
    return allowEmpty;
  }
  if (trimmed.length > MAX_BRANDING_URL_LENGTH) {
    return false;
  }
  const lower = trimmed.toLowerCase();
  if (lower.startsWith('data:') || lower.startsWith('javascript:') || lower.startsWith('vbscript:')) {
    return false;
  }
  if (trimmed.startsWith('/images/')) {
    if (
      trimmed.startsWith('//') ||
      trimmed.includes('\\') ||
      trimmed.includes('..') ||
      /[\s<>'"]/.test(trimmed)
    ) {
      return false;
    }
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return (
      parsed.protocol === 'https:' &&
      parsed.hostname.toLowerCase() === 'res.cloudinary.com'
    );
  } catch {
    return false;
  }
}

export function isCloudinaryBrandingUrl(rawUrl) {
  if (!isValidBrandingAssetUrl(rawUrl, { allowEmpty: false })) {
    return false;
  }
  const trimmed = String(rawUrl).trim();
  if (trimmed.startsWith('/images/')) {
    return false;
  }
  try {
    const parsed = new URL(trimmed);
    return (
      parsed.protocol === 'https:' &&
      parsed.hostname.toLowerCase() === 'res.cloudinary.com' &&
      parsed.pathname.includes(UPLOAD_MARKER)
    );
  } catch {
    return false;
  }
}

function applyCloudinaryTransformation(rawUrl, transformation) {
  if (!isValidBrandingAssetUrl(rawUrl, { allowEmpty: false })) {
    return '';
  }
  const trimmed = String(rawUrl).trim();
  if (trimmed.startsWith('/images/')) {
    return trimmed;
  }
  if (!isCloudinaryBrandingUrl(trimmed)) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    const markerIndex = parsed.pathname.indexOf(UPLOAD_MARKER);
    if (markerIndex === -1) {
      return trimmed;
    }

    const prefix = parsed.pathname.slice(0, markerIndex + UPLOAD_MARKER.length);
    const remainder = parsed.pathname.slice(markerIndex + UPLOAD_MARKER.length);
    const segments = remainder.split('/').filter(Boolean);
    if (segments.length === 0) {
      return trimmed;
    }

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

    parsed.pathname = `${prefix}${transformation}/${assetSegments.join('/')}`;
    return parsed.toString();
  } catch {
    return trimmed;
  }
}

/**
 * 1) URL Logo tampilan layar web (`c_limit,h_${height},f_auto,q_auto:best`).
 * URL lokal `/images/...` dikembalikan apa adanya.
 */
export function buildLogoUrl(rawUrl, height = 96) {
  const numericHeight = Number(height);
  const safeHeight =
    Number.isFinite(numericHeight) && numericHeight > 0
      ? Math.min(Math.max(Math.round(numericHeight), 16), 512)
      : 96;
  return applyCloudinaryTransformation(
    rawUrl,
    `c_limit,h_${safeHeight},f_auto,q_auto:best`
  );
}

/**
 * 2) URL Favicon persegi transparan (`c_pad,b_transparent,w_${size},h_${size},f_${format}`).
 * Untuk `png`, otomatis menambahkan `,q_auto:best`.
 */
export function buildFaviconUrl(rawUrl, size = 48, format = 'png') {
  const numericSize = Number(size);
  const safeSize =
    Number.isFinite(numericSize) && numericSize > 0
      ? Math.min(Math.max(Math.round(numericSize), 16), 512)
      : 48;
  const normalizedFormat = String(format || 'png').trim().toLowerCase();
  const safeFormat = normalizedFormat === 'ico' ? 'ico' : 'png';
  const qualitySuffix = safeFormat === 'png' ? ',q_auto:best' : '';
  return applyCloudinaryTransformation(
    rawUrl,
    `c_pad,b_transparent,w_${safeSize},h_${safeSize},f_${safeFormat}${qualitySuffix}`
  );
}

/**
 * 3) URL Logo khusus Kop PDF E-Sertifikat (`c_limit,w_600,h_300,f_png,q_auto:best`).
 * WAJIB `f_png` (BUKAN `f_auto`) agar resolusi cetak tajam, transparansi aman,
 * dan 100% kompatibel dengan generator PDF client-side.
 */
export function buildCertificateLogoUrl(rawUrl) {
  return applyCloudinaryTransformation(
    rawUrl,
    'c_limit,w_600,h_300,f_png,q_auto:best'
  );
}

function parseBrandingBodyJson(rawBody) {
  if (rawBody && typeof rawBody === 'object' && !Array.isArray(rawBody)) {
    return rawBody;
  }
  if (typeof rawBody !== 'string' || rawBody.trim().length === 0) {
    return {};
  }
  try {
    const parsed = JSON.parse(rawBody);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function findBrandingRecord(contents) {
  if (!contents) return null;

  if (Array.isArray(contents)) {
    return contents.find((row) => row && row.slug === SITE_BRANDING_SLUG) || null;
  }

  if (typeof contents === 'object') {
    if (contents.slug === SITE_BRANDING_SLUG) {
      return contents;
    }

    if (contents.branding && typeof contents.branding === 'object') {
      return contents.branding;
    }

    const buckets =
      contents.items && typeof contents.items === 'object' ? contents.items : contents;

    for (const value of Object.values(buckets)) {
      if (Array.isArray(value)) {
        const found = value.find((row) => row && row.slug === SITE_BRANDING_SLUG);
        if (found) return found;
      }
    }
  }

  return null;
}

/**
 * Normalisasi objek branding mentah (baik dari record D1/Edge Cache maupun objek UI/cache lokal)
 * menjadi objek bersih dengan default aman.
 */
export function normalizeSiteBranding(raw) {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_SITE_BRANDING };
  }

  const rawName =
    typeof raw.siteName === 'string'
      ? raw.siteName
      : typeof raw.site_name === 'string'
        ? raw.site_name
        : typeof raw.title === 'string'
          ? raw.title
          : '';
  const trimmedName = rawName.trim().slice(0, 60);
  const siteName = trimmedName.length >= 2 ? trimmedName : DEFAULT_SITE_NAME;

  const hasExplicitTagline =
    typeof raw.tagline === 'string' ||
    (raw.body !== undefined && raw.body !== null);
  const bodyObj = parseBrandingBodyJson(raw.body);
  const rawTagline =
    typeof raw.tagline === 'string'
      ? raw.tagline
      : typeof bodyObj.tagline === 'string'
        ? bodyObj.tagline
        : hasExplicitTagline
          ? ''
          : DEFAULT_SITE_TAGLINE;
  const tagline = rawTagline.trim().slice(0, 120);

  const rawLogo =
    typeof raw.logoUrl === 'string'
      ? raw.logoUrl
      : typeof raw.logo_url === 'string'
        ? raw.logo_url
        : typeof raw.image_url === 'string'
          ? raw.image_url
          : '';
  const logoUrl = isValidBrandingAssetUrl(rawLogo, { allowEmpty: false })
    ? rawLogo.trim()
    : '';

  const rawFavicon =
    typeof raw.faviconUrl === 'string'
      ? raw.faviconUrl
      : typeof raw.favicon_url === 'string'
        ? raw.favicon_url
        : typeof raw.summary === 'string'
          ? raw.summary
          : '';
  const faviconUrl = isValidBrandingAssetUrl(rawFavicon, { allowEmpty: false })
    ? rawFavicon.trim()
    : '';

  let useLogoAsFavicon = true;
  if (typeof raw.useLogoAsFavicon === 'boolean') {
    useLogoAsFavicon = raw.useLogoAsFavicon;
  } else if (typeof raw.use_logo_as_favicon === 'boolean') {
    useLogoAsFavicon = raw.use_logo_as_favicon;
  } else if (typeof bodyObj.use_logo_as_favicon === 'boolean') {
    useLogoAsFavicon = bodyObj.use_logo_as_favicon;
  }

  const effectiveFaviconUrl = faviconUrl || (useLogoAsFavicon ? logoUrl : '');

  return {
    siteName,
    tagline,
    logoUrl,
    faviconUrl,
    useLogoAsFavicon,
    effectiveFaviconUrl,
  };
}

/**
 * Mengekstrak konfigurasi branding dari snapshot konten publik (`public:contents_v1`),
 * array baris `public_contents`, atau peta bucket `items`.
 */
export function getSiteBranding(contents) {
  if (!contents) {
    return { ...DEFAULT_SITE_BRANDING };
  }

  // Jika sudah berbentuk objek branding bersih (punya siteName/site_name tanpa slug)
  if (
    typeof contents === 'object' &&
    !Array.isArray(contents) &&
    !contents.items &&
    !contents.branding &&
    (typeof contents.siteName === 'string' || typeof contents.site_name === 'string')
  ) {
    return normalizeSiteBranding(contents);
  }

  const record = findBrandingRecord(contents);
  if (!record) {
    return { ...DEFAULT_SITE_BRANDING };
  }

  return normalizeSiteBranding(record);
}

/**
 * Baca cache lokal non-sensitif untuk branding situs (0 Read D1).
 * Mengembalikan `null` bila belum pernah tersimpan di browser.
 */
export function readCachedSiteBranding() {
  if (typeof window === 'undefined' || !window.localStorage) {
    return null;
  }
  try {
    const raw = window.localStorage.getItem(BRANDING_LOCAL_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    return normalizeSiteBranding(parsed);
  } catch {
    return null;
  }
}

/**
 * Membandingkan dua objek branding berdasarkan nilai (bukan referensi objek)
 * agar state React dan sinkronisasi cache bersifat idempoten tanpa re-render berulang.
 */
export function areSiteBrandingsEqual(a, b) {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  return (
    a.siteName === b.siteName &&
    a.tagline === b.tagline &&
    a.logoUrl === b.logoUrl &&
    a.faviconUrl === b.faviconUrl &&
    Boolean(a.useLogoAsFavicon) === Boolean(b.useLogoAsFavicon) &&
    a.effectiveFaviconUrl === b.effectiveFaviconUrl
  );
}

/**
 * Simpan metadata branding non-sensitif ke cache lokal browser dan siarkan event pembaruan
 * hanya apabila nilai branding benar-benar berubah (idempoten, anti infinite loop).
 */
export function writeCachedSiteBranding(branding) {
  const normalized = normalizeSiteBranding(branding);
  if (typeof window === 'undefined') {
    return normalized;
  }

  const existing = readCachedSiteBranding();
  if (existing && areSiteBrandingsEqual(existing, normalized)) {
    return normalized;
  }

  try {
    window.localStorage?.setItem(BRANDING_LOCAL_CACHE_KEY, JSON.stringify(normalized));
  } catch {
    // Abaikan kegagalan storage (mis. private browsing)
  }
  try {
    if (typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
      window.dispatchEvent(new CustomEvent(BRANDING_UPDATED_EVENT, { detail: normalized }));
    }
  } catch {
    // Abaikan bila CustomEvent tidak tersedia
  }
  return normalized;
}

function upsertHeadLink(doc, selector, attrs) {
  let el = doc.head.querySelector(selector);
  if (!el) {
    el = doc.createElement('link');
    doc.head.appendChild(el);
  }
  for (const [key, value] of Object.entries(attrs)) {
    if (value === null || value === undefined || value === '') {
      if (el.hasAttribute(key)) {
        el.removeAttribute(key);
      }
    } else if (el.getAttribute(key) !== value) {
      el.setAttribute(key, value);
    }
  }
}

/**
 * Memperbarui tag `<link rel="icon">` di DOM secara aman dan idempoten.
 * Tidak memodifikasi DOM apabila URL favicon aktif tidak berubah.
 */
export function syncDocumentFavicons(branding) {
  if (typeof document === 'undefined' || !document.head) {
    return;
  }
  const resolved = normalizeSiteBranding(branding);
  const sourceUrl = resolved.effectiveFaviconUrl;

  if (!sourceUrl) {
    const managedLinks = document.head.querySelectorAll('link[data-lpk-branding-icon="1"]');
    if (managedLinks.length > 0) {
      managedLinks.forEach((node) => node.remove());
    }
    return;
  }

  const icon48 = buildFaviconUrl(sourceUrl, 48, 'png');
  const icon192 = buildFaviconUrl(sourceUrl, 192, 'png');
  const apple180 = buildFaviconUrl(sourceUrl, 180, 'png');

  upsertHeadLink(document, 'link[rel="icon"][sizes="48x48"]', {
    rel: 'icon',
    type: 'image/png',
    sizes: '48x48',
    href: icon48,
    'data-lpk-branding-icon': '1',
  });

  upsertHeadLink(document, 'link[rel="icon"][sizes="192x192"]', {
    rel: 'icon',
    type: 'image/png',
    sizes: '192x192',
    href: icon192,
    'data-lpk-branding-icon': '1',
  });

  upsertHeadLink(document, 'link[rel="apple-touch-icon"]', {
    rel: 'apple-touch-icon',
    sizes: '180x180',
    href: apple180,
    'data-lpk-branding-icon': '1',
  });

  upsertHeadLink(document, 'link[rel="shortcut icon"]', {
    rel: 'shortcut icon',
    href: '/favicon.ico',
    'data-lpk-branding-icon': '1',
  });
}
