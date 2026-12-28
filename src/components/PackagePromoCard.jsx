import { Link } from 'react-router-dom';
import ResponsiveImage from './ResponsiveImage';
import PackageBodyText from './PackageBodyText';
import { waUrl } from '../data/siteContent';
import {
  getPackageDetailUrl,
  isSafeImageUrl,
  trackToWaIntent,
} from '../lib/publicContent';
import {
  extractPackageTeaserData,
  formatPackagePriceLabel,
} from '../lib/packageFormat';

const DETAIL_TRACK_LABELS = {
  perkantoran: 'Perkantoran Modern',
  bisnis_erp: 'Aplikasi Bisnis & ERP',
  robotika: 'Robotika',
};

function getTeaserTrackLabel(trackCode) {
  return trackCode === 'robotika' ? 'Robotika' : 'Perkantoran & Bisnis';
}

/**
 * Kartu paket & promo bersama dengan dua mode tampilan:
 * - `variant="detail"`: rincian penuh untuk /perkantoran-bisnis dan /robotika.
 * - `variant="teaser"`: kartu highlight ringkas untuk Beranda dengan CTA ganda.
 */
export default function PackagePromoCard({
  pkg,
  variant = 'detail',
  headingLevel = 'h3',
  priority = false,
}) {
  if (!pkg) return null;

  const isPromo = pkg.content_type === 'promo';
  const hasImage = isSafeImageUrl(pkg.image_url);
  const priceLabel = formatPackagePriceLabel(pkg.summary);
  const waHref = waUrl(trackToWaIntent(pkg.track_code));
  const CardHeadingTag = headingLevel === 'h4' ? 'h4' : 'h3';
  const imageAlt = `${isPromo ? 'Poster promo' : 'Paket program'} ${pkg.title} — LPK Libra Ngawi`;

  if (variant === 'teaser') {
    const teaserTrackLabel = getTeaserTrackLabel(pkg.track_code);
    const detailUrl = getPackageDetailUrl(pkg.track_code);
    const { hook, points, remainingCount } = extractPackageTeaserData(pkg.body, 3);
    const isRobotics = pkg.track_code === 'robotika';

    return (
      <article className="bg-white border border-warm-border rounded-2xl overflow-hidden flex flex-col justify-between shadow-sm hover:shadow-md transition-shadow">
        <div>
          {hasImage ? (
            <div className="relative">
              <ResponsiveImage
                src={pkg.image_url}
                alt={imageAlt}
                ratio="16:9"
                contentType={isPromo ? 'promo' : 'paket_harga'}
                priority={priority}
                className="border-b border-warm-border"
              />
              <div className="absolute top-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
                <span
                  className={`inline-flex items-center text-[11px] font-semibold px-2.5 py-1 rounded-full shadow-sm backdrop-blur-sm ${
                    isRobotics
                      ? 'bg-navy-primary/90 text-white'
                      : 'bg-white/95 text-navy-primary border border-warm-border'
                  }`}
                >
                  {teaserTrackLabel}
                </span>
                <span className="inline-flex items-center text-[11px] font-semibold uppercase tracking-wider px-2.5 py-1 rounded-full bg-cta-honeySoft/95 text-amber-900 border border-cta-honey/50 shadow-sm">
                  {isPromo ? 'Promo Aktif' : 'Gelombang Aktif'}
                </span>
              </div>
            </div>
          ) : (
            <div className="px-6 pt-6 flex flex-wrap items-center justify-between gap-2">
              <span
                className={`inline-flex items-center text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                  isRobotics
                    ? 'bg-navy-soft text-navy-primary'
                    : 'bg-warm-canvas text-navy-primary border border-warm-border'
                }`}
              >
                {teaserTrackLabel}
              </span>
              <span className="inline-flex items-center text-[11px] font-semibold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-cta-honeySoft text-amber-900 border border-cta-honey/40">
                {isPromo ? 'Promo Aktif' : 'Gelombang Aktif'}
              </span>
            </div>
          )}

          <div className="p-6 pb-4">
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2.5 mb-3">
              <CardHeadingTag className="font-display font-bold text-navy-primary text-lg leading-snug break-words">
                {pkg.title}
              </CardHeadingTag>
              {priceLabel && (
                <span className="inline-flex items-center self-start shrink-0 text-sm font-bold text-cta-terracottaDark bg-cta-honeySoft border border-cta-honey/40 px-3 py-1 rounded-full">
                  {priceLabel}
                </span>
              )}
            </div>

            {hook && (
              <p className="text-sm text-slate-600 leading-relaxed mb-3 break-words">
                {hook}
              </p>
            )}

            {points.length > 0 && (
              <ul className="space-y-1.5 text-sm text-slate-700 leading-relaxed">
                {points.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span
                      aria-hidden="true"
                      className="text-status-green font-bold leading-relaxed shrink-0"
                    >
                      ✓
                    </span>
                    <span className="min-w-0 break-words">
                      {item.title ? (
                        <>
                          <strong className="font-semibold text-navy-primary">
                            {item.title}
                          </strong>
                          {' — '}
                          {item.detail}
                        </>
                      ) : (
                        item.detail
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            )}

            {remainingCount > 0 && (
              <p className="text-xs font-medium text-slate-500 mt-2.5">
                +{remainingCount} rincian fasilitas lainnya
              </p>
            )}
          </div>
        </div>

        <div className="px-6 pb-6 pt-3 border-t border-warm-border/70 flex flex-col sm:flex-row gap-2.5">
          <Link
            to={detailUrl}
            className="inline-flex items-center justify-center bg-cta-terracotta hover:bg-cta-terracottaDark text-white text-sm font-semibold px-4 py-2.5 rounded-xl transition flex-1 text-center"
          >
            Lihat Detail &amp; Fasilitas
          </Link>
          <a
            href={waHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center border border-navy-primary text-navy-primary hover:bg-navy-soft text-sm font-semibold px-4 py-2.5 rounded-xl transition text-center shrink-0"
          >
            Tanya WA
          </a>
        </div>
      </article>
    );
  }

  const trackLabel = DETAIL_TRACK_LABELS[pkg.track_code] || 'Program Utama';

  return (
    <article
      className={`rounded-2xl p-6 flex flex-col justify-between gap-4 border ${
        isPromo
          ? 'bg-cta-honeySoft/70 border-cta-honey/40'
          : 'bg-warm-canvas border-warm-border'
      }`}
    >
      <div>
        {hasImage && (
          <ResponsiveImage
            src={pkg.image_url}
            alt={imageAlt}
            ratio="16:9"
            contentType={isPromo ? 'promo' : 'paket_harga'}
            priority={priority}
            className={`rounded-xl border mb-4 ${
              isPromo ? 'border-cta-honey/40' : 'border-warm-border'
            }`}
          />
        )}

        <div className="flex flex-wrap items-center gap-2 mb-2.5">
          {isPromo && (
            <span className="inline-block text-[11px] font-semibold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-white/90 border border-cta-honey/40 text-amber-800">
              Promo Aktif
            </span>
          )}
          <span className="inline-block text-xs font-semibold px-2.5 py-0.5 rounded-full bg-white border border-warm-border text-navy-primary">
            {trackLabel}
          </span>
        </div>

        <CardHeadingTag className="font-display font-bold text-navy-primary text-lg leading-snug mb-1.5 break-words">
          {pkg.title}
        </CardHeadingTag>

        {priceLabel && (
          <p className="text-sm font-semibold text-cta-terracottaDark mb-2.5">
            {priceLabel}
          </p>
        )}

        <PackageBodyText body={pkg.body} />
      </div>

      <a
        href={waHref}
        target="_blank"
        rel="noopener noreferrer"
        className={`inline-flex items-center justify-center text-white text-sm font-semibold px-4 py-2.5 rounded-xl transition self-start ${
          isPromo
            ? 'bg-cta-terracotta hover:bg-cta-terracottaDark'
            : 'bg-navy-primary hover:bg-navy-dark'
        }`}
      >
        {isPromo ? 'Ambil Info Promo (WA)' : 'Tanya Jadwal & Cicilan (WA)'}
      </a>
    </article>
  );
}
