import { Link } from 'react-router-dom';
import { HERO_TRUST_POINTS, PRIORITY_1A, waUrl } from '../data/siteContent';

export default function HeroSection() {
  return (
    <section className="bg-warm-canvas border-b border-warm-border">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-10 sm:py-16 lg:py-20 grid lg:grid-cols-12 gap-8 lg:gap-12 items-center">
        <div className="lg:col-span-7">
          <div className="inline-flex items-center gap-2 bg-status-greenSoft text-status-green text-xs font-semibold px-3.5 py-1.5 rounded-full border border-emerald-200/70 mb-5">
            <span className="w-2 h-2 rounded-full bg-status-green" />
            Kelas Kecil Maks. 8 Peserta • 750 m dari Benteng Van den Bosch
          </div>

          <h1 className="font-display font-extrabold text-navy-primary text-3xl sm:text-4xl lg:text-[44px] leading-[1.15] tracking-tight mb-4">
            Kuasai Microsoft Office, Google Workspace &amp; Aplikasi Bisnis dalam{' '}
            <span className="text-cta-terracotta">2 Minggu</span>.
          </h1>

          <p className="text-slate-600 text-base sm:text-lg leading-relaxed mb-6 max-w-2xl">
            Dirancang ramah untuk pemula dari nol hingga siap kerja di perkantoran,
            toserba, maupun koperasi. Laptop dan internet cepat sudah disediakan di
            kelas, lengkap dengan sertifikat resmi bervalidasi online.
          </p>

          <div className="flex flex-col sm:flex-row gap-3 mb-7">
            <a
              href={waUrl('office')}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center bg-cta-terracotta hover:bg-cta-terracottaDark text-white font-semibold px-6 py-3.5 rounded-xl transition shadow-sm text-center min-h-[48px]"
            >
              Cek Jadwal Office &amp; Workspace (WhatsApp)
            </a>
            <Link
              to="/perkantoran-bisnis"
              className="inline-flex items-center justify-center border border-navy-primary text-navy-primary hover:bg-navy-soft font-semibold px-6 py-3.5 rounded-xl transition text-center min-h-[48px]"
            >
              Lihat Jalur ERP, Toserba &amp; Koperasi
            </Link>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-warm-border">
            {HERO_TRUST_POINTS.map((item) => (
              <div
                key={item.label}
                className="bg-white border border-warm-border rounded-xl px-3.5 py-3"
              >
                <div className="font-display font-bold text-navy-primary text-base sm:text-lg">
                  {item.value}
                </div>
                <div className="text-xs text-slate-600">{item.label}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5">
          <div className="bg-white border border-warm-border rounded-2xl p-6 sm:p-7 shadow-sm">
            <div className="inline-flex items-center gap-2 bg-navy-soft text-navy-primary text-xs font-semibold px-3 py-1 rounded-full mb-3">
              {PRIORITY_1A.badge}
            </div>
            <h2 className="font-display font-bold text-navy-primary text-xl sm:text-2xl mb-2">
              Program Kilat &ldquo;Cendekiawan Digital&rdquo;
            </h2>
            <p className="text-sm text-slate-600 mb-5 leading-relaxed">
              {PRIORITY_1A.tagline}
            </p>

            <ul className="space-y-3 text-sm text-slate-700 mb-6">
              {PRIORITY_1A.highlights.map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <span className="mt-0.5 w-5 h-5 rounded-full bg-status-greenSoft text-status-green flex items-center justify-center text-xs font-bold shrink-0">
                    ✓
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>

            <div className="bg-warm-alt rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="text-xs font-semibold text-navy-primary">
                  Butuh jalur khusus kasir/koperasi?
                </div>
                <div className="text-xs text-slate-600">
                  Tersedia jalur individu &amp; pelatihan staf lembaga.
                </div>
              </div>
              <a
                href={waUrl('bisnis')}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center bg-navy-primary hover:bg-navy-dark text-white text-xs font-semibold px-4 py-2.5 rounded-lg transition shrink-0"
              >
                Tanya Jalur Bisnis
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
