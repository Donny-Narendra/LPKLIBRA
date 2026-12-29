import { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import FloatingWhatsApp from './components/FloatingWhatsApp';
import HomePage from './pages/HomePage';
import OfficeBusinessPage from './pages/OfficeBusinessPage';
import RoboticsPage from './pages/RoboticsPage';
import MarketplacePage from './pages/MarketplacePage';
import BlogPage from './pages/BlogPage';
import CertificateCheckPage from './pages/CertificateCheckPage';
import ParentProgressPage from './pages/ParentProgressPage';
import LoginPage from './pages/LoginPage';
import StudentDashboard from './pages/portal/StudentDashboard';
import InstructorDashboard from './pages/portal/InstructorDashboard';
import AdminDashboard from './pages/portal/AdminDashboard';
import ProfileSecurityPage from './pages/portal/ProfileSecurityPage';

const AdminTargetCalculatorPage = lazy(() =>
  import('./pages/admin/AdminTargetCalculatorPage')
);
import { portalGet } from './lib/portalApi';
import {
  clearAllPortalCaches,
  readPortalSession,
  setPortalSession,
} from './lib/portalStorage';
import { ROLE_HOME_MAP } from './lib/syncEngine';
import { syncDocumentFavicons } from './lib/branding';
import { useSiteBranding } from './lib/publicContent';

function ScrollToTop() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (hash) {
      const targetId = decodeURIComponent(hash.slice(1));
      const el = document.getElementById(targetId);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
    }
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [pathname, hash]);
  return null;
}

function ProtectedPortalRoute({ allowedRole, sessionUser, onSessionResolved, children }) {
  const [checking, setChecking] = useState(!sessionUser);
  const [resolvedUser, setResolvedUser] = useState(sessionUser);

  useEffect(() => {
    if (sessionUser) {
      setResolvedUser(sessionUser);
      setChecking(false);
      return;
    }

    let cancelled = false;
    async function verifySession() {
      const stored = readPortalSession();
      if (stored) {
        if (!cancelled) {
          setResolvedUser(stored);
          onSessionResolved(stored);
          setChecking(false);
        }
        return;
      }

      // Cek cookie HttpOnly stateless (0 Read D1) bila memori/storage kosong.
      const res = await portalGet('/api/auth/me');
      if (cancelled) return;

      if (res.ok && res.data?.user) {
        const user = res.data.user;
        setPortalSession(user, Boolean(user.lab));
        setResolvedUser(user);
        onSessionResolved(user);
      } else {
        clearAllPortalCaches();
        setResolvedUser(null);
      }
      setChecking(false);
    }

    verifySession();
    return () => {
      cancelled = true;
    };
  }, [sessionUser, onSessionResolved]);

  if (checking) {
    return (
      <div className="min-h-screen bg-warm-canvas flex items-center justify-center px-4">
        <div className="bg-white border border-warm-border rounded-2xl px-6 py-5 text-center shadow-sm max-w-sm w-full">
          <div className="w-8 h-8 rounded-full border-2 border-navy-soft border-t-navy-primary animate-spin mx-auto mb-3" />
          <div className="font-display font-bold text-navy-primary text-sm">
            Memeriksa sesi portal...
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Verifikasi keamanan tanpa beban database (0 Read D1).
          </p>
        </div>
      </div>
    );
  }

  if (!resolvedUser) {
    return <Navigate to="/login" replace />;
  }

  if (resolvedUser.role !== allowedRole) {
    const redirectHome = ROLE_HOME_MAP[resolvedUser.role] || '/login';
    return <Navigate to={redirectHome} replace />;
  }

  return children(resolvedUser);
}

export default function App() {
  const { pathname } = useLocation();
  const siteBranding = useSiteBranding();
  const effectiveFaviconUrl = siteBranding?.effectiveFaviconUrl || '';

  // Perbarui <link rel="icon"> DOM secara idempoten hanya saat URL favicon aktif berubah.
  useEffect(() => {
    syncDocumentFavicons({
      faviconUrl: effectiveFaviconUrl,
      useLogoAsFavicon: false,
    });
  }, [effectiveFaviconUrl]);

  const isPortalRoute =
    pathname.startsWith('/portal') ||
    pathname === '/admin/profil' ||
    pathname === '/admin/simulasi-target' ||
    pathname === '/instruktur/profil' ||
    pathname === '/siswa/profil';
  const [sessionUser, setSessionUser] = useState(() => readPortalSession());

  const handleLogoutComplete = useCallback(() => {
    setSessionUser(null);
  }, []);

  if (isPortalRoute) {
    return (
      <div className="min-h-screen bg-warm-canvas text-slate-800">
        <ScrollToTop />
        <Routes>
          <Route
            path="/portal/siswa"
            element={
              <ProtectedPortalRoute
                allowedRole="siswa"
                sessionUser={sessionUser}
                onSessionResolved={setSessionUser}
              >
                {(user) => (
                  <StudentDashboard user={user} onLogoutComplete={handleLogoutComplete} />
                )}
              </ProtectedPortalRoute>
            }
          />
          <Route
            path="/siswa/profil"
            element={
              <ProtectedPortalRoute
                allowedRole="siswa"
                sessionUser={sessionUser}
                onSessionResolved={setSessionUser}
              >
                {(user) => (
                  <ProfileSecurityPage
                    user={user}
                    onUserUpdated={setSessionUser}
                    onLogoutComplete={handleLogoutComplete}
                  />
                )}
              </ProtectedPortalRoute>
            }
          />
          <Route
            path="/portal/instruktur"
            element={
              <ProtectedPortalRoute
                allowedRole="instruktur"
                sessionUser={sessionUser}
                onSessionResolved={setSessionUser}
              >
                {(user) => (
                  <InstructorDashboard user={user} onLogoutComplete={handleLogoutComplete} />
                )}
              </ProtectedPortalRoute>
            }
          />
          <Route
            path="/instruktur/profil"
            element={
              <ProtectedPortalRoute
                allowedRole="instruktur"
                sessionUser={sessionUser}
                onSessionResolved={setSessionUser}
              >
                {(user) => (
                  <ProfileSecurityPage
                    user={user}
                    onUserUpdated={setSessionUser}
                    onLogoutComplete={handleLogoutComplete}
                  />
                )}
              </ProtectedPortalRoute>
            }
          />
          <Route
            path="/portal/admin"
            element={
              <ProtectedPortalRoute
                allowedRole="admin"
                sessionUser={sessionUser}
                onSessionResolved={setSessionUser}
              >
                {(user) => (
                  <AdminDashboard user={user} onLogoutComplete={handleLogoutComplete} />
                )}
              </ProtectedPortalRoute>
            }
          />
          <Route
            path="/admin/simulasi-target"
            element={
              <ProtectedPortalRoute
                allowedRole="admin"
                sessionUser={sessionUser}
                onSessionResolved={setSessionUser}
              >
                {(user) => (
                  <Suspense
                    fallback={
                      <div className="min-h-screen bg-warm-canvas flex items-center justify-center px-4">
                        <div className="bg-white border border-warm-border rounded-2xl px-6 py-5 text-center shadow-sm max-w-sm w-full">
                          <div className="w-8 h-8 rounded-full border-2 border-navy-soft border-t-navy-primary animate-spin mx-auto mb-3" />
                          <div className="font-display font-bold text-navy-primary text-sm">
                            Memuat Kalkulator Target &amp; Simulasi...
                          </div>
                        </div>
                      </div>
                    }
                  >
                    <AdminTargetCalculatorPage
                      user={user}
                      onLogoutComplete={handleLogoutComplete}
                    />
                  </Suspense>
                )}
              </ProtectedPortalRoute>
            }
          />
          <Route
            path="/admin/profil"
            element={
              <ProtectedPortalRoute
                allowedRole="admin"
                sessionUser={sessionUser}
                onSessionResolved={setSessionUser}
              >
                {(user) => (
                  <ProfileSecurityPage
                    user={user}
                    onUserUpdated={setSessionUser}
                    onLogoutComplete={handleLogoutComplete}
                  />
                )}
              </ProtectedPortalRoute>
            }
          />
          <Route path="/portal/*" element={<Navigate to="/login" replace />} />
        </Routes>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-warm-canvas text-slate-800">
      <ScrollToTop />
      <Navbar />
      <main id="top" className="flex-1">
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/perkantoran-bisnis" element={<OfficeBusinessPage />} />
          <Route path="/robotika" element={<RoboticsPage />} />
          <Route path="/marketplace" element={<MarketplacePage />} />
          <Route path="/blog" element={<BlogPage />} />
          <Route path="/blog/:slug" element={<BlogPage />} />
          <Route path="/cek-sertifikat" element={<CertificateCheckPage />} />
          <Route path="/pantau-progres" element={<ParentProgressPage />} />
          <Route
            path="/login"
            element={<LoginPage onLoginSuccess={setSessionUser} />}
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      <Footer />
      <FloatingWhatsApp />
    </div>
  );
}
