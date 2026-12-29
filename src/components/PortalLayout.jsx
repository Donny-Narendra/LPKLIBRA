import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import BrandLogo from './BrandLogo';
import { buildCloudinaryUrl, isCloudinaryUploadUrl } from '../lib/cloudinaryImage';
import { portalPost } from '../lib/portalApi';
import { clearD1AuditLog } from '../lib/d1AuditLog';
import { clearAllPortalCaches } from '../lib/portalStorage';

const ROLE_LABELS = {
  siswa: 'Siswa',
  instruktur: 'Instruktur',
  admin: 'Admin',
};

function SyncDotIcon() {
  return (
    <span className="inline-block w-2 h-2 rounded-full bg-status-green shrink-0" />
  );
}

function LogoutIcon({ className = 'w-4 h-4' }) {
  return (
    <svg
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M15.75 9V5.25A2.25 2.25 0 0 0 13.5 3h-6a2.25 2.25 0 0 0-2.25 2.25v13.5A2.25 2.25 0 0 0 7.5 21h6a2.25 2.25 0 0 0 2.25-2.25V15m3 0 3-3m0 0-3-3m3 3H9"
      />
    </svg>
  );
}

function CalculatorIcon({ className = 'w-4 h-4' }) {
  return (
    <svg
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M15.75 15.75V18m-7.5-3.75v.008v.008H8.25v-.008Zm0 2.25v.008v.008H8.25v-.008Zm0 2.25v.008v.008H8.25v-.008Zm2.498-4.5v.008v.008h-.008v-.008Zm0 2.25v.008v.008h-.008v-.008Zm0 2.25v.008v.008h-.008v-.008Zm2.502-4.5v.008v.008h-.008v-.008Zm0 2.25v.008v.008h-.008v-.008ZM8.25 6h7.5v2.25h-7.5V6ZM6 3.75h12A2.25 2.25 0 0 1 20.25 6v12A2.25 2.25 0 0 1 18 20.25H6A2.25 2.25 0 0 1 3.75 18V6A2.25 2.25 0 0 1 6 3.75Z"
      />
    </svg>
  );
}

function RefreshIcon({ className = 'w-4 h-4' }) {
  return (
    <svg
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M16.023 9.348h4.992V4.356M2.985 19.644v-4.992h4.992m0 0 3.181 3.183a8.25 8.25 0 0 0 13.803-3.7M4.031 9.865a8.25 8.25 0 0 1 13.803-3.7l3.181 3.182"
      />
    </svg>
  );
}

export default function PortalLayout({
  user,
  title,
  subtitle,
  navItems = [],
  activeTab,
  onTabChange,
  syncBadgeText,
  onSyncClick,
  syncLabel = 'Cek Pembaruan',
  syncing = false,
  onLogoutComplete,
  children,
}) {
  const navigate = useNavigate();
  const [loggingOut, setLoggingOut] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);

  const roleLabel = ROLE_LABELS[user?.role] || 'Pengguna';
  const effectiveNavItems = (() => {
    const base = Array.isArray(navItems) ? [...navItems] : [];
    if (user?.role === 'admin') {
      const hasTargetMenu = base.some(
        (item) => item?.id === 'simulasi-target' || item?.to === '/admin/simulasi-target'
      );
      if (!hasTargetMenu) {
        const targetNavItem = {
          id: 'simulasi-target',
          label: 'Simulasi Target',
          shortLabel: 'Target',
          icon: <CalculatorIcon />,
          to: '/admin/simulasi-target',
        };
        const profileIdx = base.findIndex((item) => item?.id === 'profile');
        if (profileIdx >= 0) {
          base.splice(profileIdx, 0, targetNavItem);
        } else {
          base.push(targetNavItem);
        }
      }
    }
    return base;
  })();
  const rawAvatarUrl = user?.avatar_url || user?.avatarUrl || '';
  const avatarSrc =
    !avatarFailed && rawAvatarUrl && isCloudinaryUploadUrl(rawAvatarUrl)
      ? buildCloudinaryUrl(rawAvatarUrl, { width: 96, ratio: '1:1' })
      : '';
  const initialChar = (user?.display_name || user?.login_id || 'P')
    .trim()
    .charAt(0)
    .toUpperCase();

  useEffect(() => {
    setAvatarFailed(false);
  }, [rawAvatarUrl]);

  function handleNavItemClick(item) {
    if (item?.to) {
      navigate(item.to);
      return;
    }
    if (onTabChange) {
      onTabChange(item.id);
    }
  }

  async function handleLogout() {
    if (loggingOut) return;
    setLoggingOut(true);
    clearAllPortalCaches();
    clearD1AuditLog();
    try {
      await portalPost('/api/auth/logout', {});
    } finally {
      clearD1AuditLog();
      if (typeof onLogoutComplete === 'function') {
        onLogoutComplete();
      }
      navigate('/login', { replace: true });
    }
  }

  return (
    <div className="min-h-screen bg-warm-canvas text-slate-800 flex flex-col lg:flex-row">
      {/* Sidebar Desktop */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-navy-primary text-white border-r border-navy-dark">
        <div className="px-6 py-6 border-b border-white/10">
          <Link
            to="/"
            title="Tinjau Beranda Publik"
            className="block group hover:opacity-95 transition"
          >
            <BrandLogo
              variant="dark"
              size="md"
              showTagline
              taglineOverride="Portal Akademik"
            />
          </Link>
        </div>

        <div className="px-5 py-4 border-b border-white/10">
          <div className="flex items-center gap-3">
            {avatarSrc ? (
              <img
                src={avatarSrc}
                alt={user?.display_name || 'Foto profil'}
                width={40}
                height={40}
                onError={() => setAvatarFailed(true)}
                className="w-10 h-10 rounded-full object-cover border-2 border-white/25 shrink-0 bg-white/10"
              />
            ) : (
              <span
                aria-hidden="true"
                className="w-10 h-10 rounded-full bg-cta-terracotta text-white font-display font-extrabold text-sm flex items-center justify-center shrink-0 border-2 border-white/20"
              >
                {initialChar}
              </span>
            )}
            <div className="min-w-0">
              <div className="text-xs text-white/65">Selamat datang,</div>
              <div className="font-semibold text-sm text-white truncate">
                {user?.display_name || user?.login_id || 'Pengguna'}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 mt-2.5">
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-white/15 text-white">
              {roleLabel}
            </span>
            {user?.lab && (
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-cta-honey text-navy-dark">
                Komputer Lab
              </span>
            )}
          </div>
        </div>

        {effectiveNavItems.length > 0 && (
          <nav className="flex-1 px-3 py-4 space-y-1" aria-label="Menu portal">
            {effectiveNavItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavItemClick(item)}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition text-left ${
                    isActive
                      ? 'bg-white text-navy-primary font-semibold shadow-sm'
                      : 'text-white/80 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  {item.icon && <span className="shrink-0">{item.icon}</span>}
                  <span className="truncate">{item.label}</span>
                  {item.badge !== undefined && item.badge !== null && item.badge > 0 && (
                    <span className="ml-auto inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-bold bg-cta-terracotta text-white">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        )}

        <div className="mt-auto p-4 border-t border-white/10 space-y-2">
          <Link
            to="/"
            className="block text-center text-xs text-white/75 hover:text-white py-1.5 transition"
          >
            Kembali ke Beranda Publik
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            disabled={loggingOut}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-white/10 hover:bg-cta-terracotta text-white text-sm font-semibold py-2.5 px-4 transition disabled:opacity-60"
          >
            <LogoutIcon />
            <span>{loggingOut ? 'Keluar...' : 'Keluar (Logout)'}</span>
          </button>
        </div>
      </aside>

      {/* Kolom Konten Utama */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Header Atas */}
        <header className="sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-warm-border">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2 lg:hidden mb-1">
                <Link
                  to="/"
                  title="Tinjau Beranda Publik"
                  className="inline-flex items-center gap-2 hover:opacity-85 transition"
                >
                  {avatarSrc ? (
                    <img
                      src={avatarSrc}
                      alt={user?.display_name || 'Foto profil'}
                      width={28}
                      height={28}
                      onError={() => setAvatarFailed(true)}
                      className="w-7 h-7 rounded-full object-cover border border-warm-border shrink-0"
                    />
                  ) : (
                    <span className="w-7 h-7 rounded-full bg-cta-terracotta text-white font-display font-extrabold text-xs flex items-center justify-center shrink-0">
                      {initialChar}
                    </span>
                  )}
                  <span className="font-display font-bold text-navy-primary text-sm">
                    LPK Libra
                  </span>
                </Link>
                <span className="px-2 py-0.5 rounded-full bg-navy-soft text-navy-primary text-[11px] font-semibold">
                  {roleLabel}
                </span>
                {user?.lab && (
                  <span className="px-2 py-0.5 rounded-full bg-cta-honeySoft text-cta-terracottaDark text-[11px] font-semibold border border-cta-honey/30">
                    Lab
                  </span>
                )}
              </div>
              <h1 className="font-display font-extrabold text-navy-primary text-lg sm:text-xl leading-tight truncate">
                {title}
              </h1>
              {subtitle && (
                <p className="text-xs sm:text-sm text-slate-600 truncate mt-0.5">
                  {subtitle}
                </p>
              )}
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {syncBadgeText && (
                <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-status-greenSoft border border-status-green/25 text-status-green text-xs font-semibold">
                  <SyncDotIcon />
                  <span>{syncBadgeText}</span>
                </div>
              )}

              {typeof onSyncClick === 'function' && (
                <button
                  type="button"
                  onClick={onSyncClick}
                  disabled={syncing}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-warm-border bg-warm-canvas hover:bg-warm-alt text-navy-primary text-xs font-semibold transition disabled:opacity-60"
                >
                  <RefreshIcon className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                  <span>{syncing ? 'Memeriksa...' : syncLabel}</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleLogout}
                disabled={loggingOut}
                className="lg:hidden inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-navy-primary hover:bg-navy-dark text-white text-xs font-semibold transition disabled:opacity-60"
              >
                <LogoutIcon className="w-3.5 h-3.5" />
                <span>{loggingOut ? '...' : 'Keluar'}</span>
              </button>
            </div>
          </div>
        </header>

        {/* Isi Halaman */}
        <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 lg:pb-10">
          {children}
        </main>

        {/* Navigasi Bawah Ringkas untuk Ponsel */}
        {effectiveNavItems.length > 0 && (
          <nav
            className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-warm-border px-2 py-1.5 shadow-[0_-4px_12px_rgba(27,54,93,0.06)]"
            aria-label="Menu portal ponsel"
          >
            <div
              className={
                effectiveNavItems.length > 4
                  ? 'flex items-center gap-1 overflow-x-auto max-w-full mx-auto'
                  : 'grid gap-1 max-w-lg mx-auto'
              }
              style={
                effectiveNavItems.length > 4
                  ? undefined
                  : { gridTemplateColumns: `repeat(${effectiveNavItems.length}, minmax(0, 1fr))` }
              }
            >
              {effectiveNavItems.map((item) => {
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavItemClick(item)}
                    className={`relative flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[11px] font-semibold transition ${
                      navItems.length > 4 ? 'shrink-0 min-w-[68px] px-2' : 'px-1'
                    } ${
                      isActive
                        ? 'bg-navy-soft text-navy-primary'
                        : 'text-slate-500 hover:text-navy-primary'
                    }`}
                  >
                    {item.icon && <span className="shrink-0">{item.icon}</span>}
                    <span className="truncate max-w-full">{item.shortLabel || item.label}</span>
                    {item.badge !== undefined && item.badge !== null && item.badge > 0 && (
                      <span className="absolute top-0.5 right-2 min-w-[16px] h-4 px-1 rounded-full text-[10px] font-bold bg-cta-terracotta text-white flex items-center justify-center">
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </nav>
        )}
      </div>
    </div>
  );
}
