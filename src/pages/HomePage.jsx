import { Link } from 'react-router-dom';
import HeroSection from '../components/HeroSection';
import TrustStrip from '../components/TrustStrip';
import FaqSection from '../components/FaqSection';
import ResponsiveImage from '../components/ResponsiveImage';
import PackageBodyText from '../components/PackageBodyText';
import ActivePackagesSection from '../components/ActivePackagesSection';
import LocationMapSection from '../components/LocationMapSection';
import { PRIORITY_1A, PRIORITY_1B, ROBOTICS_TIERS, SITE, waUrl } from '../data/siteContent';
import {
  getActivePromos,
  getHomeTeaserPackages,
  getRoboticsPackages,
  isSafeImageUrl,
  trackToWaIntent,
  usePublicContent,
} from '../lib/publicContent';
import { formatPackagePriceLabel } from '../lib/packageFormat';
import { useSeoHead } from '../lib/seoHead';

export default function HomePage() {
  useSeoHead({
    title: 'LPK Libra Ngawi — Kursus Perkantoran Modern, Aplikasi Bisnis & Robotika',
    description:
      'LPK Libra (Libra Computer Ngawi) — Pelatihan kilat 2 minggu Microsoft Office & Google Workspace, Aplikasi Bisnis (ERP, Toserba & Koperasi), serta Kelas & Ekskul Robotika. Kelas maks. 8 peserta, laptop disediakan, 2.500+ alumni.',
    path: '/',
  });
  const { items } = usePublicContent();
  const activePromos = getActivePromos(items);
  const activePromo = activePromos[0] || null;
  const activePromoSummary = activePromo
    ? formatPackagePriceLabel(activePromo.summary)
    : '';
  const homeTeaserPackages = getHomeTeaserPackages(items);
  const roboticsPackages = getRoboticsPackages(items).slice(0, 2);

  return (
    <>
      {/* Layar 1: 100% Fokus Prioritas 1 (Perkantoran Modern & Aplikasi Bisnis) */}
      <HeroSection />

      {activePromo && (
        <section
          id="promo-aktif"
          aria-label="Promo aktif"
          className="max-w-[1200px] mx-auto px-4 sm:px-6 pt-6 scroll-mt-24"
        >
          <div className="bg-cta-honeySoft border border-cta-honey/40 rounded-2xl px-5 py-4 sm:px-6 sm:py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center gap-4 min-w-0 flex-1">
              {isSafeImageUrl(activePromo.image_url) && (
                <div className="w-full sm:w-44 md:w-52 shrink-0">
                  <ResponsiveImage
                    src={activePromo.image_url}
                    alt={`Poster promo ${activePromo.title} — LPK Libra Ngawi`}
                    ratio="16:9"
                    contentType="promo"
                    variant="banner"
                    priority
                    className="rounded-xl border border-cta-honey/40"
                  />
                </div>
              )}
              <div className="min-w-0">
                <div className="inline-block text-[11px] font-semibold uppercase tracking-wider text-amber-800 bg-white/80 border border-cta-honey/30 px-2.5 py-0.5 rounded-full mb-1.5">
                  Promo Aktif
                </div>
                <h2 className="font-display font-bold text-navy-primary text-base sm:text-lg leading-snug">
                  {activePromo.title}
                </h2>
                {activePromoSummary && (
                  <p className="text-sm font-semibold text-cta-terracottaDark mt-1">
                    {activePromoSummary}
                  </p>
                )}
                {activePromo.body && (
                  <PackageBodyText
                    body={activePromo.body}
                    className="mt-1.5"
                    textClassName="text-sm text-slate-700 leading-relaxed"
                    listClassName="text-sm text-slate-700 leading-relaxed"
                  />
                )}
              </div>
            </div>
            <a
              href={waUrl(trackToWaIntent(activePromo.track_code))}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center bg-cta-terracotta hover:bg-cta-terracottaDark text-white font-semibold text-sm px-5 py-3 rounded-xl transition shrink-0 text-center"
            >
              Ambil Info via WhatsApp
            </a>
          </div>
        </section>
      )}

      {/* Layar 2: Dua Jalur Panggung Utama (Prioritas 1A & 1B) */}
      <section className="max-w-[1200px] mx-auto px-4 sm:px-6 py-14 sm:py-20">
        <div className="max-w-2xl mb-10">
          <div className="text-xs font-semibold uppercase tracking-wider text-cta-terracotta mb-2">
            Program Utama LPK Libra Ngawi
          </div>
          <h2 className="font-display font-bold text-navy-primary text-2xl sm:text-3xl mb-3">
            Pilih Jalur Keahlian Kerja atau Operasional Bisnis Anda
          </h2>
          <p className="text-slate-600 text-sm sm:text-base">
            Seluruh kelas dibatasi maksimal 8 peserta dengan laptop disediakan dan
            materi pendamping terintegrasi Google Classroom.
          </p>
        </div>

        <div className="grid md:grid-cols-2 gap-6">
          {[PRIORITY_1A, PRIORITY_1B].map((track, idx) => (
            <div
              key={track.title}
              className="bg-white border border-warm-border rounded-2xl p-6 sm:p-8 flex flex-col justify-between shadow-sm"
            >
              <div>
                <div
                  className={`inline-block text-xs font-semibold px-3 py-1 rounded-full mb-4 ${
                    idx === 0
                      ? 'bg-navy-soft text-navy-primary'
                      : 'bg-cta-honeySoft text-amber-800'
                  }`}
                >
                  {track.badge}
                </div>
                <h3 className="font-display font-bold text-navy-primary text-xl sm:text-2xl mb-2">
                  {track.title}
                </h3>
                <p className="text-sm text-slate-600 mb-4 leading-relaxed">
                  {track.audience}
                </p>
                <ul className="space-y-2.5 text-sm text-slate-700 mb-7">
                  {track.highlights.map((point) => (
                    <li key={point} className="flex items-start gap-2.5">
                      <span className="text-status-green font-bold">✓</span>
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="flex flex-col sm:flex-row gap-3 pt-4 border-t border-warm-border">
                <a
                  href={waUrl(track.waIntent)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`inline-flex items-center justify-center font-semibold text-sm px-5 py-3 rounded-xl transition text-center flex-1 ${
                    idx === 0
                      ? 'bg-cta-terracotta hover:bg-cta-terracottaDark text-white'
                      : 'bg-navy-primary hover:bg-navy-dark text-white'
                  }`}
                >
                  {track.ctaLabel}
                </a>
                <Link
                  to={idx === 0 ? '/perkantoran-bisnis' : '/perkantoran-bisnis#bisnis'}
                  className="inline-flex items-center justify-center border border-warm-border hover:bg-warm-alt text-navy-primary font-semibold text-sm px-4 py-3 rounded-xl transition text-center"
                >
                  Rincian Modul
                </Link>
              </div>
            </div>
          ))}
        </div>
        <ActivePackagesSection
          id="paket-harga"
          variant="teaser"
          headingLevel="h3"
          heading="Pilihan Paket & Promo Program Aktif"
          packages={homeTeaserPackages}
          prioritizeFirstImage={!activePromo || !isSafeImageUrl(activePromo.image_url)}
          className="mt-10 pt-8 border-t border-warm-border"
        />
      </section>

      {/* Layar 3: Blok Kepercayaan */}
      <TrustStrip />

      {/* Profil Identitas Lembaga & Verifikasi Sertifikat (Sinyal E-E-A-T) */}
      <section
        aria-label="Profil lembaga dan verifikasi sertifikat"
        className="bg-white border-b border-warm-border py-10 sm:py-14"
      >
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6">
          <div className="bg-warm-canvas border border-warm-border rounded-2xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="max-w-3xl space-y-2">
              <div className="inline-flex items-center gap-2 bg-navy-soft text-navy-primary text-xs font-semibold px-3 py-1 rounded-full">
                Identitas Resmi • Berdiri Sejak 2007
              </div>
              <h2 className="font-display font-bold text-navy-primary text-xl sm:text-2xl">
                {SITE.legalName} — Lembaga Pelatihan Terpercaya di Ngawi
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                Beroperasi sejak <strong>2007</strong> di{' '}
                <strong>{SITE.address}</strong> ({SITE.landmark}), melayani peserta dari
                Kabupaten Ngawi, Magetan, Madiun, dan Sragen. Setiap sertifikat kelulusan
                dilengkapi nomor registrasi resmi yang dapat diverifikasi HRD dan instansi
                secara transparan.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row lg:flex-col gap-2.5 shrink-0">
              <Link
                to="/cek-sertifikat"
                className="inline-flex items-center justify-center bg-navy-primary hover:bg-navy-dark text-white font-semibold text-sm px-5 py-3 rounded-xl transition text-center"
              >
                Cek Keaslian Sertifikat Online
              </Link>
              <a
                href={SITE.links.maps}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center border border-warm-border bg-white hover:bg-warm-alt text-navy-primary font-semibold text-sm px-5 py-3 rounded-xl transition text-center"
              >
                Lihat Lokasi di Google Maps
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Layar 4: FAQ */}
      <FaqSection />

      {/* Layar 5: Blok Sekunder Kelompok Robotika (Bagian Bawah Beranda) */}
      <section className="bg-white border-t border-warm-border py-14 sm:py-20">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6">
          <div className="bg-warm-canvas border border-warm-border rounded-2xl p-6 sm:p-10 grid lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-8">
              <div className="inline-block bg-navy-soft text-navy-primary text-xs font-semibold px-3 py-1 rounded-full mb-3">
                Pilar Inovasi &amp; STEM • Kelompok Robotika
              </div>
              <h2 className="font-display font-bold text-navy-primary text-2xl sm:text-3xl mb-3">
                Kelas &amp; Ekskul Robotika, Rancang Bangun Otomasi, hingga Kit Belajar
              </h2>
              <p className="text-sm sm:text-base text-slate-600 leading-relaxed mb-5">
                {ROBOTICS_TIERS.tier1.desc}
              </p>
              <div className="flex flex-wrap gap-2 text-xs font-medium text-navy-primary">
                <span className="bg-white border border-warm-border px-3 py-1.5 rounded-lg">
                  1. Kelas &amp; Ekskul SD–SMK
                </span>
                <span className="bg-white border border-warm-border px-3 py-1.5 rounded-lg">
                  2. Jasa Rancang Bangun &amp; Otomasi Custom
                </span>
                <span className="bg-white border border-warm-border px-3 py-1.5 rounded-lg">
                  3. Kit Robotika di Marketplace
                </span>
              </div>
              {roboticsPackages.length > 0 && (
                <div className="mt-4 flex flex-wrap gap-2">
                  {roboticsPackages.map((pkg) => {
                    const priceLabel = formatPackagePriceLabel(pkg.summary);
                    return (
                      <span
                        key={pkg.id}
                        className="inline-flex items-center gap-1.5 bg-cta-honeySoft border border-cta-honey/40 text-amber-900 text-xs font-semibold px-3 py-1.5 rounded-lg"
                      >
                        <span>{pkg.title}</span>
                        {priceLabel && <span>• {priceLabel}</span>}
                      </span>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="lg:col-span-4 flex flex-col gap-3">
              <Link
                to="/robotika"
                className="inline-flex items-center justify-center bg-navy-primary hover:bg-navy-dark text-white font-semibold px-6 py-3.5 rounded-xl transition text-center"
              >
                Buka Halaman Robotika
              </Link>
              <a
                href={waUrl('robotika_kelas')}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center border border-navy-primary text-navy-primary hover:bg-navy-soft font-semibold px-6 py-3.5 rounded-xl transition text-center text-sm"
              >
                Konsultasi Ekskul Sekolah (WA)
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Layar 6: Lokasi & Peta Google Maps Interaktif */}
      <LocationMapSection />
    </>
  );
}
