import { Link } from 'react-router-dom';
import BrandLogo from './BrandLogo';
import { SITE, waUrl } from '../data/siteContent';

export default function Footer() {
  return (
    <footer id="lokasi" className="bg-navy-dark text-slate-300 border-t border-navy-primary">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-12 grid md:grid-cols-4 gap-8">
        <div className="md:col-span-1">
          <Link to="/" className="inline-block mb-2">
            <BrandLogo variant="dark" size="md" />
          </Link>
          <div className="text-xs font-medium text-amber-200 mb-2.5">
            {SITE.legalName} • Berdiri sejak 2007
          </div>
          <p className="text-sm text-slate-300 leading-relaxed mb-3">
            Lembaga pelatihan keterampilan digital terapan di Kabupaten Ngawi sejak 2007.
            Lebih dari 2.500 alumni lintas perkantoran, bisnis, dan robotika dari Ngawi,
            Magetan, Madiun, hingga Sragen.
          </p>
          <Link
            to="/cek-sertifikat"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-300 hover:text-white hover:underline transition"
          >
            Verifikasi Keaslian Sertifikat Online →
          </Link>
        </div>

        <div>
          <div className="font-display font-semibold text-white mb-3">Program</div>
          <ul className="space-y-2 text-sm">
            <li>
              <Link to="/perkantoran-bisnis" className="hover:text-white transition">
                Perkantoran Modern (Office &amp; Workspace)
              </Link>
            </li>
            <li>
              <Link to="/perkantoran-bisnis#bisnis" className="hover:text-white transition">
                Aplikasi Bisnis (ERP, Toserba &amp; Koperasi)
              </Link>
            </li>
            <li>
              <Link to="/robotika" className="hover:text-white transition">
                Kelompok Robotika (Ekskul, Custom &amp; Kit)
              </Link>
            </li>
            <li>
              <Link to="/marketplace" className="hover:text-white transition">
                Kreasi Alumni &amp; Kit Robotika
              </Link>
            </li>
            <li>
              <Link to="/blog" className="hover:text-white transition">
                Blog &amp; Panduan Karier
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <div className="font-display font-semibold text-white mb-3">
            Lokasi &amp; Kontak
          </div>
          <address className="not-italic">
            <p className="text-sm text-slate-300 mb-1.5">{SITE.address}</p>
            <p className="text-xs text-amber-200 mb-3">({SITE.landmark})</p>
            <p className="text-sm">
              WhatsApp Admin:{' '}
              <a
                href={waUrl('office')}
                target="_blank"
                rel="noopener noreferrer"
                className="text-emerald-300 hover:underline font-medium"
              >
                {SITE.whatsappDisplay}
              </a>
            </p>
          </address>
        </div>

        <div>
          <div className="font-display font-semibold text-white mb-3">
            Tautan Resmi
          </div>
          <ul className="space-y-2 text-sm">
            <li>
              <Link to="/pantau-progres" className="hover:text-white transition">
                Pantau Progres Orang Tua
              </Link>
            </li>
            <li>
              <Link to="/cek-sertifikat" className="hover:text-white transition">
                Cek Keaslian Sertifikat Online
              </Link>
            </li>
            <li>
              <a
                href={SITE.links.maps}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-white transition"
              >
                Google Business / Maps
              </a>
            </li>
            <li>
              <a
                href={SITE.links.instagram}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-white transition"
              >
                Instagram (@libracomputerngawi)
              </a>
            </li>
            <li>
              <a
                href={SITE.links.facebook}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-white transition"
              >
                Facebook (libracomputerngawi)
              </a>
            </li>
          </ul>
        </div>
      </div>

      <div className="border-t border-white/10 py-5 text-center text-xs text-slate-400 px-4">
        © 2026 {SITE.legalName} — {SITE.landmark}.
      </div>
    </footer>
  );
}
