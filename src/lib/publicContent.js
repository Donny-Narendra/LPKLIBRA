import { useEffect, useState } from 'react';
import {
  areSiteBrandingsEqual,
  BRANDING_UPDATED_EVENT,
  DEFAULT_SITE_BRANDING,
  getSiteBranding,
  readCachedSiteBranding,
  SITE_BRANDING_SLUG,
  writeCachedSiteBranding,
} from './branding';

const EMPTY_ITEMS = Object.freeze({
  blog: [],
  kreasi_alumni: [],
  custom_project: [],
  kit_robotika: [],
  promo: [],
  paket_harga: [],
  testimoni: [],
  mitra_sekolah: [],
});

const EMPTY_SNAPSHOT = Object.freeze({
  published: false,
  publish_version: 0,
  published_at: null,
  branding: null,
  items: EMPTY_ITEMS,
});

let cachedSnapshot = null;
let inFlightPromise = null;

function toArray(value) {
  return Array.isArray(value) ? value : [];
}

function filterPublicBucket(value) {
  return toArray(value).filter((item) => item && item.slug !== SITE_BRANDING_SLUG);
}

function findBrandingInRawItems(rawItems) {
  for (const value of Object.values(rawItems)) {
    if (Array.isArray(value)) {
      const found = value.find((item) => item && item.slug === SITE_BRANDING_SLUG);
      if (found) return found;
    }
  }
  return null;
}

function normalizeSnapshot(payload) {
  if (!payload || typeof payload !== 'object') {
    return EMPTY_SNAPSHOT;
  }

  const rawItems = payload.items && typeof payload.items === 'object' ? payload.items : {};
  const branding =
    payload.branding && typeof payload.branding === 'object'
      ? payload.branding
      : findBrandingInRawItems(rawItems);

  return {
    published: Boolean(payload.published),
    publish_version: Number(payload.publish_version) || 0,
    published_at: typeof payload.published_at === 'string' ? payload.published_at : null,
    branding: branding || null,
    items: {
      blog: filterPublicBucket(rawItems.blog),
      kreasi_alumni: filterPublicBucket(rawItems.kreasi_alumni),
      custom_project: filterPublicBucket(rawItems.custom_project),
      kit_robotika: filterPublicBucket(rawItems.kit_robotika),
      promo: filterPublicBucket(rawItems.promo),
      paket_harga: filterPublicBucket(rawItems.paket_harga),
      testimoni: filterPublicBucket(rawItems.testimoni),
      mitra_sekolah: filterPublicBucket(rawItems.mitra_sekolah),
    },
  };
}

/**
 * Mengambil snapshot konten publik terbit dari Cloudflare Edge Cache (0 Read D1).
 * Menggunakan deduplikasi promise in-memory agar navigasi antarhalaman publik
 * cukup memanggil endpoint sekali per sesi tab browser.
 */
export function fetchPublishedPublicContent({ force = false } = {}) {
  if (!force && cachedSnapshot) {
    return Promise.resolve(cachedSnapshot);
  }

  if (!force && inFlightPromise) {
    return inFlightPromise;
  }

  const request = (async () => {
    try {
      const response = await fetch('/api/public/content', {
        headers: { Accept: 'application/json' },
      });

      if (!response.ok) {
        return EMPTY_SNAPSHOT;
      }

      const contentType = response.headers.get('content-type') || '';
      if (!contentType.toLowerCase().includes('application/json')) {
        return EMPTY_SNAPSHOT;
      }

      const payload = await response.json();
      const normalized = normalizeSnapshot(payload);
      cachedSnapshot = normalized;
      if (normalized.published || normalized.branding) {
        writeCachedSiteBranding(getSiteBranding(normalized));
      }
      return normalized;
    } catch {
      return EMPTY_SNAPSHOT;
    } finally {
      inFlightPromise = null;
    }
  })();

  inFlightPromise = request;
  return request;
}

export const GOOGLE_REVIEWS_SLUG = 'google-reviews-url';

/**
 * Memvalidasi URL gambar agar hanya mengizinkan path relatif aman ('/')
 * atau protokol HTTP/HTTPS. Menolak skema berbahaya seperti javascript:/data:.
 */
export function isSafeImageUrl(url) {
  if (typeof url !== 'string') {
    return false;
  }
  const trimmed = url.trim();
  if (!trimmed) {
    return false;
  }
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

/**
 * Memvalidasi URL eksternal ketat yang wajib memakai protokol https://
 * (menolak javascript:, data:, http:, dan path relatif).
 */
export function isSafeHttpsUrl(url) {
  if (typeof url !== 'string') {
    return false;
  }
  const trimmed = url.trim();
  if (!trimmed) {
    return false;
  }
  const lower = trimmed.toLowerCase();
  if (lower.startsWith('javascript:') || lower.startsWith('data:')) {
    return false;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Memisahkan record khusus `google-reviews-url` dari daftar kutipan testimoni alumni,
 * sekaligus mengembalikan URL Google Bisnis yang aman (atau fallback default).
 */
export function extractTestimonialsAndGoogleReviewsUrl(testimoniItems, fallbackUrl = '') {
  const list = Array.isArray(testimoniItems) ? testimoniItems : [];
  const testimonials = [];
  let customUrl = '';

  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    if (item.slug === GOOGLE_REVIEWS_SLUG) {
      if (!customUrl && isSafeHttpsUrl(item.summary)) {
        customUrl = item.summary.trim();
      }
      continue;
    }
    testimonials.push(item);
  }

  return {
    testimonials,
    googleReviewsUrl: customUrl || fallbackUrl,
  };
}

/**
 * Memecah isi teks artikel/deskripsi menjadi daftar paragraf bersih tanpa HTML mentah.
 */
export function splitParagraphs(text) {
  if (typeof text !== 'string') {
    return [];
  }
  return text
    .split(/\r?\n\s*\r?\n|\r?\n/)
    .map((part) => part.trim())
    .filter(Boolean);
}

/**
 * Memastikan item konten publik valid dan berstatus 'terbit'
 * (payload Edge Cache umumnya hanya berisi item terbit, namun pemeriksaan ini
 * tetap menjaga keamanan jika properti `status` turut disertakan).
 */
export function isPublishedItem(item) {
  if (!item || typeof item !== 'object') {
    return false;
  }
  if (typeof item.status === 'string' && item.status.trim() !== '') {
    return item.status.trim() === 'terbit';
  }
  return true;
}

/**
 * Mengambil seluruh item promo aktif berstatus 'terbit'.
 */
export function getActivePromos(items) {
  return toArray(items?.promo)
    .filter((item) => isPublishedItem(item))
    .map((item) => ({ ...item, content_type: item.content_type || 'promo' }));
}

/**
 * Mengambil item paket_harga (dan opsional promo) berstatus 'terbit'
 * untuk jalur perkantoran, bisnis_erp, atau umum (tidak dibatasi ke robotika).
 */
export function getMainPackagesAndPromos(items, { includePromos = true } = {}) {
  const packages = toArray(items?.paket_harga)
    .filter((item) => isPublishedItem(item) && item.track_code !== 'robotika')
    .map((item) => ({ ...item, content_type: item.content_type || 'paket_harga' }));

  if (!includePromos) {
    return packages;
  }

  const promos = toArray(items?.promo)
    .filter((item) => isPublishedItem(item) && item.track_code !== 'robotika')
    .map((item) => ({ ...item, content_type: item.content_type || 'promo' }));

  return [...promos, ...packages];
}

/**
 * Mengambil item paket_harga berstatus 'terbit' khusus jalur robotika.
 */
export function getRoboticsPackages(items) {
  return toArray(items?.paket_harga)
    .filter((item) => isPublishedItem(item) && item.track_code === 'robotika')
    .map((item) => ({ ...item, content_type: item.content_type || 'paket_harga' }));
}

/**
 * Mengambil gabungan promo aktif dan paket_harga berstatus 'terbit'
 * khusus jalur robotika untuk ditampilkan pada halaman /robotika.
 */
export function getRoboticsPackagesAndPromos(items) {
  const promos = toArray(items?.promo)
    .filter((item) => isPublishedItem(item) && item.track_code === 'robotika')
    .map((item) => ({ ...item, content_type: item.content_type || 'promo' }));

  const packages = getRoboticsPackages(items);

  return [...promos, ...packages];
}

/**
 * Mengembalikan URL halaman detail program beserta anchor `#promo` sesuai track_code.
 */
export function getPackageDetailUrl(trackCode) {
  if (trackCode === 'robotika') {
    return '/robotika#promo';
  }
  return '/perkantoran-bisnis#promo';
}

/**
 * Mengambil pasangan promo/paket aktif terbaik dari jalur Perkantoran/Bisnis dan Robotika
 * secara berselang-seling agar tampil berdampingan rapi pada grid 2 kolom Beranda.
 */
export function getHomeTeaserPackages(items) {
  const mainList = getMainPackagesAndPromos(items, { includePromos: true });
  const roboticsList = getRoboticsPackagesAndPromos(items);
  const merged = [];
  const maxLen = Math.max(mainList.length, roboticsList.length);

  for (let i = 0; i < maxLen; i += 1) {
    if (i < mainList.length) {
      merged.push(mainList[i]);
    }
    if (i < roboticsList.length) {
      merged.push(roboticsList[i]);
    }
  }

  return merged;
}

/**
 * Memetakan kode jalur program ke intent pesan WhatsApp otomatis LPK Libra.
 */
export function trackToWaIntent(trackCode) {
  switch (trackCode) {
    case 'perkantoran':
      return 'office';
    case 'bisnis_erp':
      return 'bisnis';
    case 'robotika':
      return 'robotika_kelas';
    default:
      return 'office';
  }
}

/**
 * Memetakan kategori konten publik (+ slug & track_code) ke URL tujuan publikasinya
 * di website publik LPK Libra.
 */
export function getPublicContentUrl({ content_type, slug = '', track_code = '' } = {}) {
  const cleanSlug = typeof slug === 'string' ? slug.trim() : '';
  const encodedSlug = cleanSlug ? encodeURIComponent(cleanSlug) : '';

  switch (content_type) {
    case 'blog':
      return encodedSlug ? `/blog/${encodedSlug}` : '/blog';
    case 'kreasi_alumni':
      return encodedSlug
        ? `/marketplace?kategori=kreasi-alumni#${encodedSlug}`
        : '/marketplace?kategori=kreasi-alumni';
    case 'kit_robotika':
      return encodedSlug
        ? `/marketplace?kategori=kit-robotika#${encodedSlug}`
        : '/marketplace?kategori=kit-robotika';
    case 'custom_project':
      return encodedSlug ? `/robotika#${encodedSlug}` : '/robotika#studi-kasus';
    case 'promo':
      return '/#promo-aktif';
    case 'paket_harga':
      if (track_code === 'perkantoran') return '/perkantoran-bisnis#perkantoran';
      if (track_code === 'bisnis_erp') return '/perkantoran-bisnis#bisnis';
      if (track_code === 'robotika') return '/robotika#paket-robotika';
      return '/#paket-harga';
    case 'testimoni':
      return '/#testimoni';
    case 'mitra_sekolah':
      if (track_code === 'robotika') return '/robotika#mitra-sekolah';
      return '/#mitra-sekolah';
    default:
      return '/';
  }
}

/**
 * Hook React untuk membaca konten publik terbit dari Edge Cache sekali saat mount,
 * tanpa polling, heartbeat, atau listener latar belakang lainnya.
 */
export function usePublicContent() {
  const [snapshot, setSnapshot] = useState(() => cachedSnapshot || EMPTY_SNAPSHOT);

  useEffect(() => {
    if (cachedSnapshot) {
      setSnapshot((prev) => (prev === cachedSnapshot ? prev : cachedSnapshot));
      return undefined;
    }

    let active = true;
    fetchPublishedPublicContent().then((data) => {
      if (active) {
        setSnapshot(data);
      }
    });

    return () => {
      active = false;
    };
  }, []);

  return snapshot;
}

/**
 * Hook React untuk membaca branding situs aktif secara reaktif (0 Read D1).
 * Membaca dari cache lokal terlebih dahulu agar tanpa kedip, lalu sinkron
 * dengan snapshot Edge Cache dan event `lpklibra:branding-updated` saat Admin menyimpan.
 */
export function useSiteBranding() {
  const [branding, setBranding] = useState(() => {
    if (cachedSnapshot && (cachedSnapshot.published || cachedSnapshot.branding)) {
      return getSiteBranding(cachedSnapshot);
    }
    return readCachedSiteBranding() || { ...DEFAULT_SITE_BRANDING };
  });

  useEffect(() => {
    let active = true;

    const applyNextBranding = (rawNext) => {
      const next = getSiteBranding(rawNext);
      setBranding((prev) => (areSiteBrandingsEqual(prev, next) ? prev : next));
    };

    const handleUpdated = (event) => {
      if (!active) return;
      if (event?.detail) {
        applyNextBranding(event.detail);
      }
    };

    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      window.addEventListener(BRANDING_UPDATED_EVENT, handleUpdated);
    }

    fetchPublishedPublicContent().then((snapshot) => {
      if (!active) return;
      if (snapshot && (snapshot.published || snapshot.branding)) {
        applyNextBranding(snapshot);
      }
    });

    return () => {
      active = false;
      if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
        window.removeEventListener(BRANDING_UPDATED_EVENT, handleUpdated);
      }
    };
  }, []);

  return branding;
}
