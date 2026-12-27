import { GOOGLE_REVIEWS_URL, SITE, TRUST_PILLARS } from '../data/siteContent';
import {
  extractTestimonialsAndGoogleReviewsUrl,
  isSafeImageUrl,
  splitParagraphs,
  usePublicContent,
} from '../lib/publicContent';
import ResponsiveImage from './ResponsiveImage';

const TRACK_LABELS = {
  perkantoran: 'Perkantoran Modern',
  bisnis_erp: 'Aplikasi Bisnis & ERP',
  robotika: 'Robotika',
};

export default function TrustStrip() {
  const { items } = usePublicContent();
  const { testimonials: allTestimonials, googleReviewsUrl } =
    extractTestimonialsAndGoogleReviewsUrl(items.testimoni, GOOGLE_REVIEWS_URL);
  const testimonials = allTestimonials.slice(0, 6);
  const partnerSchools = items.mitra_sekolah.slice(0, 6);

  return (
    <section className="bg-warm-alt border-y border-warm-border py-14 sm:py-20">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 space-y-12">
        <div>
          <div className="max-w-2xl mb-10">
            <div className="text-xs font-semibold uppercase tracking-wider text-cta-terracotta mb-2">
              Kenapa Lebih dari 2.500 Alumni Memilih LPK Libra
            </div>
            <h2 className="font-display font-bold text-navy-primary text-2xl sm:text-3xl mb-3">
              Belajar Nyaman, Fasilitas Siap Pakai, dan Sertifikat Bisa Dicek Online
            </h2>
            <p className="text-slate-600 text-sm sm:text-base leading-relaxed">
              Berlokasi di {SITE.address} ({SITE.landmark}), kami menjaga ukuran kelas
              tetap kecil agar setiap peserta pulang membawa keterampilan yang langsung
              bisa dipakai kerja.
            </p>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {TRUST_PILLARS.map((pillar) => (
              <div
                key={pillar.title}
                className="bg-white border border-warm-border rounded-2xl p-6"
              >
                <div className="w-9 h-9 rounded-lg bg-status-greenSoft text-status-green flex items-center justify-center font-bold mb-4">
                  ✓
                </div>
                <h3 className="font-display font-bold text-navy-primary text-lg mb-2">
                  {pillar.title}
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">{pillar.desc}</p>
              </div>
            ))}
          </div>
        </div>

        <div id="testimoni" className="pt-4 border-t border-warm-border scroll-mt-24">
          <div className="max-w-2xl mb-6">
            <div className="text-xs font-semibold uppercase tracking-wider text-cta-terracotta mb-1.5">
              Testimoni Alumni
            </div>
            <h3 className="font-display font-bold text-navy-primary text-xl sm:text-2xl">
              Cerita Lulusan &amp; Peserta LPK Libra
            </h3>
            {testimonials.length === 0 && (
              <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                Baca ulasan asli peserta dan alumni Kursus Libra Computer Ngawi langsung di
                halaman Google Bisnis kami.
              </p>
            )}
          </div>

          {testimonials.length > 0 && (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5 mb-7">
              {testimonials.map((item) => {
                const quote = splitParagraphs(item.body)[0] || item.summary || '';
                const trackLabel = TRACK_LABELS[item.track_code] || 'Alumni LPK Libra';
                return (
                  <article
                    key={item.id}
                    className="bg-white border border-warm-border rounded-2xl p-6 flex flex-col justify-between gap-4"
                  >
                    <p className="text-sm text-slate-700 leading-relaxed">
                      &ldquo;{quote}&rdquo;
                    </p>
                    <div className="pt-3 border-t border-warm-border flex items-center gap-3">
                      {isSafeImageUrl(item.image_url) && (
                        <div className="w-12 h-12 shrink-0">
                          <ResponsiveImage
                            src={item.image_url}
                            alt={item.title}
                            contentType="testimoni"
                            defaultWidth={240}
                            sizes="64px"
                            className="rounded-full border border-warm-border"
                          />
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="font-display font-bold text-navy-primary text-sm">
                          {item.title}
                        </div>
                        {item.summary && item.body && (
                          <div className="text-xs text-slate-600 mt-0.5">{item.summary}</div>
                        )}
                        <span className="inline-block mt-2 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-navy-soft text-navy-primary">
                          {trackLabel}
                        </span>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          <div className="bg-white border border-warm-border rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start sm:items-center gap-3">
              <div
                aria-hidden="true"
                className="inline-flex items-center justify-center px-2.5 py-1 rounded-lg bg-cta-honeySoft border border-cta-honey/40 text-amber-600 text-xs font-bold tracking-tight shrink-0"
              >
                ★★★★★
              </div>
              <div>
                <div className="font-display font-bold text-navy-primary text-sm sm:text-base">
                  Ulasan Google • Kursus Libra Computer Ngawi
                </div>
                <p className="text-xs sm:text-sm text-slate-600">
                  Lihat testimoni lengkap dari alumni dan wali siswa di profil Google Bisnis resmi kami.
                </p>
              </div>
            </div>

            <a
              href={googleReviewsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 bg-navy-primary hover:bg-navy-dark text-white font-semibold text-sm px-5 py-3 rounded-xl transition shrink-0 text-center shadow-sm"
            >
              <span>Lihat Semua Testimoni</span>
              <svg
                aria-hidden="true"
                viewBox="0 0 20 20"
                fill="currentColor"
                className="w-4 h-4 shrink-0"
              >
                <path
                  fillRule="evenodd"
                  d="M5.22 14.78a.75.75 0 0 0 1.06 0l7.22-7.22v5.69a.75.75 0 0 0 1.5 0v-7.5a.75.75 0 0 0-.75-.75h-7.5a.75.75 0 0 0 0 1.5h5.69l-7.22 7.22a.75.75 0 0 0 0 1.06Z"
                  clipRule="evenodd"
                />
              </svg>
            </a>
          </div>
        </div>

        {partnerSchools.length > 0 && (
          <div id="mitra-sekolah" className="pt-4 border-t border-warm-border scroll-mt-24">
            <div className="max-w-2xl mb-6">
              <div className="text-xs font-semibold uppercase tracking-wider text-navy-primary mb-1.5">
                Kemitraan Sekolah &amp; Lembaga
              </div>
              <h3 className="font-display font-bold text-navy-primary text-xl sm:text-2xl">
                Sekolah &amp; Instansi Mitra LPK Libra
              </h3>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {partnerSchools.map((partner) => {
                const outcome =
                  partner.summary || splitParagraphs(partner.body)[0] || '';
                const trackLabel = TRACK_LABELS[partner.track_code] || 'Kemitraan Resmi';
                return (
                  <div
                    key={partner.id}
                    className="bg-white border border-warm-border rounded-2xl p-5 flex flex-col justify-between"
                  >
                    <div>
                      {isSafeImageUrl(partner.image_url) && (
                        <ResponsiveImage
                          src={partner.image_url}
                          alt={partner.title}
                          contentType="mitra_sekolah"
                          defaultWidth={480}
                          sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                          className="rounded-xl border border-warm-border mb-3"
                        />
                      )}
                      <div className="inline-block text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-status-greenSoft text-status-green mb-2">
                        {trackLabel}
                      </div>
                      <h4 className="font-display font-bold text-navy-primary text-base mb-1.5">
                        {partner.title}
                      </h4>
                      {outcome && (
                        <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                          {outcome}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
