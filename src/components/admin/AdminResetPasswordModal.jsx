import { useEffect, useState } from 'react';
import { portalPost } from '../../lib/portalApi';

const TEMP_PASSWORD_CHARSET =
  'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
const TEMP_PASSWORD_LENGTH = 10;

function generateTemporaryPassword() {
  const bytes = new Uint8Array(TEMP_PASSWORD_LENGTH);
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    window.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < TEMP_PASSWORD_LENGTH; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let result = '';
  for (let i = 0; i < TEMP_PASSWORD_LENGTH; i += 1) {
    result += TEMP_PASSWORD_CHARSET[bytes[i] % TEMP_PASSWORD_CHARSET.length];
  }
  return result;
}

function buildResetWhatsAppMessage({
  displayName,
  loginId,
  tempPassword,
  clearedSecretQuestion,
}) {
  const lines = [
    `Halo ${displayName || 'Bapak/Ibu'},`,
    '',
    'Password akun Portal Akademik LPK Libra Anda telah direset oleh Admin.',
    '',
    `ID Login: ${loginId}`,
    `Password Sementara: ${tempPassword}`,
    'Tautan Login: https://lpklibra.com/login',
    '',
    'Demi keamanan akun Anda, silakan segera login lalu buka menu "Profil & Keamanan" untuk:',
    '1. Mengganti password sementara dengan password pribadi Anda.',
    clearedSecretQuestion
      ? '2. Mengatur ulang Pertanyaan Rahasia agar dapat memulihkan akun secara mandiri.'
      : '2. Memastikan Pertanyaan Rahasia Anda sudah diatur untuk pemulihan akun mandiri.',
    '',
    'Terima kasih,',
    'Admin LPK Libra',
  ];
  return lines.join('\n');
}

function EyeIcon({ open }) {
  if (open) {
    return (
      <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={1.9} viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" d="M2.036 12.322a1.012 1.012 0 0 1 0-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178Z" />
        <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" />
      </svg>
    );
  }
  return (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={1.9} viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" d="M3.98 8.223A10.477 10.477 0 0 0 1.934 12C3.226 16.338 7.244 19.5 12 19.5c.993 0 1.953-.138 2.863-.395M6.228 6.228A10.451 10.451 0 0 1 12 4.5c4.756 0 8.773 3.162 10.065 7.498a10.522 10.522 0 0 1-4.293 5.774M6.228 6.228 3 3m3.228 3.228 3.65 3.65m7.894 7.894L21 21m-3.228-3.228-3.65-3.65m0 0a3 3 0 1 0-4.243-4.243m4.242 4.242L9.88 9.88" />
    </svg>
  );
}

/**
 * Modal "Reset Password Darurat" dengan 4 Lapis Pencegahan Ekstra (Khusus Admin).
 * - Lapis 1: Password sementara (min 8 karakter, tanpa spasi awal/akhir) + generator acak 10 char + opsi kosongkan pertanyaan rahasia.
 * - Lapis 2: Ketik ulang login_id target dengan indikator real-time cocok/belum cocok.
 * - Lapis 3: Password Admin saat ini (dengan tombol tampil/sembunyikan).
 * - Lapis 4: Centang persetujuan risiko + anti-double-submit.
 * - Kartu Sekali Tampil setelah sukses + tombol Salin Pesan WA Reset Akun.
 * - Seluruh state sensitif langsung dikosongkan bersih saat modal ditutup.
 */
export default function AdminResetPasswordModal({
  targetUser,
  onClose,
  onResetSuccess,
  onUnauthorized,
  onMetricBadge,
}) {
  // Lapis 1
  const [newPassword, setNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(true);
  const [clearSecretQuestion, setClearSecretQuestion] = useState(true);

  // Lapis 2
  const [confirmLoginId, setConfirmLoginId] = useState('');

  // Lapis 3
  const [adminPassword, setAdminPassword] = useState('');
  const [showAdminPassword, setShowAdminPassword] = useState(false);

  // Lapis 4
  const [acknowledgedRisk, setAcknowledgedRisk] = useState(false);

  // Status proses & hasil sekali tampil
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [oneTimeResult, setOneTimeResult] = useState(null);
  const [copiedWa, setCopiedWa] = useState(false);

  const isTargetAdmin = targetUser?.role === 'admin';
  const expectedLoginId = String(targetUser?.login_id || '').trim().toLowerCase();
  const typedLoginId = confirmLoginId.trim().toLowerCase();

  const isPasswordLengthValid = newPassword.length >= 8;
  const isPasswordEdgeSpaceClean = newPassword === newPassword.trim();
  const isLayer1Valid = isPasswordLengthValid && isPasswordEdgeSpaceClean;
  const isLayer2Valid = typedLoginId.length > 0 && typedLoginId === expectedLoginId;
  const isLayer3Valid = adminPassword.length > 0;
  const isLayer4Valid = acknowledgedRisk === true;

  const canSubmit =
    !submitting &&
    isLayer1Valid &&
    isLayer2Valid &&
    isLayer3Valid &&
    isLayer4Valid;

  function wipeSensitiveState() {
    setNewPassword('');
    setAdminPassword('');
    setConfirmLoginId('');
    setAcknowledgedRisk(false);
    setErrorMessage('');
    setOneTimeResult(null);
    setCopiedWa(false);
  }

  function handleCloseModal() {
    if (submitting) return;
    wipeSensitiveState();
    onClose();
  }

  useEffect(() => {
    function handleKeyDown(e) {
      if (e.key === 'Escape' && !submitting) {
        wipeSensitiveState();
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      setNewPassword('');
      setAdminPassword('');
      setConfirmLoginId('');
    };
  }, [onClose, submitting]);

  function handleGenerateRandomPassword() {
    setNewPassword(generateTemporaryPassword());
    setShowNewPassword(true);
    setErrorMessage('');
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!canSubmit || !targetUser?.id) return;

    setSubmitting(true);
    setErrorMessage('');

    const submittedTempPassword = newPassword;

    const res = await portalPost('/api/admin/users/reset-password', {
      user_id: targetUser.id,
      confirm_login_id: confirmLoginId.trim(),
      admin_password: adminPassword,
      new_password: submittedTempPassword,
      clear_secret_question: clearSecretQuestion,
      acknowledged_risk: acknowledgedRisk,
    });

    setSubmitting(false);

    if (onMetricBadge) {
      onMetricBadge(`Reset Password (${res.d1Reads} Read, ${res.d1Writes} Write D1)`);
    }

    if (res.status === 401 && res.data?.code !== 'INVALID_ADMIN_PASSWORD') {
      wipeSensitiveState();
      if (onUnauthorized) onUnauthorized();
      return;
    }

    if (!res.ok) {
      setErrorMessage(res.error || 'Gagal mereset kata sandi pengguna.');
      return;
    }

    // Kosongkan input sensitif form segera, simpan hasil sekali tampil di kartu sukses
    setAdminPassword('');
    setConfirmLoginId('');
    setNewPassword('');
    setAcknowledgedRisk(false);

    setOneTimeResult({
      user_id: res.data?.user_id || targetUser.id,
      display_name: res.data?.display_name || targetUser.display_name,
      login_id: res.data?.login_id || targetUser.login_id,
      role: res.data?.role || targetUser.role,
      cleared_secret_question: Boolean(res.data?.cleared_secret_question),
      row_version: res.data?.row_version,
      temp_password: submittedTempPassword,
      d1Reads: res.d1Reads,
      d1Writes: res.d1Writes,
    });

    if (onResetSuccess) {
      onResetSuccess(res.data);
    }
  }

  async function handleCopyWaMessage() {
    if (!oneTimeResult) return;
    const message = buildResetWhatsAppMessage({
      displayName: oneTimeResult.display_name,
      loginId: oneTimeResult.login_id,
      tempPassword: oneTimeResult.temp_password,
      clearedSecretQuestion: oneTimeResult.cleared_secret_question,
    });

    try {
      await navigator.clipboard.writeText(message);
      setCopiedWa(true);
      window.setTimeout(() => setCopiedWa(false), 3000);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = message;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopiedWa(true);
      window.setTimeout(() => setCopiedWa(false), 3000);
    }
  }

  if (!targetUser) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-navy-dark/60 backdrop-blur-xs p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="reset-password-modal-title"
    >
      <div className="relative w-full max-w-xl bg-white border border-warm-border rounded-2xl shadow-xl overflow-hidden my-auto">
        {/* Header Modal */}
        <div className="flex items-start justify-between gap-4 px-5 py-4 bg-warm-alt border-b border-warm-border">
          <div>
            <h3
              id="reset-password-modal-title"
              className="font-display font-bold text-navy-primary text-lg"
            >
              {oneTimeResult ? 'Password Sementara Berhasil Dibuat' : 'Reset Password Pengguna'}
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              {oneTimeResult
                ? 'Kartu sekali tampil — salin pesan WA sebelum menutup jendela ini.'
                : 'Reset darurat manual oleh Admin dengan 4 lapis verifikasi keamanan.'}
            </p>
          </div>
          <button
            type="button"
            onClick={handleCloseModal}
            disabled={submitting}
            aria-label="Tutup modal"
            className="p-1.5 rounded-lg text-slate-500 hover:text-navy-primary hover:bg-warm-canvas disabled:opacity-40 transition"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-5 max-h-[82vh] overflow-y-auto">
          {/* Banner Risiko Tinggi Khusus Target Role Admin */}
          {isTargetAdmin && !oneTimeResult && (
            <div
              role="alert"
              className="rounded-xl bg-red-50 border-2 border-red-400 px-4 py-3 text-xs sm:text-sm text-red-900 space-y-1"
            >
              <p className="font-bold text-red-800 flex items-center gap-1.5">
                <span aria-hidden="true">⚠️</span>
                PERINGATAN RISIKO TINGGI — TARGET ADALAH AKUN ADMIN
              </p>
              <p>
                Anda akan mereset kata sandi milik sesama <strong>Administrator</strong>. Pastikan
                pemilik akun Admin ini benar-benar meminta bantuan reset dan verifikasi identitasnya
                secara langsung.
              </p>
            </div>
          )}

          {/* Ringkasan Identitas Target */}
          <div className="rounded-xl border border-warm-border bg-warm-canvas px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs text-slate-500">Akun Target</p>
              <p className="font-display font-bold text-navy-primary text-base truncate">
                {targetUser.display_name}
              </p>
              <p className="font-mono text-xs text-slate-700 break-all">
                {targetUser.login_id}
              </p>
            </div>
            <span
              className={`px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wide ${
                isTargetAdmin
                  ? 'bg-red-100 text-red-800 border border-red-300'
                  : targetUser.role === 'instruktur'
                    ? 'bg-amber-100 text-amber-900 border border-amber-300'
                    : 'bg-navy-soft text-navy-primary'
              }`}
            >
              {targetUser.role}
            </span>
          </div>

          {oneTimeResult ? (
            /* KARTU SEKALI TAMPIL SETELAH SUKSES */
            <div className="space-y-4">
              <div className="rounded-xl bg-amber-50 border border-amber-300 px-4 py-3 text-xs sm:text-sm text-amber-950">
                <strong>Penting (Sekali Tampil):</strong> Password sementara di bawah ini{' '}
                <strong>tidak dapat dilihat lagi</strong> setelah modal ini ditutup. Salin dan
                kirimkan segera kepada pemilik akun.
              </div>

              <div className="rounded-xl border border-status-green/30 bg-status-greenSoft/60 p-4 space-y-2.5 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-600 text-xs">ID Login</span>
                  <span className="font-mono font-semibold text-navy-primary">
                    {oneTimeResult.login_id}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-600 text-xs">Password Sementara</span>
                  <span className="font-mono text-base font-bold tracking-wider px-2.5 py-1 rounded-lg bg-white border border-warm-border text-navy-primary select-all">
                    {oneTimeResult.temp_password}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-slate-600">Pertanyaan Rahasia Lama</span>
                  <span className="font-semibold text-navy-primary">
                    {oneTimeResult.cleared_secret_question
                      ? 'Dikosongkan (user wajib atur ulang)'
                      : 'Tetap dipertahankan'}
                  </span>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={handleCopyWaMessage}
                  className="flex-1 px-4 py-2.5 rounded-xl bg-status-green hover:opacity-95 text-white text-sm font-semibold transition"
                >
                  {copiedWa ? '✓ Pesan WA Berhasil Disalin' : 'Salin Pesan WA Reset Akun'}
                </button>
                <button
                  type="button"
                  onClick={handleCloseModal}
                  className="px-4 py-2.5 rounded-xl border border-warm-border bg-warm-canvas hover:bg-warm-alt text-navy-primary text-sm font-semibold transition"
                >
                  Tutup &amp; Bersihkan
                </button>
              </div>
            </div>
          ) : (
            /* FORM 4 LAPIS PENCEGAHAN EKSTRA */
            <form onSubmit={handleSubmit} className="space-y-4">
              {errorMessage && (
                <div
                  role="alert"
                  className="rounded-xl bg-cta-terracottaSoft border border-cta-terracotta/40 px-4 py-2.5 text-xs sm:text-sm text-cta-terracottaDark"
                >
                  {errorMessage}
                </div>
              )}

              {/* LAPIS 1: Password Sementara + Generator Acak + Opsi Hapus Pertanyaan Rahasia */}
              <div className="rounded-xl border border-warm-border p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="admin-reset-temp-pwd"
                    className="text-xs font-bold uppercase tracking-wide text-navy-primary"
                  >
                    Lapis 1 — Password Sementara
                  </label>
                  <button
                    type="button"
                    onClick={handleGenerateRandomPassword}
                    disabled={submitting}
                    className="px-3 py-1 rounded-lg bg-navy-soft hover:bg-navy-primary hover:text-white text-navy-primary text-xs font-semibold transition"
                  >
                    Buat Acak (10 Karakter)
                  </button>
                </div>

                <div className="relative">
                  <input
                    id="admin-reset-temp-pwd"
                    type={showNewPassword ? 'text' : 'password'}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Minimal 8 karakter tanpa spasi awal/akhir"
                    autoComplete="new-password"
                    required
                    className="w-full rounded-xl border border-warm-border bg-warm-canvas px-3.5 py-2 pr-10 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-navy-primary"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword((v) => !v)}
                    aria-label={showNewPassword ? 'Sembunyikan password sementara' : 'Tampilkan password sementara'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-navy-primary"
                  >
                    <EyeIcon open={showNewPassword} />
                  </button>
                </div>

                {newPassword.length > 0 && !isLayer1Valid && (
                  <p className="text-xs text-cta-terracottaDark">
                    {!isPasswordLengthValid
                      ? 'Password sementara minimal 8 karakter.'
                      : 'Password tidak boleh diawali atau diakhiri spasi.'}
                  </p>
                )}

                <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={clearSecretQuestion}
                    onChange={(e) => setClearSecretQuestion(e.target.checked)}
                    className="mt-0.5 rounded border-warm-border text-navy-primary focus:ring-navy-primary"
                  />
                  <span>
                    Kosongkan pertanyaan rahasia lama agar user mengatur ulang
                  </span>
                </label>
              </div>

              {/* LAPIS 2: Verifikasi Target (Ketik ulang login_id) */}
              <div className="rounded-xl border border-warm-border p-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="admin-reset-confirm-login"
                    className="text-xs font-bold uppercase tracking-wide text-navy-primary"
                  >
                    Lapis 2 — Verifikasi Target
                  </label>
                  {confirmLoginId.length > 0 && (
                    <span
                      className={`text-xs font-semibold px-2 py-0.5 rounded-full ${
                        isLayer2Valid
                          ? 'bg-status-greenSoft text-status-green'
                          : 'bg-cta-terracottaSoft text-cta-terracottaDark'
                      }`}
                    >
                      {isLayer2Valid ? '✓ Cocok' : 'Belum cocok'}
                    </span>
                  )}
                </div>

                <p className="text-xs text-slate-600">
                  Ketik ulang login_id target (<code className="font-mono font-semibold text-navy-primary">{targetUser.login_id}</code>) untuk konfirmasi:
                </p>
                <input
                  id="admin-reset-confirm-login"
                  type="text"
                  value={confirmLoginId}
                  onChange={(e) => setConfirmLoginId(e.target.value)}
                  placeholder={targetUser.login_id}
                  autoComplete="off"
                  required
                  className="w-full rounded-xl border border-warm-border bg-warm-canvas px-3.5 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-navy-primary"
                />
              </div>

              {/* LAPIS 3: Verifikasi Otoritas Admin */}
              <div className="rounded-xl border border-warm-border p-4 space-y-2">
                <label
                  htmlFor="admin-reset-admin-pwd"
                  className="block text-xs font-bold uppercase tracking-wide text-navy-primary"
                >
                  Lapis 3 — Verifikasi Otoritas Admin
                </label>
                <p className="text-xs text-slate-600">
                  Masukkan Password Admin Anda saat ini untuk mengotorisasi reset:
                </p>
                <div className="relative">
                  <input
                    id="admin-reset-admin-pwd"
                    type={showAdminPassword ? 'text' : 'password'}
                    value={adminPassword}
                    onChange={(e) => setAdminPassword(e.target.value)}
                    placeholder="Password Admin Anda saat ini"
                    autoComplete="current-password"
                    required
                    className="w-full rounded-xl border border-warm-border bg-warm-canvas px-3.5 py-2 pr-10 text-sm focus:outline-none focus:ring-2 focus:ring-navy-primary"
                  />
                  <button
                    type="button"
                    onClick={() => setShowAdminPassword((v) => !v)}
                    aria-label={showAdminPassword ? 'Sembunyikan password admin' : 'Tampilkan password admin'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-navy-primary"
                  >
                    <EyeIcon open={showAdminPassword} />
                  </button>
                </div>
              </div>

              {/* LAPIS 4: Persetujuan Risiko & Anti-Double-Submit */}
              <div className="rounded-xl border border-warm-border bg-warm-canvas p-4">
                <p className="text-xs font-bold uppercase tracking-wide text-navy-primary mb-2">
                  Lapis 4 — Persetujuan Risiko
                </p>
                <label className="flex items-start gap-2.5 text-xs sm:text-sm text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={acknowledgedRisk}
                    onChange={(e) => setAcknowledgedRisk(e.target.checked)}
                    className="mt-0.5 rounded border-warm-border text-cta-terracotta focus:ring-cta-terracotta"
                  />
                  <span>
                    Saya sudah memastikan identitas pemilik akun ini dan memahami password lama akan
                    langsung nonaktif.
                  </span>
                </label>
              </div>

              {/* Aksi Submit */}
              <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={handleCloseModal}
                  disabled={submitting}
                  className="px-4 py-2.5 rounded-xl border border-warm-border bg-warm-canvas hover:bg-warm-alt text-slate-700 text-sm font-semibold disabled:opacity-50 transition"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={!canSubmit}
                  className="px-5 py-2.5 rounded-xl bg-cta-terracotta hover:bg-cta-terracottaDark text-white text-sm font-semibold disabled:opacity-45 disabled:cursor-not-allowed transition"
                >
                  {submitting ? 'Memproses Reset...' : 'Reset Password Sekarang'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
