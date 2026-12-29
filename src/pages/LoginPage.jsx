import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import BrandLogo from '../components/BrandLogo';
import { portalPost } from '../lib/portalApi';
import { clearAllPortalCaches, setPortalSession } from '../lib/portalStorage';
import { ROLE_HOME_MAP } from '../lib/syncEngine';

export default function LoginPage({ onLoginSuccess }) {
  const navigate = useNavigate();

  // Mode tampilan: 'login' | 'forgot-step1' | 'forgot-step2'
  const [mode, setMode] = useState('login');

  // State form Login
  const [identity, setIdentity] = useState('');
  const [password, setPassword] = useState('');
  const [sharedComputer, setSharedComputer] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  // State alur Lupa Password 2 langkah
  const [forgotLoginId, setForgotLoginId] = useState('');
  const [secretQuestionText, setSecretQuestionText] = useState('');
  const [forgotAnswer, setForgotAnswer] = useState('');
  const [forgotNewPassword, setForgotNewPassword] = useState('');
  const [forgotConfirmPassword, setForgotConfirmPassword] = useState('');
  const [forgotSubmitting, setForgotSubmitting] = useState(false);
  const [forgotNotice, setForgotNotice] = useState(null);

  function openForgotFlow() {
    setMode('forgot-step1');
    setForgotLoginId(identity.trim());
    setSecretQuestionText('');
    setForgotAnswer('');
    setForgotNewPassword('');
    setForgotConfirmPassword('');
    setForgotNotice(null);
    setErrorMessage('');
    setSuccessMessage('');
  }

  function backToLogin(prefillLoginId = null, bannerText = '') {
    setMode('login');
    if (typeof prefillLoginId === 'string' && prefillLoginId.trim()) {
      setIdentity(prefillLoginId.trim());
    }
    setPassword('');
    setForgotNotice(null);
    setErrorMessage('');
    setSuccessMessage(bannerText);
  }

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
    setSuccessMessage('');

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

  async function handleLookupQuestion(e) {
    e.preventDefault();
    if (forgotSubmitting) return;

    const cleanId = forgotLoginId.trim();
    if (!cleanId) {
      setForgotNotice({
        type: 'error',
        text: 'Mohon masukkan Email atau ID Pengguna Anda terlebih dahulu.',
      });
      return;
    }

    setForgotSubmitting(true);
    setForgotNotice(null);

    const res = await portalPost('/api/auth/forgot-password/question', {
      login_id: cleanId,
    });

    if (!res.ok) {
      setForgotNotice({
        type: 'error',
        text: res.error || 'Gagal memeriksa pertanyaan rahasia akun.',
      });
      setForgotSubmitting(false);
      return;
    }

    if (res.data?.has_question && res.data?.secret_question) {
      setSecretQuestionText(res.data.secret_question);
      setForgotAnswer('');
      setForgotNewPassword('');
      setForgotConfirmPassword('');
      setMode('forgot-step2');
    } else {
      setForgotNotice({
        type: 'info',
        text:
          res.data?.message ||
          'Akun tidak ditemukan atau belum mengatur pertanyaan rahasia. Silakan hubungi Admin LPK Libra untuk bantuan reset manual.',
      });
    }

    setForgotSubmitting(false);
  }

  async function handleResetPassword(e) {
    e.preventDefault();
    if (forgotSubmitting) return;

    setForgotNotice(null);

    const cleanId = forgotLoginId.trim();
    if (!forgotAnswer.trim() || forgotAnswer.trim().length < 2) {
      setForgotNotice({
        type: 'error',
        text: 'Mohon isi jawaban pertanyaan rahasia Anda.',
      });
      return;
    }
    if (forgotNewPassword.length < 8) {
      setForgotNotice({
        type: 'error',
        text: 'Kata sandi baru minimal 8 karakter.',
      });
      return;
    }
    if (forgotNewPassword !== forgotConfirmPassword) {
      setForgotNotice({
        type: 'error',
        text: 'Konfirmasi kata sandi baru tidak cocok.',
      });
      return;
    }

    setForgotSubmitting(true);

    const res = await portalPost('/api/auth/forgot-password/reset', {
      login_id: cleanId,
      secret_answer: forgotAnswer,
      new_password: forgotNewPassword,
    });

    if (!res.ok || !res.data?.reset) {
      setForgotNotice({
        type: 'error',
        text: res.error || 'Gagal mereset kata sandi. Periksa jawaban rahasia Anda.',
      });
      setForgotSubmitting(false);
      return;
    }

    setForgotSubmitting(false);
    backToLogin(
      cleanId,
      res.data?.message ||
        'Kata sandi berhasil direset. Silakan masuk dengan kata sandi baru Anda.'
    );
  }

  return (
    <div className="py-12 sm:py-20">
      <div className="max-w-[460px] mx-auto px-4 sm:px-6">
        <div className="bg-white border border-warm-border rounded-2xl p-6 sm:p-8 shadow-sm">
          <div className="mb-5 pb-4 border-b border-warm-border">
            <Link to="/" className="inline-block">
              <BrandLogo showTagline size="md" />
            </Link>
          </div>
          {mode === 'login' && (
            <>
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

              {successMessage && (
                <div
                  role="status"
                  className="mb-5 bg-status-greenSoft border border-status-green/30 rounded-xl p-4 text-xs sm:text-sm text-status-green leading-relaxed"
                >
                  <div className="font-semibold mb-0.5">Pemulihan Akun Berhasil</div>
                  {successMessage}
                </div>
              )}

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
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label
                      htmlFor="login-password"
                      className="block text-sm font-semibold text-navy-primary"
                    >
                      Kata Sandi
                    </label>
                    <button
                      type="button"
                      onClick={openForgotFlow}
                      className="text-xs font-semibold text-cta-terracotta hover:text-cta-terracottaDark underline underline-offset-2 transition"
                    >
                      Lupa Password?
                    </button>
                  </div>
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
            </>
          )}

          {mode === 'forgot-step1' && (
            <>
              <div className="inline-block bg-cta-honeySoft text-cta-terracottaDark text-xs font-semibold px-3 py-1 rounded-full mb-3">
                Pemulihan Akun • Langkah 1 dari 2
              </div>
              <h1 className="font-display font-extrabold text-navy-primary text-2xl mb-2">
                Lupa Kata Sandi
              </h1>
              <p className="text-sm text-slate-600 mb-6">
                Masukkan Email atau ID Pengguna Anda untuk menampilkan pertanyaan rahasia
                yang telah Anda atur sebelumnya.
              </p>

              <form onSubmit={handleLookupQuestion} className="space-y-4">
                <div>
                  <label
                    htmlFor="forgot-login-id"
                    className="block text-sm font-semibold text-navy-primary mb-1.5"
                  >
                    Email atau ID Pengguna
                  </label>
                  <input
                    id="forgot-login-id"
                    type="text"
                    autoComplete="username"
                    value={forgotLoginId}
                    onChange={(e) => {
                      setForgotLoginId(e.target.value);
                      if (forgotNotice) setForgotNotice(null);
                    }}
                    placeholder="nama@email.com atau ID peserta"
                    className="w-full rounded-xl border border-warm-border bg-warm-canvas px-4 py-3 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-navy-primary"
                    required
                  />
                </div>

                <button
                  type="submit"
                  disabled={forgotSubmitting}
                  className="w-full bg-navy-primary hover:bg-navy-dark disabled:opacity-60 text-white font-semibold py-3 rounded-xl transition"
                >
                  {forgotSubmitting ? 'Memeriksa Akun...' : 'Lanjutkan'}
                </button>

                <button
                  type="button"
                  onClick={() => backToLogin()}
                  className="w-full py-2.5 rounded-xl border border-warm-border bg-warm-canvas hover:bg-warm-alt text-navy-primary text-sm font-semibold transition"
                >
                  Kembali ke Halaman Masuk
                </button>
              </form>

              {forgotNotice && (
                <div
                  role={forgotNotice.type === 'error' ? 'alert' : 'status'}
                  className={`mt-5 rounded-xl p-4 text-xs sm:text-sm leading-relaxed ${
                    forgotNotice.type === 'error'
                      ? 'bg-cta-terracottaSoft border border-cta-terracotta/30 text-cta-terracottaDark'
                      : 'bg-amber-50 border border-amber-200 text-amber-900'
                  }`}
                >
                  {forgotNotice.text}
                </div>
              )}
            </>
          )}

          {mode === 'forgot-step2' && (
            <>
              <div className="inline-block bg-cta-honeySoft text-cta-terracottaDark text-xs font-semibold px-3 py-1 rounded-full mb-3">
                Pemulihan Akun • Langkah 2 dari 2
              </div>
              <h1 className="font-display font-extrabold text-navy-primary text-2xl mb-2">
                Jawab Pertanyaan Rahasia
              </h1>
              <p className="text-xs text-slate-600 mb-4">
                Akun: <strong className="text-navy-primary">{forgotLoginId}</strong>
              </p>

              <div className="mb-5 rounded-xl bg-navy-soft/60 border border-navy-primary/15 p-4">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-navy-primary/70 mb-1">
                  Pertanyaan Rahasia Anda
                </div>
                <div className="text-sm font-bold text-navy-primary">
                  {secretQuestionText}
                </div>
              </div>

              <form onSubmit={handleResetPassword} className="space-y-4">
                <div>
                  <label
                    htmlFor="forgot-answer"
                    className="block text-sm font-semibold text-navy-primary mb-1.5"
                  >
                    Jawaban Rahasia
                  </label>
                  <input
                    id="forgot-answer"
                    type="text"
                    value={forgotAnswer}
                    onChange={(e) => {
                      setForgotAnswer(e.target.value);
                      if (forgotNotice) setForgotNotice(null);
                    }}
                    placeholder="Ketik jawaban rahasia Anda"
                    className="w-full rounded-xl border border-warm-border bg-warm-canvas px-4 py-3 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-navy-primary"
                    required
                  />
                </div>

                <div>
                  <label
                    htmlFor="forgot-new-password"
                    className="block text-sm font-semibold text-navy-primary mb-1.5"
                  >
                    Kata Sandi Baru (min. 8 karakter)
                  </label>
                  <input
                    id="forgot-new-password"
                    type="password"
                    autoComplete="new-password"
                    value={forgotNewPassword}
                    onChange={(e) => {
                      setForgotNewPassword(e.target.value);
                      if (forgotNotice) setForgotNotice(null);
                    }}
                    minLength={8}
                    placeholder="Minimal 8 karakter"
                    className="w-full rounded-xl border border-warm-border bg-warm-canvas px-4 py-3 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-navy-primary"
                    required
                  />
                </div>

                <div>
                  <label
                    htmlFor="forgot-confirm-password"
                    className="block text-sm font-semibold text-navy-primary mb-1.5"
                  >
                    Konfirmasi Kata Sandi Baru
                  </label>
                  <input
                    id="forgot-confirm-password"
                    type="password"
                    autoComplete="new-password"
                    value={forgotConfirmPassword}
                    onChange={(e) => {
                      setForgotConfirmPassword(e.target.value);
                      if (forgotNotice) setForgotNotice(null);
                    }}
                    minLength={8}
                    placeholder="Ulangi kata sandi baru"
                    className="w-full rounded-xl border border-warm-border bg-warm-canvas px-4 py-3 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-navy-primary"
                    required
                  />
                </div>

                <button
                  type="submit"
                  disabled={forgotSubmitting}
                  className="w-full bg-cta-terracotta hover:bg-cta-terracottaDark disabled:opacity-60 text-white font-semibold py-3 rounded-xl transition"
                >
                  {forgotSubmitting ? 'Mereset Kata Sandi...' : 'Reset Kata Sandi'}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMode('forgot-step1');
                    setForgotNotice(null);
                  }}
                  className="w-full py-2.5 rounded-xl border border-warm-border bg-warm-canvas hover:bg-warm-alt text-navy-primary text-sm font-semibold transition"
                >
                  Ubah Email / ID Pengguna
                </button>
              </form>

              {forgotNotice && (
                <div
                  role="alert"
                  className="mt-5 bg-cta-terracottaSoft border border-cta-terracotta/30 rounded-xl p-4 text-xs sm:text-sm text-cta-terracottaDark leading-relaxed"
                >
                  {forgotNotice.text}
                </div>
              )}
            </>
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
