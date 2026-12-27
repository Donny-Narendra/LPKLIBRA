import { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { MARKETPLACE_CATEGORIES, MARKETPLACE_ITEMS } from '../data/marketplaceItems';
import { waUrl } from '../data/siteContent';
import {
  isSafeImageUrl,
  splitParagraphs,
  trackToWaIntent,
  usePublicContent,
} from '../lib/publicContent';
import ResponsiveImage from '../components/ResponsiveImage';

function creatorForTrack(trackCode) {
  switch (trackCode) {
    case 'bisnis_erp':
      return 'Karya Alumni Jalur Aplikasi Bisnis';
    case 'perkantoran':
      return 'Karya Alumni Cendekiawan Digital';
    case 'robotika':
      return 'Karya Alumni Divisi Robotika';
    default:
      return 'Karya Alumni LPK Libra';
  }
}

function mapPublishedMarketplaceItem(row, category) {
  const isKit = category === 'kit-robotika';
  return {
    id: `cms-${row.id}`,
    slug: row.slug || '',
    category,
    categoryLabel: isKit ? 'Kit Robotika' : 'Kreasi Alumni',
    title: row.title,
    creator: isKit ? 'Divisi Robotika LPK Libra' : creatorForTrack(row.track_code),
    summary: row.summary || splitParagraphs(row.body)[0] || '',
    imageUrl: isSafeImageUrl(row.image_url) ? row.image_url : '',
    waIntent: isKit ? 'robotika_custom' : trackToWaIntent(row.track_code),
    ctaLabel: isKit ? 'Pesan Kit via WhatsApp' : 'Tanya Detail via WhatsApp',
  };
}

export default function MarketplacePage() {
  const { items: publishedBuckets } = usePublicContent();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeCategory = searchParams.get('kategori') || 'semua';

  const allItems = useMemo(() => {
    const publishedItems = [
      ...publishedBuckets.kreasi_alumni.map((row) =>
        mapPublishedMarketplaceItem(row, 'kreasi-alumni'),
      ),
      ...publishedBuckets.kit_robotika.map((row) =>
        mapPublishedMarketplaceItem(row, 'kit-robotika'),
      ),
    ];

    const seen = new Set();
    const merged = [];

    for (const item of publishedItems) {
      const key = item.slug || item.id;
      if (key && !seen.has(key)) {
        seen.add(key);
        merged.push(item);
      }
    }

    for (const item of MARKETPLACE_ITEMS) {
      if (!seen.has(item.id)) {
        seen.add(item.id);
        merged.push(item);
      }
    }

    return merged;
  }, [publishedBuckets.kreasi_alumni, publishedBuckets.kit_robotika]);

  const items =
    activeCategory === 'semua'
      ? allItems
      : allItems.filter((item) => item.category === activeCategory);

  return (
    <div className="py-12 sm:py-16">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6">
        <div className="max-w-3xl mb-8">
          <div className="inline-block bg-navy-soft text-navy-primary text-xs font-semibold px-3 py-1 rounded-full mb-3">
            Etalase Resmi LPK Libra Ngawi
          </div>
          <h1 className="font-display font-extrabold text-navy-primary text-3xl sm:text-4xl mb-3">
            Kreasi Alumni &amp; Kit Robotika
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
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() =>
                  cat.id === 'semua'
                    ? setSearchParams({})
                    : setSearchParams({ kategori: cat.id })
                }
                className={`px-4 py-2 rounded-xl text-sm font-semibold transition min-h-[42px] ${
                  isActive
                    ? 'bg-navy-primary text-white'
                    : 'bg-white border border-warm-border text-slate-700 hover:bg-warm-alt'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {items.map((item) => (
            <div
              key={item.id}
              id={item.slug || item.id}
              className="bg-white border border-warm-border rounded-2xl p-6 flex flex-col justify-between shadow-sm scroll-mt-24"
            >
              <div>
                {item.imageUrl && (
                  <ResponsiveImage
                    src={item.imageUrl}
                    alt={item.title}
                    contentType={
                      item.category === 'kit-robotika' ? 'kit_robotika' : 'kreasi_alumni'
                    }
                    className="rounded-xl mb-4 border border-warm-border"
                  />
                )}
                <div className="inline-block bg-warm-alt text-navy-primary text-xs font-semibold px-2.5 py-1 rounded-md mb-3">
                  {item.categoryLabel}
                </div>
                <h2 className="font-display font-bold text-navy-primary text-lg mb-1.5">
                  {item.title}
                </h2>
                <div className="text-xs text-slate-500 mb-3">{item.creator}</div>
                <p className="text-sm text-slate-600 leading-relaxed mb-6">
                  {item.summary}
                </p>
              </div>
              <a
                href={waUrl(item.waIntent)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center bg-cta-terracotta hover:bg-cta-terracottaDark text-white text-sm font-semibold px-4 py-3 rounded-xl transition text-center"
              >
                {item.ctaLabel}
              </a>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
