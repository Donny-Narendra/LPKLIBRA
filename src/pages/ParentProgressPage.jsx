import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import ProgressViewer from '../components/progress/ProgressViewer';
import { portalGet, portalPost } from '../lib/portalApi';

const PARENT_STORAGE_PREFIX = 'lpklibra_parent_progress_v1_';
const PARENT_SESSION_KEY = `${PARENT_STORAGE_PREFIX}session`;
const PARENT_DATA_KEY = `${PARENT_STORAGE_PREFIX}data`;
const WA_ADMIN_NUMBER = '628563493093';

function readParentCache(key) {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeParentCache(key, value) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Abaikan jika browser dalam mode privat penuh
  }
}

function clearParentCaches() {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(PARENT_SESSION_KEY);
    window.localStorage.removeItem(PARENT_DATA_KEY);
  } catch {
    // Abaikan error storage
  }
}

function formatDateTimeId(iso) {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function ParentProgressPage() {
  const [parentSession, setParentSession] = useState(() => readParentCache(PARENT_SESSION_KEY));
  const [cachedProgress, setCachedProgress] = useState(() => readParentCache(PARENT_DATA_KEY));

  // Form state
  const [studentCode, setStudentCode] = useState('');
  const [pin, setPin] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  // Sync state
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [syncNotice, setSyncNotice] = useState('');

  const fetchProgressSmart = useCallback(
    async (knownVersion = null, isManual = false) => {
      setCheckingUpdate(true);
      setSyncNotice('');

      const query =
        typeof knownVersion === 'number' && knownVersion > 0
          ? `?since_version=${encodeURIComponent(String(knownVersion))}`
          : '';

      const res = await portalGet(`/api/parent/progress${query}`);
      setCheckingUpdate(false);

      if (res.status === 401) {
        clearParentCaches();
        setParentSession(null);
        setCachedProgress(null);
        setErrorMessage('Sesi pantau Anda telah berakhir. Silakan masukkan Kode Siswa & PIN kembali.');
        return;
      }

      if (!res.ok) {
        setSyncNotice(res.error || 'Gagal memeriksa pembaruan data progres.');
        return;
      }

      if (res.data?.unchanged) {
        if (isManual) {
          setSyncNotice('Data sudah paling mutakhir (0 Read D1).');
        }
        return;
      }

      if (res.data?.progress) {
        const record = {
          progress: res.data.progress,
          synced_at: new Date().toISOString(),
          source: res.data.source || 'd1',
        };
        writeParentCache(PARENT_DATA_KEY, record);
        setCachedProgress(record);
        if (isManual) {
          setSyncNotice(
            res.data.source === 'edge_cache'
              ? 'Data terbaru dimuat instan dari Edge Cache (0 Read D1).'
              : 'Data terbaru berhasil diperbarui.'
          );
        }
      }
    },
    []
  );

  // Cek versi satu kali saat halaman dimuat (jika sudah ada sesi lokal).
  // Tanpa background polling atau refetch otomatis saat fokus jendela.
  useEffect(() => {
    if (!parentSession) return;
    const knownVersion = cachedProgress?.progress?.row_version ?? null;
    fetchProgressSmart(knownVersion, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [parentSession?.student_id]);

  async function handleLoginSubmit(e) {
    e.preventDefault();
    if (submitting) return;

    const cleanCode = studentCode.trim();
    const cleanPin = pin.trim();
    if (!cleanCode || !/^\d{4,6}$/.test(cleanPin)) {
      setErrorMessage('Mohon isi Kode Siswa dan PIN 4–6 digit angka.');
      return;
    }

    setSubmitting(true);
    setErrorMessage('');

    const res = await portalPost('/api/parent/login', {
      student_code: cleanCode,
      pin: cleanPin,
    });

    setSubmitting(false);

    if (!res.ok || !res.data?.parent_session) {
      setErrorMessage(
        res.error || 'Kode Siswa atau PIN tidak sesuai. Silakan periksa kembali.'
      );
      return;
    }

    clearParentCaches();
    const sessionObj = res.data.parent_session;
    writeParentCache(PARENT_SESSION_KEY, sessionObj);
    setParentSession(sessionObj);
    setCachedProgress(null);
    setPin('');
  }

  async function handleLogout() {
    await portalPost('/api/parent/logout', {});
    clearParentCaches();
    setParentSession(null);
    setCachedProgress(null);
    setSyncNotice('');
    setErrorMessage('');
  }

  const waHelpHref = `https://wa.me/${WA_ADMIN_NUMBER}?text=${encodeURIComponent(
    'Halo Admin LPK Libra, saya Orang Tua murid ingin meminta bantuan Kode Siswa / reset PIN untuk halaman Pantau Progres.'
  )}`;

  if (!parentSession) {
    return (
      <div className="py-10 sm:py-16">
        <div className="max-w-[480px] mx-auto px-4 sm:px-6">
          <div className="bg-white border border-warm-border rounded-2xl p-6 sm:p-8 shadow-sm">
            <div className="inline-flex items-center gap-1.5 bg-amber-50 text-amber-900 border border-amber-200 text-xs font-semibold px-3 py-1 rounded-full mb-3">
              Khusus Orang Tua / Wali Murid
            </div>
            <h1 className="font-display font-extrabold text-navy-primary text-2xl sm:text-3xl mb-2">
              Pantau Progres &amp; Pembayaran Anak
            </h1>
            <p className="text-sm text-slate-600 mb-6 leading-relaxed">
              Masukkan <strong>Kode Siswa</strong> dan <strong>PIN 4–6 digit</strong> yang
              diberikan oleh Admin LPK Libra untuk memantau kehadiran, materi, nilai tugas,
              dan status pembayaran secara transparan.
            </p>

            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="parent-student-code"
                  className="block text-sm font-semibold text-navy-primary mb-1.5"
                >
                  Kode Siswa
                </label>
                <input
                  id="parent-student-code"
                  type="text"
                  value={studentCode}
                  onChange={(e) => {
                    setStudentCode(e.target.value);
                    if (errorMessage) setErrorMessage('');
                  }}
                  placeholder="Contoh: LBR-sis_01"
                  className="w-full rounded-xl border border-warm-border bg-warm-canvas px-4 py-3 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-navy-primary"
                  required
                />
              </div>

              <div>
                <label
                  htmlFor="parent-pin"
                  className="block text-sm font-semibold text-navy-primary mb-1.5"
                >
                  PIN Akses Orang Tua (4–6 digit)
                </label>
                <input
                  id="parent-pin"
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  value={pin}
                  onChange={(e) => {
                    setPin(e.target.value.replace(/\D/g, ''));
                    if (errorMessage) setErrorMessage('');
                  }}
                  placeholder="Masukkan 4–6 digit angka"
                  className="w-full rounded-xl border border-warm-border bg-warm-canvas px-4 py-3 text-sm tracking-widest text-slate-800 focus:outline-none focus:ring-2 focus:ring-navy-primary"
                  required
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full bg-cta-terracotta hover:bg-cta-terracottaDark disabled:opacity-60 text-white font-semibold py-3.5 rounded-xl transition shadow-sm"
              >
                {submitting ? 'Memeriksa Akses...' : 'Lihat Progres Anak'}
              </button>
            </form>

            {errorMessage && (
              <div
                role="alert"
                className="mt-5 bg-cta-terracottaSoft border border-cta-terracotta/30 rounded-xl p-4 text-xs sm:text-sm text-cta-terracottaDark leading-relaxed"
              >
                {errorMessage}
              </div>
            )}

            <div className="mt-6 pt-5 border-t border-warm-border flex flex-col gap-2 text-xs text-slate-600">
              <div>
                Lupa PIN atau belum memiliki Kode Siswa?{' '}
                <a
                  href={waHelpHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-emerald-700 hover:underline"
                >
                  Hubungi WA Admin LPK Libra (0856-34-93-0-93)
                </a>
              </div>
              <div>
                Siswa / Instruktur / Admin?{' '}
                <Link to="/login" className="font-semibold text-navy-primary hover:underline">
                  Masuk ke Portal Akademik di sini
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const progress = cachedProgress?.progress || null;
  const studentName = progress?.student?.display_name || parentSession.display_name || 'Siswa';
  const isActive = progress?.student?.is_active !== 0;

  return (
    <div className="py-8 sm:py-12">
      <div className="max-w-[1040px] mx-auto px-4 sm:px-6 space-y-6">
        {/* Header Identitas Siswa */}
        <div className="bg-white border border-warm-border rounded-2xl p-5 sm:p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1.5">
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-900 border border-amber-200">
                Portal Pantau Orang Tua
              </span>
              <span
                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                  isActive
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : 'bg-slate-100 text-slate-700 border-slate-200'
                }`}
              >
                {isActive ? 'Siswa Aktif' : 'Alumni / Non-Aktif'}
              </span>
              <span className="text-xs font-mono text-slate-500">
                {parentSession.student_code}
              </span>
            </div>
            <h1 className="font-display font-extrabold text-navy-primary text-xl sm:text-2xl">
              {studentName}
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              Pembaruan terakhir: {formatDateTimeId(progress?.updated_at || cachedProgress?.synced_at)}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={checkingUpdate}
              onClick={() => fetchProgressSmart(progress?.row_version ?? null, true)}
              className="px-4 py-2.5 rounded-xl bg-navy-soft hover:bg-navy-primary hover:text-white text-navy-primary text-xs sm:text-sm font-semibold transition disabled:opacity-60"
            >
              {checkingUpdate ? 'Memeriksa...' : 'Cek Pembaruan'}
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="px-4 py-2.5 rounded-xl border border-warm-border hover:bg-rose-50 hover:text-rose-700 text-slate-700 text-xs sm:text-sm font-semibold transition"
            >
              Keluar
            </button>
          </div>
        </div>

        {syncNotice && (
          <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl px-4 py-2.5 text-xs sm:text-sm">
            {syncNotice}
          </div>
        )}

        {!progress ? (
          <div className="bg-white border border-warm-border rounded-2xl p-8 text-center text-sm text-slate-500">
            Memuat data progres anak Anda...
          </div>
        ) : (
          <ProgressViewer progress={progress} showPayment={true} />
        )}
      </div>
    </div>
  );
}
