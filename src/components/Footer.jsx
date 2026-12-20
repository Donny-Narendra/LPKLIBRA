import { SITE, waUrl } from '../data/siteContent';

export default function Footer() {
  return (
    <footer id="lokasi" className="bg-brand-navy text-slate-300">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-12 grid md:grid-cols-3 gap-8">
        <div>
          <div className="font-display font-bold text-white text-xl mb-2">
            {SITE.brandName}
          </div>
          <p className="text-sm text-slate-400 leading-relaxed">
            Berperan aktif mendukung pendidikan STEM di Ngawi sejak tahun 2007.
            Terdaftar resmi sebagai LKP Libra Computer.
          </p>
        </div>

        <div>
          <div className="font-display font-semibold text-white mb-2">
            Lokasi &amp; Kontak
          </div>
          <p className="text-sm text-slate-400 mb-2">{SITE.address}</p>
          <p className="text-sm">
            WhatsApp:{' '}
            <a
              href={waUrl('Halo Admin LPK Libra Ngawi.')}
              target="_blank"
              rel="noopener noreferrer"
              className="text-emerald-400 hover:underline font-medium"
            >
              {SITE.whatsappDisplay}
            </a>
          </p>
        </div>

        <div>
          <div className="font-display font-semibold text-white mb-2">
            Tautan Resmi
          </div>
          <ul className="space-y-2 text-sm">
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

      <div className="border-t border-slate-800 py-5 text-center text-xs text-slate-500 px-4">
        © 2026 LPK Libra Ngawi — Mendukung Pendidikan STEM sejak 2007.
      </div>
    </footer>
  );
}
