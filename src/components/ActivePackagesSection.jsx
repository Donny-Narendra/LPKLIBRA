import ResponsiveImage from './ResponsiveImage';
import PackageBodyText from './PackageBodyText';
import { waUrl } from '../data/siteContent';
import { isSafeImageUrl, trackToWaIntent } from '../lib/publicContent';
import { formatPackagePriceLabel } from '../lib/packageFormat';

const TRACK_LABELS = {
  perkantoran: 'Perkantoran Modern',
  bisnis_erp: 'Aplikasi Bisnis & ERP',
  robotika: 'Robotika',
};

/**
 * Blok bersama "Paket Biaya & Gelombang Aktif" untuk halaman Beranda, Perkantoran & Bisnis,
 * dan Robotika. Merender kartu paket_harga dan promo aktif secara lengkap tanpa pemotongan
 * teks (tanpa line-clamp / truncate) dan tanpa dangerouslySetInnerHTML.
 */
export default function ActivePackagesSection({
  id = 'paket-harga',
  eyebrow = 'Paket Biaya & Gelombang Aktif',
  packages = [],
  heading = 'Pilihan Paket Program Perkantoran & Bisnis',
  className = '',
}) {
  if (!Array.isArray(packages) || packages.length === 0) {
    return null;
  }

  return (
    <section
      id={id}
      aria-label="Paket biaya dan gelombang aktif"
      className={`scroll-mt-24 ${className}`.trim()}
    >
      <div className="max-w-2xl mb-6">
        <div className="text-xs font-semibold uppercase tracking-wider text-cta-terracotta mb-1.5">
          {eyebrow}
        </div>
        <h3 className="font-display font-bold text-navy-primary text-xl sm:text-2xl">
          {heading}
        </h3>
      </div>

      <div className="grid md:grid-cols-2 gap-5">
        {packages.map((pkg) => {
          const isPromo = pkg.content_type === 'promo';
          const priceLabel = formatPackagePriceLabel(pkg.summary);
          const trackLabel = TRACK_LABELS[pkg.track_code] || 'Program Utama';

          return (
            <article
              key={`${pkg.content_type || 'paket_harga'}-${pkg.id}`}
              className={`rounded-2xl p-6 flex flex-col justify-between gap-4 border ${
                isPromo
                  ? 'bg-cta-honeySoft/70 border-cta-honey/40'
                  : 'bg-warm-canvas border-warm-border'
              }`}
            >
              <div>
                {isSafeImageUrl(pkg.image_url) && (
                  <ResponsiveImage
                    src={pkg.image_url}
                    alt={pkg.title}
                    ratio="16:9"
                    contentType={isPromo ? 'promo' : 'paket_harga'}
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

                <h4 className="font-display font-bold text-navy-primary text-lg leading-snug mb-1.5 break-words">
                  {pkg.title}
                </h4>

                {priceLabel && (
                  <p className="text-sm font-semibold text-cta-terracottaDark mb-2.5">
                    {priceLabel}
                  </p>
                )}

                <PackageBodyText body={pkg.body} />
              </div>

              <a
                href={waUrl(trackToWaIntent(pkg.track_code))}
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
        })}
      </div>
    </section>
  );
}
