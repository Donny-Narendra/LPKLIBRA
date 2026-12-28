import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { MARKETPLACE_CATEGORIES, MARKETPLACE_ITEMS } from '../data/marketplaceItems';
import { waUrl } from '../data/siteContent';
import {
  isSafeImageUrl,
  splitParagraphs,
  usePublicContent,
} from '../lib/publicContent';
import ResponsiveImage from '../components/ResponsiveImage';
import MarkdownRenderer from '../components/MarkdownRenderer';
import { stripMarkdown } from '../lib/markdownText';
import { useSeoHead } from '../lib/seoHead';

function trackBadgeForCode(trackCode, isKit) {
  if (isKit || trackCode === 'robotika') {
    return {
      label: 'Robotika',
      className: 'bg-status-greenSoft text-status-green border-emerald-200/70',
    };
  }
  if (trackCode === 'bisnis_erp') {
    return {
      label: 'ERP & Bisnis',
      className: 'bg-cta-honeySoft text-amber-800 border-cta-honey/40',
    };
  }
  return {
    label: 'Perkantoran',
    className: 'bg-navy-soft text-navy-primary border-navy-primary/15',
  };
}

function creatorForTrack(trackCode) {
  switch (trackCode) {
    case 'bisnis_erp':
      return 'Karya Alumni Jalur ERP & Bisnis';
    case 'perkantoran':
      return 'Karya Alumni Cendekiawan Digital';
    case 'robotika':
      return 'Karya Alumni Divisi Robotika';
    default:
      return 'Karya Alumni LPK Libra';
  }
}

function buildItemWhatsAppUrl(item) {
  const message =
    item.category === 'kit-robotika'
      ? `Halo Admin LPK Libra, saya tertarik memesan / menanyakan detail Kit Robotika: ${item.title}.`
      : `Halo Admin LPK Libra, saya melihat Kreasi Alumni '${item.title}' dan ingin info kelas/proyek terkait.`;
  return waUrl(message);
}

function mapPublishedMarketplaceItem(row, category) {
  const isKit = category === 'kit-robotika';
  const rawBody = (row.body || '').trim();
  const paragraphs = splitParagraphs(rawBody);
  const trackCode = row.track_code || (isKit ? 'robotika' : 'perkantoran');

  return {
    id: `cms-${row.id}`,
    slug: row.slug || '',
    category,
    contentType: isKit ? 'kit_robotika' : 'kreasi_alumni',
    categoryLabel: isKit ? 'Kit Robotika' : 'Kreasi Alumni',
    trackCode,
    trackBadge: trackBadgeForCode(trackCode, isKit),
    title: row.title,
    creator: isKit ? 'Divisi Robotika LPK Libra' : creatorForTrack(trackCode),
    summary: stripMarkdown(row.summary || paragraphs[0] || ''),
    body: rawBody,
    imageUrl: isSafeImageUrl(row.image_url) ? row.image_url : '',
    ctaLabel: isKit ? 'Pesan / Tanya Kit (WA)' : 'Tanya Karya & Kelas (WA)',
  };
}

function mapStaticFallbackItem(item) {
  const isKit = item.category === 'kit-robotika';
  const trackCode = isKit
    ? 'robotika'
    : item.waIntent === 'bisnis'
      ? 'bisnis_erp'
      : 'perkantoran';

  return {
    id: item.id,
    slug: item.id,
    category: item.category,
    contentType: isKit ? 'kit_robotika' : 'kreasi_alumni',
    categoryLabel: item.categoryLabel,
    trackCode,
    trackBadge: trackBadgeForCode(trackCode, isKit),
    title: item.title,
    creator: item.creator,
    summary: stripMarkdown(item.summary || ''),
    body: '',
    imageUrl: '',
    ctaLabel: isKit ? 'Pesan / Tanya Kit (WA)' : 'Tanya Karya & Kelas (WA)',
  };
}

function MarketplacePlaceholder({ isKit, trackLabel }) {
  return (
    <div className="relative w-full aspect-[4/3] rounded-xl border border-warm-border bg-gradient-to-br from-warm-canvas via-warm-alt to-white flex flex-col items-center justify-center p-5 text-center overflow-hidden">
      <div
        className={`w-12 h-12 rounded-2xl flex items-center justify-center mb-3 border ${
          isKit
            ? 'bg-cta-honeySoft border-cta-honey/40 text-amber-800'
            : 'bg-navy-soft border-navy-primary/15 text-navy-primary'
        }`}
        aria-hidden="true"
      >
        {isKit ? (
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="w-6 h-6">
            <rect x="7" y="7" width="10" height="10" rx="2" />
            <path d="M9 1v3M15 1v3M9 20v3M15 20v3M20 9h3M20 15h3M1 9h3M1 15h3" strokeLinecap="round" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="w-6 h-6">
            <rect x="3" y="4" width="18" height="14" rx="2" />
            <path d="M8 20h8M12 18v2M7 11l3-2 3 3 4-4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
      </div>
      <span className="text-xs font-display font-bold text-navy-primary">
        {isKit ? 'Kit Robotika Siap Rakit' : 'Portofolio Kreasi Alumni'}
      </span>
      <span className="text-[11px] text-slate-500 mt-0.5">
        LPK Libra Ngawi • {trackLabel}
      </span>
    </div>
  );
}

export default function MarketplacePage() {
  useSeoHead({
    title: 'Kreasi Alumni & Kit Robotika Siap Rakit — Marketplace LPK Libra Ngawi',
    description:
      'Etalase karya aplikasi alumni LPK Libra (kasir toserba, pembukuan koperasi, dasbor kantor) serta katalog kit robotika siap rakit untuk latihan mandiri & ekskul sekolah.',
    path: '/marketplace',
  });
  const { published, items: publishedBuckets } = usePublicContent();
  const [searchParams, setSearchParams] = useSearchParams();
  const [expandedMap, setExpandedMap] = useState({});
  const activeCategory = searchParams.get('kategori') || 'semua';

  const allItems = useMemo(() => {
    if (published) {
      return [
        ...publishedBuckets.kreasi_alumni.map((row) =>
          mapPublishedMarketplaceItem(row, 'kreasi-alumni')
        ),
        ...publishedBuckets.kit_robotika.map((row) =>
          mapPublishedMarketplaceItem(row, 'kit-robotika')
        ),
      ];
    }

    return MARKETPLACE_ITEMS.map(mapStaticFallbackItem);
  }, [published, publishedBuckets.kreasi_alumni, publishedBuckets.kit_robotika]);

  const categoryCounts = useMemo(() => {
    let kreasiCount = 0;
    let kitCount = 0;
    for (const item of allItems) {
      if (item.category === 'kreasi-alumni') kreasiCount += 1;
      else if (item.category === 'kit-robotika') kitCount += 1;
    }
    return {
      semua: allItems.length,
      'kreasi-alumni': kreasiCount,
      'kit-robotika': kitCount,
    };
  }, [allItems]);

  const items =
    activeCategory === 'semua'
      ? allItems
      : allItems.filter((item) => item.category === activeCategory);

  function toggleDetail(itemKey) {
    setExpandedMap((prev) => ({
      ...prev,
      [itemKey]: !prev[itemKey],
    }));
  }

  return (
    <div className="py-12 sm:py-16">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6">
        <div className="max-w-3xl mb-8">
          <div className="inline-block bg-navy-soft text-navy-primary text-xs font-semibold px-3 py-1 rounded-full mb-3">
            Etalase Resmi LPK Libra Ngawi
          </div>
          <h1 className="font-display font-extrabold text-navy-primary text-3xl sm:text-4xl mb-3">
            Kreasi Alumni &amp; Kit Robotika LPK Libra
          </h1>
          <p className="text-slate-600 text-base leading-relaxed">
            Bukti hasil praktik lulusan LPK Libra di bidang aplikasi perkantoran &amp;
            bisnis, dilengkapi katalog kit robotika siap rakit untuk latihan mandiri
            dan ekstrakurikuler sekolah.
          </p>
        </div>

        <div className="flex flex-wrap gap-2 mb-8">
          {MARKETPLACE_CATEGORIES.map((cat) => {
            const isActive = activeCategory === cat.id;
            const count = categoryCounts[cat.id] ?? 0;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() =>
                  cat.id === 'semua'
                    ? setSearchParams({})
                    : setSearchParams({ kategori: cat.id })
                }
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition min-h-[42px] ${
                  isActive
                    ? 'bg-navy-primary text-white shadow-sm'
                    : 'bg-white border border-warm-border text-slate-700 hover:bg-warm-alt'
                }`}
              >
                <span>{cat.label}</span>
                <span
                  className={`text-xs px-2 py-0.5 rounded-full font-bold ${
                    isActive
                      ? 'bg-white/20 text-white'
                      : 'bg-warm-alt text-navy-primary'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {items.length === 0 ? (
          <div className="bg-white border border-warm-border rounded-2xl p-8 text-center shadow-sm space-y-3">
            <h2 className="font-display font-bold text-navy-primary text-lg">
              Belum ada item pada kategori ini
            </h2>
            <p className="text-sm text-slate-600 max-w-md mx-auto">
              Item katalog Kreasi Alumni dan Kit Robotika akan tampil otomatis setelah
              dipublikasikan oleh Admin.
            </p>
            <a
              href={waUrl('robotika_custom')}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center bg-cta-terracotta hover:bg-cta-terracottaDark text-white text-sm font-semibold px-5 py-2.5 rounded-xl transition"
            >
              Tanya Katalog via WhatsApp
            </a>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {items.map((item) => {
              const isKit = item.category === 'kit-robotika';
              const isExpanded = Boolean(expandedMap[item.id]);
              const hasDetails = Boolean(item.body);

              return (
                <article
                  key={item.id}
                  id={item.slug || item.id}
                  className="bg-white border border-warm-border rounded-2xl p-5 sm:p-6 flex flex-col h-full shadow-sm scroll-mt-24"
                >
                  <div className="mb-4">
                    {item.imageUrl ? (
                      <ResponsiveImage
                        src={item.imageUrl}
                        alt={`${item.categoryLabel}: ${item.title} — LPK Libra Ngawi`}
                        ratio="4:3"
                        contentType={item.contentType}
                        className="rounded-xl border border-warm-border"
                      />
                    ) : (
                      <MarketplacePlaceholder
                        isKit={isKit}
                        trackLabel={item.trackBadge.label}
                      />
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 mb-3">
                    <span
                      className={`inline-flex items-center text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${
                        isKit
                          ? 'bg-cta-terracottaSoft text-cta-terracottaDark'
                          : 'bg-navy-primary text-white'
                      }`}
                    >
                      {item.categoryLabel}
                    </span>
                    <span
                      className={`inline-flex items-center text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${item.trackBadge.className}`}
                    >
                      {item.trackBadge.label}
                    </span>
                  </div>

                  <h2 className="font-display font-bold text-navy-primary text-lg leading-snug mb-1">
                    {item.title}
                  </h2>
                  <div className="text-xs text-slate-500 mb-3">{item.creator}</div>
                  <p className="text-sm text-slate-600 leading-relaxed mb-4">
                    {item.summary}
                  </p>

                  {hasDetails && (
                    <div className="mb-4">
                      {isExpanded && (
                        <div className="border-t border-warm-border pt-3 mb-3">
                          <MarkdownRenderer
                            content={item.body}
                            compact
                            className="text-xs sm:text-sm"
                          />
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => toggleDetail(item.id)}
                        className="text-xs sm:text-sm font-semibold text-navy-primary hover:text-cta-terracotta transition"
                      >
                        {isExpanded ? 'Tutup Detail ▴' : 'Lihat Detail ▾'}
                      </button>
                    </div>
                  )}

                  <div className="mt-auto pt-4 border-t border-warm-border">
                    <a
                      href={buildItemWhatsAppUrl(item)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`w-full inline-flex items-center justify-center text-sm font-semibold px-4 py-3 rounded-xl transition text-center ${
                        isKit
                          ? 'bg-cta-terracotta hover:bg-cta-terracottaDark text-white'
                          : 'bg-navy-primary hover:bg-navy-dark text-white'
                      }`}
                    >
                      {item.ctaLabel}
                    </a>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
