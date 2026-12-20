import { useState } from 'react';
import { NAV_LINKS, SITE, waUrl } from '../data/siteContent';

export default function Navbar() {
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
        <a href="#top" className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-lg bg-brand-blue text-white flex items-center justify-center font-display font-extrabold text-lg">
            L
          </span>
          <div className="leading-tight">
            <div className="font-display font-bold text-brand-navy text-base sm:text-lg">
              {SITE.brandName}
            </div>
            <div className="text-[11px] text-slate-500 hidden sm:block">
              {SITE.subtitle}
            </div>
          </div>
        </a>

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
          {NAV_LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="hover:text-brand-blue transition"
            >
              {link.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <a
            href={waUrl(
              'Halo Admin LPK Libra Ngawi, saya ingin cek kuota dan jadwal pelatihan komputer.',
            )}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 bg-brand-green hover:bg-brand-greenDark text-white text-sm font-semibold px-3.5 sm:px-4 py-2 rounded-lg transition shadow-sm"
          >
            <span className="hidden sm:inline">Daftar via WhatsApp</span>
            <span className="sm:hidden">WhatsApp</span>
          </a>

          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-label="Toggle menu"
            className="md:hidden p-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
              {open ? (
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              ) : (
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
              )}
            </svg>
          </button>
        </div>
      </div>

      {open && (
        <div className="md:hidden border-t border-slate-200 bg-white px-4 py-3 space-y-2">
          {NAV_LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              onClick={() => setOpen(false)}
              className="block py-2 text-sm font-medium text-slate-700 hover:text-brand-blue"
            >
              {link.label}
            </a>
          ))}
        </div>
      )}
    </header>
  );
}
