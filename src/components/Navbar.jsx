import { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { NAV_LINKS, SITE } from '../data/siteContent';

export default function Navbar() {
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-warm-border">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <Link to="/" className="flex items-center gap-2.5 shrink-0">
          <span className="w-9 h-9 rounded-lg bg-navy-primary text-white flex items-center justify-center font-display font-extrabold text-lg">
            L
          </span>
          <div className="leading-tight">
            <div className="font-display font-bold text-navy-primary text-base sm:text-lg">
              {SITE.brandName}
            </div>
            <div className="text-[11px] text-slate-500 hidden sm:block">
              {SITE.subtitle}
            </div>
          </div>
        </Link>

        <nav
          aria-label="Navigasi utama"
          className="hidden lg:flex items-center gap-5 text-sm font-medium text-slate-600"
        >
          {NAV_LINKS.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.end}
              className={({ isActive }) =>
                `transition py-1 ${
                  isActive
                    ? 'text-navy-primary font-semibold border-b-2 border-cta-terracotta'
                    : 'hover:text-navy-primary'
                }`
              }
            >
              {link.label}
            </NavLink>
          ))}
        </nav>

        <div className="flex items-center gap-2.5">
          <Link
            to="/login"
            className="inline-flex items-center justify-center bg-navy-primary hover:bg-navy-dark text-white text-sm font-semibold px-4 py-2 rounded-lg transition shadow-sm min-h-[40px]"
          >
            Masuk
          </Link>

          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-label="Buka menu navigasi"
            aria-expanded={open}
            className="lg:hidden p-2.5 rounded-lg border border-warm-border text-navy-primary hover:bg-warm-alt min-w-[44px] min-h-[44px] flex items-center justify-center"
          >
            <svg
              className="w-5 h-5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              viewBox="0 0 24 24"
            >
              {open ? (
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M6 18L18 6M6 6l12 12"
                />
              ) : (
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M4 6h16M4 12h16M4 18h16"
                />
              )}
            </svg>
          </button>
        </div>
      </div>

      {open && (
        <div className="lg:hidden border-t border-warm-border bg-white px-4 py-3 space-y-1 shadow-sm">
          {NAV_LINKS.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.end}
              onClick={() => setOpen(false)}
              className={({ isActive }) =>
                `block px-3 py-3 rounded-lg text-sm font-medium min-h-[44px] ${
                  isActive
                    ? 'bg-navy-soft text-navy-primary font-semibold'
                    : 'text-slate-700 hover:bg-warm-alt'
                }`
              }
            >
              {link.label}
            </NavLink>
          ))}
        </div>
      )}
    </header>
  );
}
