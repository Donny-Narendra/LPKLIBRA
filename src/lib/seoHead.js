import { useEffect } from 'react';
import { SITE } from '../data/siteContent';

const SITE_ORIGIN = (SITE.domain || 'https://lpklibra.com').replace(/\/+$/, '');

function normalizeCanonicalUrl(path) {
  if (!path || path === '/') {
    return `${SITE_ORIGIN}/`;
  }
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${SITE_ORIGIN}${normalized.replace(/\/+$/, '') || '/'}`;
}

function upsertMetaDescription(content) {
  if (typeof document === 'undefined' || !content) return;
  let meta = document.head.querySelector('meta[name="description"]');
  if (!meta) {
    meta = document.createElement('meta');
    meta.setAttribute('name', 'description');
    document.head.appendChild(meta);
  }
  meta.setAttribute('content', content);
}

function upsertCanonicalLink(href) {
  if (typeof document === 'undefined' || !href) return;
  let link = document.head.querySelector('link[rel="canonical"]');
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', href);
}

/**
 * Menyelaraskan document.title, <meta name="description">, dan <link rel="canonical">
 * saat pengunjung berpindah rute secara client-side di React agar konsisten dengan Edge SEO Middleware.
 */
export function useSeoHead({ title, description, path = '/' }) {
  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (title) {
      document.title = title;
    }
    if (description) {
      upsertMetaDescription(description);
    }
    upsertCanonicalLink(normalizeCanonicalUrl(path));
  }, [title, description, path]);
}
