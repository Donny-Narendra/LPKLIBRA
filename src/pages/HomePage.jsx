import { Link } from 'react-router-dom';
import HeroSection from '../components/HeroSection';
import TrustStrip from '../components/TrustStrip';
import FaqSection from '../components/FaqSection';
import { PRIORITY_1A, PRIORITY_1B, ROBOTICS_TIERS, waUrl } from '../data/siteContent';
import { splitParagraphs, trackToWaIntent, usePublicContent } from '../lib/publicContent';

export default function HomePage() {
  const { items } = usePublicContent();
  const activePromo = items.promo[0] || null;
  const promoSummary = activePromo
    ? activePromo.summary || splitParagraphs(activePromo.body)[0] || ''
    : '';

  return (
    <>
      {/* Layar 1: 100% Fokus Prioritas 1 (Perkantoran Modern & Aplikasi Bisnis) */}
      <HeroSection />

      {activePromo && (
        <section
          aria-label="Promo aktif"
          className="max-w-[1200px] mx-auto px-4 sm:px-6 pt-6"
        >
          <div className="bg-cta-honeySoft border border-cta-honey/40 rounded-2xl px-5 py-4 sm:px-6 sm:py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
            <div className="min-w-0">
              <div className="inline-block text-[11px] font-semibold uppercase tracking-wider text-amber-800 bg-white/80 border border-cta-honey/30 px-2.5 py-0.5 rounded-full mb-1.5">
                Promo Aktif
              </div>
              <h2 className="font-display font-bold text-navy-primary text-base sm:text-lg leading-snug">
                {activePromo.title}
              </h2>
              {promoSummary && (
                <p className="text-sm text-slate-700 mt-1 leading-relaxed">
                  {promoSummary}
                </p>
              )}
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
      </section>

      {/* Layar 3: Blok Kepercayaan */}
      <TrustStrip />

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
    </>
  );
}
