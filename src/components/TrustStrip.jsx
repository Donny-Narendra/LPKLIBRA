import { SITE, TRUST_PILLARS } from '../data/siteContent';

export default function TrustStrip() {
  return (
    <section className="bg-warm-alt border-y border-warm-border py-14 sm:py-20">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6">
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
    </section>
  );
}
