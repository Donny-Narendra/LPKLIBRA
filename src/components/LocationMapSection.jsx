import {
  GOOGLE_MAPS_EMBED_URL,
  GOOGLE_MAPS_LINK,
  SITE,
  waUrl,
} from '../data/siteContent';

export default function LocationMapSection() {
  return (
    <section
      id="lokasi-peta"
      aria-labelledby="lokasi-peta-heading"
      className="bg-warm-canvas border-t border-warm-border py-14 sm:py-20 scroll-mt-24"
    >
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-stretch">
          {/* Sisi Info Lokasi (5 kolom di desktop) */}
          <div className="lg:col-span-5 bg-white border border-warm-border rounded-2xl p-6 sm:p-8 shadow-sm flex flex-col justify-between gap-6">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-cta-terracotta mb-2">
                LOKASI &amp; KUNJUNGAN LANGSUNG
              </div>
              <h2
                id="lokasi-peta-heading"
                className="font-display font-bold text-navy-primary text-2xl sm:text-3xl leading-tight mb-4"
              >
                Kunjungi Ruang Belajar LPK Libra Ngawi
              </h2>

              <div className="space-y-3 text-sm text-slate-600 leading-relaxed">
                <p className="font-semibold text-navy-primary text-base">
                  {SITE.address}
                </p>
                <p>
                  ±750 meter dari Benteng Van den Bosch — mudah dijangkau, ruang
                  ber-AC &amp; parkir aman.
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-3 pt-4 border-t border-warm-border">
              <a
                href={GOOGLE_MAPS_LINK}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center bg-cta-terracotta hover:bg-cta-terracottaDark text-white font-semibold text-sm px-5 py-3.5 rounded-xl transition text-center"
              >
                Buka Rute di Google Maps
              </a>
              <a
                href={waUrl('kunjungan')}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center border border-navy-primary text-navy-primary hover:bg-navy-soft font-semibold text-sm px-5 py-3.5 rounded-xl transition text-center"
              >
                Tanya Lokasi / Janji Kunjungan (WA)
              </a>
            </div>
          </div>

          {/* Sisi Peta Interaktif (7 kolom di desktop) */}
          <div className="lg:col-span-7">
            <div className="rounded-2xl overflow-hidden border border-warm-border shadow-sm bg-slate-100 h-[320px] sm:h-[380px] lg:h-full lg:min-h-[360px]">
              <iframe
                title="Peta Lokasi LPK Libra Computer Ngawi"
                src={GOOGLE_MAPS_EMBED_URL}
                className="w-full h-full border-0"
                loading="lazy"
                allowFullScreen
                referrerPolicy="no-referrer-when-downgrade"
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
