import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { portalPost } from '../lib/portalApi';
import { clearAllPortalCaches, setPortalSession } from '../lib/portalStorage';
import { ROLE_HOME_MAP } from '../lib/syncEngine';

export default function LoginPage({ onLoginSuccess }) {
  const navigate = useNavigate();
  const [identity, setIdentity] = useState('');
  const [password, setPassword] = useState('');
  const [sharedComputer, setSharedComputer] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    if (submitting) return;

    const cleanId = identity.trim();
    if (!cleanId || !password) {
      setErrorMessage('Mohon isi Email/ID Pengguna dan kata sandi Anda.');
      return;
    }

    setSubmitting(true);
    setErrorMessage('');

    const res = await portalPost('/api/auth/login', {
      login_id: cleanId,
      password,
      shared_computer: sharedComputer,
    });

    if (!res.ok || !res.data?.user) {
      setErrorMessage(
        res.error || 'ID login atau kata sandi belum cocok. Silakan periksa kembali.'
      );
      setSubmitting(false);
      return;
    }

    const user = res.data.user;
    // Pastikan tidak ada sisa cache akun lain sebelum menyimpan sesi baru.
    clearAllPortalCaches();
    setPortalSession(user, sharedComputer);

    if (typeof onLoginSuccess === 'function') {
      onLoginSuccess(user);
    }

    const targetPath = ROLE_HOME_MAP[user.role] || '/';
    navigate(targetPath, { replace: true });
  }

  return (
    <div className="py-12 sm:py-20">
      <div className="max-w-[460px] mx-auto px-4 sm:px-6">
        <div className="bg-white border border-warm-border rounded-2xl p-6 sm:p-8 shadow-sm">
          <div className="inline-block bg-navy-soft text-navy-primary text-xs font-semibold px-3 py-1 rounded-full mb-3">
            Portal Akademik 3 Peran
          </div>
          <h1 className="font-display font-extrabold text-navy-primary text-2xl sm:text-3xl mb-2">
            Masuk ke Portal LPK Libra
          </h1>
          <p className="text-sm text-slate-600 mb-6">
            Satu gerbang masuk untuk <strong>Siswa</strong>, <strong>Instruktur</strong>,
            dan <strong>Admin</strong>.
          </p>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="login-id"
                className="block text-sm font-semibold text-navy-primary mb-1.5"
              >
                Email atau ID Pengguna
              </label>
              <input
                id="login-id"
                name="login_id"
                type="text"
                autoComplete="username"
                value={identity}
                onChange={(e) => {
                  setIdentity(e.target.value);
                  if (errorMessage) setErrorMessage('');
                }}
                placeholder="nama@email.com atau ID peserta"
                className="w-full rounded-xl border border-warm-border bg-warm-canvas px-4 py-3 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-navy-primary"
                required
              />
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="block text-sm font-semibold text-navy-primary mb-1.5"
              >
                Kata Sandi
              </label>
              <input
                id="login-password"
                name="password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (errorMessage) setErrorMessage('');
                }}
                placeholder="Masukkan kata sandi"
                className="w-full rounded-xl border border-warm-border bg-warm-canvas px-4 py-3 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-navy-primary"
                required
              />
            </div>

            <label className="flex items-start gap-2.5 text-sm text-slate-700 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={sharedComputer}
                onChange={(e) => setSharedComputer(e.target.checked)}
                className="mt-0.5 rounded border-warm-border text-navy-primary focus:ring-navy-primary"
              />
              <span>
                <strong>Saya memakai komputer lab/bersama</strong> (simpan sesi hanya di
                memori sementara dan bersihkan otomatis saat keluar)
              </span>
            </label>

            <button
              type="submit"
              disabled={submitting}
              className="w-full bg-navy-primary hover:bg-navy-dark disabled:opacity-60 text-white font-semibold py-3.5 rounded-xl transition"
            >
              {submitting ? 'Memverifikasi...' : 'Masuk Portal'}
            </button>
          </form>

          {errorMessage && (
            <div
              role="alert"
              className="mt-5 bg-cta-terracottaSoft border border-cta-terracotta/30 rounded-xl p-4 text-xs sm:text-sm text-cta-terracottaDark leading-relaxed"
            >
              <div className="font-semibold mb-0.5">Gagal Masuk Portal</div>
              {errorMessage}
            </div>
          )}

          <div className="mt-5 bg-amber-50 border border-amber-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div>
              <div className="text-xs font-bold text-amber-900">
                Orang Tua / Wali Murid?
              </div>
              <p className="text-xs text-slate-700 mt-0.5">
                Pantau kehadiran, nilai tugas, dan status pembayaran anak tanpa perlu akun siswa.
              </p>
            </div>
            <Link
              to="/pantau-progres"
              className="shrink-0 inline-flex items-center justify-center px-3.5 py-2 rounded-xl bg-cta-terracotta hover:bg-cta-terracottaDark text-white text-xs font-semibold transition"
            >
              Pantau Progres &amp; Pembayaran
            </Link>
          </div>

          <div className="mt-4 bg-warm-alt border border-warm-border rounded-xl p-3.5 text-xs text-slate-600 leading-relaxed">
            Sesi dilindungi cookie terenkripsi <strong>HttpOnly</strong>. Jika Anda berada
            di komputer bersama, pastikan mencentang opsi komputer lab di atas dan klik{' '}
            <strong>Keluar (Logout)</strong> setelah selesai.
          </div>
        </div>
      </div>
    </div>
  );
}
