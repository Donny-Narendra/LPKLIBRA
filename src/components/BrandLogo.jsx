import { useEffect, useState } from 'react';
import { buildLogoUrl, DEFAULT_SITE_BRANDING, normalizeSiteBranding } from '../lib/branding';
import { useSiteBranding } from '../lib/publicContent';

/**
 * Komponen Identitas Lembaga & Logo Bersama (Navbar, Footer, PortalLayout, LoginPage, Pratinjau Admin).
 * - Menampilkan gambar logo (`buildLogoUrl`, `object-contain`) bila tersedia dan valid.
 * - Otomatis fallback ke lencana kotak navy berinisial huruf pertama `siteName` bila kosong/gagal muat.
 */
export default function BrandLogo({
  branding: brandingOverride = null,
  showTagline = false,
  taglineOverride = '',
  variant = 'light', // 'light' | 'dark'
  size = 'md', // 'sm' | 'md' | 'lg'
  className = '',
}) {
  const hookBranding = useSiteBranding();
  const branding = brandingOverride
    ? normalizeSiteBranding(brandingOverride)
    : hookBranding || DEFAULT_SITE_BRANDING;

  const [imgFailed, setImgFailed] = useState(false);

  const logoSrc =
    !imgFailed && branding.logoUrl ? buildLogoUrl(branding.logoUrl, 96) : '';

  useEffect(() => {
    setImgFailed(false);
  }, [branding.logoUrl]);

  const initialChar = (branding.siteName || 'L').trim().charAt(0).toUpperCase() || 'L';
  const isDark = variant === 'dark';

  const sizeConfig =
    size === 'sm'
      ? {
          box: 'h-8 w-8 rounded-lg text-sm',
          imgWrap: 'h-8 max-w-[112px]',
          title: 'text-sm',
          tagline: 'text-[10px]',
        }
      : size === 'lg'
        ? {
            box: 'h-11 w-11 rounded-xl text-xl',
            imgWrap: 'h-11 max-w-[160px]',
            title: 'text-lg sm:text-xl',
            tagline: 'text-xs',
          }
        : {
            box: 'h-9 w-9 rounded-lg text-lg',
            imgWrap: 'h-9 max-w-[136px]',
            title: 'text-base sm:text-lg',
            tagline: 'text-[11px]',
          };

  const titleColor = isDark ? 'text-white' : 'text-navy-primary';
  const taglineColor = isDark ? 'text-white/75' : 'text-slate-500';
  const badgeClasses = isDark
    ? 'bg-cta-terracotta text-white border border-white/15'
    : 'bg-navy-primary text-white';

  const displayTagline = taglineOverride || branding.tagline;

  return (
    <div className={`inline-flex items-center gap-2.5 min-w-0 ${className}`}>
      {logoSrc ? (
        <div
          className={`${sizeConfig.imgWrap} shrink-0 flex items-center justify-center rounded-lg ${
            isDark ? 'bg-white/95 px-1.5 py-1 shadow-sm' : ''
          }`}
        >
          <img
            src={logoSrc}
            alt={branding.siteName}
            onError={() => setImgFailed(true)}
            className="h-full w-auto max-w-full object-contain"
          />
        </div>
      ) : (
        <span
          aria-hidden="true"
          className={`${sizeConfig.box} ${badgeClasses} shrink-0 flex items-center justify-center font-display font-extrabold shadow-sm`}
        >
          {initialChar}
        </span>
      )}

      <div className="leading-tight min-w-0">
        <div className={`font-display font-bold truncate ${sizeConfig.title} ${titleColor}`}>
          {branding.siteName}
        </div>
        {showTagline && displayTagline && (
          <div className={`truncate ${sizeConfig.tagline} ${taglineColor}`}>
            {displayTagline}
          </div>
        )}
      </div>
    </div>
  );
}
