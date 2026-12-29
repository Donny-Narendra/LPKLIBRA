import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import PortalLayout from '../../components/PortalLayout';
import ProgressViewer from '../../components/progress/ProgressViewer';
import { buildCertificateVerifyUrl, downloadCertificatePdf } from '../../lib/certificatePdf';
import { portalGet } from '../../lib/portalApi';
import {
  clearAllPortalCaches,
  readPortalCache,
  writePortalCache,
} from '../../lib/portalStorage';
import { syncPortalWithEdge } from '../../lib/syncEngine';

const COMPLETION_BADGE = {
  berjalan: {
    label: 'Sedang Berjalan',
    className: 'bg-cta-honeySoft text-cta-terracottaDark border border-cta-honey/40',
  },
  lulus: {
    label: 'Lulus',
    className: 'bg-status-greenSoft text-status-green border border-status-green/30',
  },
  belum_lulus: {
    label: 'Belum Lulus',
    className: 'bg-cta-terracottaSoft text-cta-terracottaDark border border-cta-terracotta/30',
  },
};

function parseJsonSafe(raw, fallback) {
  if (raw && typeof raw === 'object') return raw;
  if (typeof raw !== 'string' || raw.trim() === '') return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function formatDateId(iso) {
  if (!iso) return '-';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return String(iso);
  return date.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function isSafeExternalUrl(url) {
  if (typeof url !== 'string' || !url.trim()) return false;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function extractReportDisplay(reportJson, modulesJson) {
  const reportObj = parseJsonSafe(reportJson, {});
  const modules = Array.isArray(parseJsonSafe(modulesJson, []))
    ? parseJsonSafe(modulesJson, [])
    : [];
  const moduleTitleMap = new Map();
  for (const mod of modules) {
    if (mod && mod.code) {
      moduleTitleMap.set(mod.code, mod.title || mod.code);
    }
  }

  const scoreEntries = [];
  if (reportObj && typeof reportObj === 'object' && !Array.isArray(reportObj)) {
    if (reportObj.scores && typeof reportObj.scores === 'object' && !Array.isArray(reportObj.scores)) {
      for (const [code, val] of Object.entries(reportObj.scores)) {
        if (val !== null && val !== undefined && val !== '') {
          scoreEntries.push({
            key: code,
            label: moduleTitleMap.get(code) || code,
            value: String(val),
          });
        }
      }
    } else {
      for (const [key, val] of Object.entries(reportObj)) {
        if (key === 'notes' || key === 'catatan') continue;
        if (typeof val === 'number' || (typeof val === 'string' && val.trim() !== '' && key !== 'notes')) {
          scoreEntries.push({
            key,
            label: moduleTitleMap.get(key) || key,
            value: String(val),
          });
        }
      }
    }
  }

  const notes =
    typeof reportObj?.notes === 'string' && reportObj.notes.trim()
      ? reportObj.notes.trim()
      : typeof reportObj?.catatan === 'string' && reportObj.catatan.trim()
        ? reportObj.catatan.trim()
        : '';

  return { scoreEntries, notes };
}

function BookIcon() {
  return (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={1.9} viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.042A8.967 8.967 0 0 0 6 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 0 1 6 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 0 1 6-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0 0 18 18a8.967 8.967 0 0 0-6 2.292m0-14.25v14.25" />
    </svg>
  );
}

function ProfileIcon() {
  return (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={1.9} viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0ZM4.501 20.118a7.5 7.5 0 0 1 14.998 0A17.933 17.933 0 0 1 12 21.75c-2.676 0-5.216-.584-7.499-1.632Z" />
    </svg>
  );
}

function AwardIcon() {
  return (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={1.9} viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 18.75h-9m9 0a3 3 0 0 1 3 3h-15a3 3 0 0 1 3-3m9 0v-3.375c0-.621-.503-1.125-1.125-1.125h-.871M7.5 18.75v-3.375c0-.621.504-1.125 1.125-1.125h.872m5.007 0H9.497m5.007 0a7.454 7.454 0 0 1-.982-3.172M9.497 14.25a7.454 7.454 0 0 0 .981-3.172M5.25 4.236c-.982.143-1.954.317-2.916.52A6.003 6.003 0 0 0 7.73 9.728M5.25 4.236V4.5c0 2.108.966 3.99 2.48 5.228M5.25 4.236V2.721C7.456 2.41 9.71 2.25 12 2.25c2.291 0 4.545.16 6.75.47v1.516M7.73 9.728a6.726 6.726 0 0 0 2.748 1.35m8.272-6.842V4.5c0 2.108-.966 3.99-2.48 5.228m2.48-5.492a46.32 46.32 0 0 1 2.916.52 6.003 6.003 0 0 1-5.395 4.972m0 0a6.726 6.726 0 0 1-2.749 1.35m0 0a6.772 6.772 0 0 1-3.044 0" />
    </svg>
  );
}

function ChartIcon() {
  return (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={1.9} viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" d="M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 0 1 3 19.875v-6.75ZM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 0 1-1.125-1.125V8.625ZM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 0 1-1.125-1.125V4.125Z" />
    </svg>
  );
}

export default function StudentDashboard({ user, onLogoutComplete }) {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('classes');
  const [portalData, setPortalData] = useState({
    enrollments: [],
    classes: [],
    certificates: [],
  });
  const [syncMeta, setSyncMeta] = useState({
    status: 'loading',
    version: 0,
    syncedAt: null,
    d1Reads: 0,
    error: '',
  });
  const [syncing, setSyncing] = useState(false);
  const [downloadingCertId, setDownloadingCertId] = useState(null);
  const [certActionNotice, setCertActionNotice] = useState(null);
  const [studentProgress, setStudentProgress] = useState(null);
  const [progressLoading, setProgressLoading] = useState(false);
  const [progressError, setProgressError] = useState('');
  const [progressLoaded, setProgressLoaded] = useState(false);
  const mountedRef = useRef(true);

  const loadStudentProgress = useCallback(async () => {
    if (!user?.id) return;
    const cacheId = `progress_${user.id}`;
    const isLab = Boolean(user.lab);
    const cached = readPortalCache(cacheId, isLab);
    if (cached?.data && !studentProgress) {
      setStudentProgress(cached.data);
    }

    setProgressLoading(true);
    setProgressError('');
    const sinceParam =
      cached?.last_synced_version > 0
        ? `?since_version=${encodeURIComponent(String(cached.last_synced_version))}`
        : '';

    const res = await portalGet(`/api/progress/me${sinceParam}`);
    if (!mountedRef.current) return;
    setProgressLoading(false);

    if (res.status === 401) {
      clearAllPortalCaches();
      if (typeof onLogoutComplete === 'function') onLogoutComplete();
      navigate('/login', { replace: true });
      return;
    }

    if (!res.ok) {
      setProgressError(res.error || 'Gagal memuat progres belajar.');
      return;
    }

    setProgressLoaded(true);
    if (res.data?.unchanged && cached?.data) {
      setStudentProgress(cached.data);
      return;
    }
    if (res.data?.progress) {
      setStudentProgress(res.data.progress);
      writePortalCache(
        cacheId,
        {
          data: res.data.progress,
          last_synced_version: Number(res.data.progress.row_version || 0),
        },
        isLab
      );
    }
  }, [user?.id, user?.lab, studentProgress, navigate, onLogoutComplete]);

  useEffect(() => {
    if (activeTab === 'progress' && !progressLoaded && !progressLoading) {
      loadStudentProgress();
    }
  }, [activeTab, progressLoaded, progressLoading, loadStudentProgress]);

  const runSync = useCallback(
    async (forceDelta = false) => {
      if (!user?.id) return;
      setSyncing(true);
      setSyncMeta((prev) => ({ ...prev, error: '' }));

      const result = await syncPortalWithEdge({
        role: 'siswa',
        userId: user.id,
        isLabComputer: Boolean(user.lab),
        forceDelta,
        onLocalReady: (cached) => {
          if (!mountedRef.current || !cached?.data) return;
          setPortalData({
            enrollments: Array.isArray(cached.data.enrollments) ? cached.data.enrollments : [],
            classes: Array.isArray(cached.data.classes) ? cached.data.classes : [],
            certificates: Array.isArray(cached.data.certificates) ? cached.data.certificates : [],
          });
          setSyncMeta((prev) => ({
            ...prev,
            version: cached.last_synced_version || 0,
            syncedAt: cached.synced_at || null,
          }));
        },
      });

      if (!mountedRef.current) return;

      if (result.unauthorized) {
        clearAllPortalCaches();
        if (typeof onLogoutComplete === 'function') onLogoutComplete();
        navigate('/login', { replace: true });
        return;
      }

      if (result.data) {
        setPortalData({
          enrollments: Array.isArray(result.data.enrollments) ? result.data.enrollments : [],
          classes: Array.isArray(result.data.classes) ? result.data.classes : [],
          certificates: Array.isArray(result.data.certificates) ? result.data.certificates : [],
        });
      }

      setSyncMeta({
        status: result.status,
        version: result.version ?? 0,
        syncedAt: result.syncedAt ?? null,
        d1Reads: result.d1Reads ?? 0,
        error: result.error || '',
      });
      setSyncing(false);
    },
    [user?.id, user?.lab, navigate, onLogoutComplete]
  );

  useEffect(() => {
    mountedRef.current = true;
    runSync(false);
    return () => {
      mountedRef.current = false;
    };
  }, [runSync]);

  const handleDownloadCertificate = useCallback(async (cert) => {
    if (!cert || cert.status !== 'valid') return;
    setDownloadingCertId(cert.id);
    setCertActionNotice(null);
    try {
      const result = await downloadCertificatePdf(cert);
      if (!mountedRef.current) return;
      setCertActionNotice({
        type: 'success',
        text: `PDF sertifikat (${result.fileName}) berhasil dirakit di perangkat Anda (0 Read D1).`,
      });
    } catch (err) {
      if (!mountedRef.current) return;
      setCertActionNotice({
        type: 'error',
        text:
          (err && typeof err.message === 'string' && err.message) ||
          'Gagal merakit PDF sertifikat di perangkat Anda. Silakan coba lagi.',
      });
    } finally {
      if (mountedRef.current) {
        setDownloadingCertId(null);
      }
    }
  }, []);

  const classById = useMemo(() => {
    const map = new Map();
    for (const cls of portalData.classes) {
      if (cls?.id) map.set(cls.id, cls);
    }
    return map;
  }, [portalData.classes]);

  const graduatedCount = useMemo(
    () => portalData.enrollments.filter((e) => e.completion_status === 'lulus').length,
    [portalData.enrollments]
  );

  const syncBadgeText = useMemo(() => {
    switch (syncMeta.status) {
      case 'up_to_date_0_read':
        return 'Tersinkron (0 Read D1)';
      case 'synced_delta':
        return `Diperbarui dari server (${syncMeta.d1Reads} Read D1)`;
      case 'synced_initial':
        return `Tersinkron awal (${syncMeta.d1Reads} Read D1)`;
      case 'error':
        return 'Menampilkan cache lokal';
      default:
        return 'Menyinkronkan...';
    }
  }, [syncMeta.status, syncMeta.d1Reads]);

  const navItems = [
    {
      id: 'classes',
      label: 'Kelas & Raport',
      shortLabel: 'Kelas',
      icon: <BookIcon />,
    },
    {
      id: 'progress',
      label: 'Progres Belajar',
      shortLabel: 'Progres',
      icon: <ChartIcon />,
    },
    {
      id: 'certificates',
      label: 'Sertifikat Saya',
      shortLabel: 'Sertifikat',
      icon: <AwardIcon />,
      badge: portalData.certificates.length,
    },
    {
      id: 'profile',
      label: 'Profil & Keamanan',
      shortLabel: 'Profil',
      icon: <ProfileIcon />,
      to: '/siswa/profil',
    },
  ];

  return (
    <PortalLayout
      user={user}
      title={`Halo, ${user?.display_name || 'Siswa'}!`}
      subtitle="Pantau jadwal kelas, tautan Google Classroom, nilai raport, dan sertifikat Anda."
      navItems={navItems}
      activeTab={activeTab}
      onTabChange={setActiveTab}
      syncBadgeText={syncBadgeText}
      onSyncClick={() => {
        runSync(false);
        if (activeTab === 'progress') {
          loadStudentProgress();
        }
      }}
      syncLabel="Cek Pembaruan"
      syncing={syncing}
      onLogoutComplete={onLogoutComplete}
    >
      {/* Status Banner */}
      <div className="bg-white border border-warm-border rounded-2xl p-4 sm:p-5 mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="text-xs sm:text-sm text-slate-600">
          <span className="font-semibold text-navy-primary">Versi Data Lokal:</span>{' '}
          <span className="font-mono bg-navy-soft text-navy-primary px-2 py-0.5 rounded-md text-xs">
            v{syncMeta.version}
          </span>
          {syncMeta.syncedAt && (
            <span className="ml-2 text-slate-500">
              Terakhir diperiksa: {formatDateId(syncMeta.syncedAt)}
            </span>
          )}
        </div>
        <div className="text-xs text-slate-500">
          Reload otomatis memeriksa Penanda Versi Edge (<strong>0 Read D1</strong> jika belum ada perubahan).
        </div>
      </div>

      {syncMeta.error && (
        <div
          role="alert"
          className="mb-6 bg-cta-terracottaSoft border border-cta-terracotta/30 rounded-2xl px-4 py-3 text-sm text-cta-terracottaDark"
        >
          {syncMeta.error}
        </div>
      )}

      {/* Ringkasan Cepat */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        <div className="bg-white border border-warm-border rounded-2xl p-5">
          <div className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
            Kelas Diikuti
          </div>
          <div className="font-display font-extrabold text-3xl text-navy-primary mt-1">
            {portalData.enrollments.length}
          </div>
        </div>
        <div className="bg-white border border-warm-border rounded-2xl p-5">
          <div className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
            Status Lulus
          </div>
          <div className="font-display font-extrabold text-3xl text-status-green mt-1">
            {graduatedCount}
          </div>
        </div>
        <div className="bg-white border border-warm-border rounded-2xl p-5">
          <div className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
            Sertifikat Terbit
          </div>
          <div className="font-display font-extrabold text-3xl text-cta-terracotta mt-1">
            {portalData.certificates.length}
          </div>
        </div>
      </div>

      {/* Konten Tab Kelas & Raport */}
      {activeTab === 'classes' && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-bold text-navy-primary text-lg">
              Daftar Kelas & Raport Nilai
            </h2>
          </div>

          {portalData.enrollments.length === 0 ? (
            <div className="bg-white border border-warm-border rounded-2xl p-8 text-center">
              <div className="font-display font-bold text-navy-primary text-base mb-1">
                {syncing ? 'Memuat data kelas...' : 'Belum ada kelas terdaftar'}
              </div>
              <p className="text-sm text-slate-600">
                Hubungi Admin LPK Libra jika Anda sudah terdaftar pada angkatan aktif.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4">
              {portalData.enrollments.map((enrollment) => {
                const cls = classById.get(enrollment.class_id);
                const statusInfo =
                  COMPLETION_BADGE[enrollment.completion_status] || COMPLETION_BADGE.berjalan;
                const { scoreEntries, notes } = extractReportDisplay(
                  enrollment.report_json,
                  cls?.modules_json
                );
                const hasClassroomUrl = isSafeExternalUrl(cls?.classroom_url);

                return (
                  <article
                    key={enrollment.id}
                    className="bg-white border border-warm-border rounded-2xl p-5 sm:p-6 shadow-sm"
                  >
                    <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4 pb-4 border-b border-warm-border">
                      <div>
                        <div className="flex flex-wrap items-center gap-2 mb-1.5">
                          <span className="px-2.5 py-0.5 rounded-full bg-navy-soft text-navy-primary text-xs font-semibold">
                            {cls?.batch_code || enrollment.class_id}
                          </span>
                          <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${statusInfo.className}`}>
                            {statusInfo.label}
                          </span>
                          {cls?.status && cls.status !== 'aktif' && (
                            <span className="px-2.5 py-0.5 rounded-full bg-warm-alt text-slate-600 text-xs font-medium capitalize">
                              {cls.status}
                            </span>
                          )}
                        </div>
                        <h3 className="font-display font-bold text-navy-primary text-lg">
                          {cls?.program_name || 'Program Pelatihan LPK Libra'}
                        </h3>
                        <p className="text-sm text-slate-600 mt-1">
                          Jadwal: {cls?.schedule_text || 'Sesuai informasi admin'}
                        </p>
                      </div>

                      <div className="shrink-0">
                        {hasClassroomUrl ? (
                          <a
                            href={cls.classroom_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center justify-center gap-2 bg-cta-terracotta hover:bg-cta-terracottaDark text-white text-sm font-semibold px-4 py-2.5 rounded-xl transition"
                          >
                            <span>Buka Google Classroom</span>
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 6H5.25A2.25 2.25 0 0 0 3 8.25v10.5A2.25 2.25 0 0 0 5.25 21h10.5A2.25 2.25 0 0 0 18 18.75V10.5m-10.5 6L21 3m0 0h-5.25M21 3v5.25" />
                            </svg>
                          </a>
                        ) : (
                          <span className="inline-flex items-center px-3 py-2 rounded-xl bg-warm-alt border border-warm-border text-xs text-slate-600">
                            Tautan Google Classroom belum diatur
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="pt-4">
                      <div className="text-xs font-semibold text-navy-primary uppercase tracking-wide mb-3">
                        Rincian Nilai Modul
                      </div>

                      {scoreEntries.length > 0 ? (
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-3">
                          {scoreEntries.map((item) => (
                            <div
                              key={item.key}
                              className="bg-warm-canvas border border-warm-border rounded-xl px-3.5 py-2.5"
                            >
                              <div className="text-xs text-slate-500 truncate">{item.label}</div>
                              <div className="font-display font-bold text-lg text-navy-primary mt-0.5">
                                {item.value}
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-sm text-slate-500 italic mb-3">
                          Belum ada nilai modul yang diinput oleh instruktur.
                        </p>
                      )}

                      {notes && (
                        <div className="bg-warm-alt border border-warm-border rounded-xl px-4 py-3 text-sm text-slate-700">
                          <span className="font-semibold text-navy-primary">Catatan Instruktur: </span>
                          {notes}
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Konten Tab Sertifikat */}
      {activeTab === 'certificates' && (
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <h2 className="font-display font-bold text-navy-primary text-lg">
              Sertifikat Kelulusan Saya
            </h2>
            <span className="text-xs text-slate-500">
              PDF dirakit langsung di browser Anda (0 Read D1)
            </span>
          </div>

          {certActionNotice && (
            <div
              role={certActionNotice.type === 'error' ? 'alert' : 'status'}
              className={`rounded-2xl px-4 py-3 text-sm border flex items-start justify-between gap-3 ${
                certActionNotice.type === 'error'
                  ? 'bg-cta-terracottaSoft border-cta-terracotta/30 text-cta-terracottaDark'
                  : 'bg-status-greenSoft border-status-green/30 text-status-green'
              }`}
            >
              <span>{certActionNotice.text}</span>
              <button
                type="button"
                onClick={() => setCertActionNotice(null)}
                className="text-xs font-semibold underline shrink-0"
              >
                Tutup
              </button>
            </div>
          )}

          {portalData.certificates.length === 0 ? (
            <div className="bg-white border border-warm-border rounded-2xl p-8 text-center">
              <div className="font-display font-bold text-navy-primary text-base mb-1">
                Belum ada sertifikat terbit
              </div>
              <p className="text-sm text-slate-600">
                Sertifikat akan muncul otomatis di sini setelah Anda menyelesaikan program dan diterbitkan oleh Admin.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {portalData.certificates.map((cert) => {
                const snapshot = parseJsonSafe(cert.program_snapshot_json, {});
                const programTitle =
                  snapshot?.program_name || snapshot?.name || 'Program Sertifikasi LPK Libra';
                const batchInfo = snapshot?.batch_code || '';
                const isValid = cert.status === 'valid';
                const isDownloading = downloadingCertId === cert.id;
                const verifyHref = `/cek-sertifikat?nomor=${encodeURIComponent(cert.cert_number)}`;
                const officialVerifyUrl = buildCertificateVerifyUrl(cert.cert_number);

                return (
                  <article
                    key={cert.id}
                    className="bg-white border border-warm-border rounded-2xl p-5 shadow-sm flex flex-col justify-between gap-4"
                  >
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                        <span className="font-mono text-xs font-semibold bg-navy-soft text-navy-primary px-2.5 py-1 rounded-lg">
                          {cert.cert_number}
                        </span>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                            isValid
                              ? 'bg-status-greenSoft text-status-green border border-status-green/30'
                              : 'bg-cta-terracottaSoft text-cta-terracottaDark border border-cta-terracotta/30'
                          }`}
                        >
                          {isValid ? 'Valid' : 'Dicabut'}
                        </span>
                      </div>

                      <h3 className="font-display font-bold text-navy-primary text-base">
                        {programTitle}
                      </h3>
                      <div className="text-sm text-slate-700 mt-1">
                        Atas nama: <strong>{cert.graduate_name}</strong>
                      </div>
                      <div className="text-xs text-slate-500 mt-1">
                        Terbit: {formatDateId(cert.issued_at)}
                        {batchInfo ? ` · Angkatan ${batchInfo}` : ''}
                      </div>
                    </div>

                    <div className="pt-3 border-t border-warm-border flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        disabled={!isValid || isDownloading}
                        onClick={() => handleDownloadCertificate(cert)}
                        className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition bg-cta-terracotta hover:bg-cta-terracottaDark text-white disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75V16.5M16.5 12 12 16.5m0 0L7.5 12m4.5 4.5V3" />
                        </svg>
                        <span>
                          {isDownloading ? 'Merakit PDF...' : 'Unduh Sertifikat PDF'}
                        </span>
                      </button>

                      <Link
                        to={verifyHref}
                        title={`Verifikasi di ${officialVerifyUrl}`}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-navy-soft hover:bg-navy-primary/10 text-navy-primary text-xs sm:text-sm font-semibold transition"
                      >
                        <span>Cek Online</span>
                        <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 6H5.25A2.25 2.25 0 0 0 3 8.25v10.5A2.25 2.25 0 0 0 5.25 21h10.5A2.25 2.25 0 0 0 18 18.75V10.5m-10.5 6L21 3m0 0h-5.25M21 3v5.25" />
                        </svg>
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {activeTab === 'progress' && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display font-bold text-navy-primary text-lg">
                Progres Belajar Saya
              </h2>
              <p className="text-xs text-slate-600">
                Ringkasan kehadiran, penguasaan materi, nilai tugas/tes, tugas alumni, dan catatan mentor.
              </p>
            </div>
            <button
              type="button"
              disabled={progressLoading}
              onClick={loadStudentProgress}
              className="px-3.5 py-2 rounded-xl bg-navy-soft hover:bg-navy-primary hover:text-white text-navy-primary text-xs font-semibold transition disabled:opacity-60"
            >
              {progressLoading ? 'Memeriksa...' : 'Cek Pembaruan Progres'}
            </button>
          </div>

          {progressError && (
            <div className="bg-cta-terracottaSoft border border-cta-terracotta/30 rounded-xl p-3.5 text-xs sm:text-sm text-cta-terracottaDark">
              {progressError}
            </div>
          )}

          {progressLoading && !studentProgress ? (
            <div className="bg-white border border-warm-border rounded-2xl p-8 text-center text-sm text-slate-500">
              Memuat progres belajar...
            </div>
          ) : (
            <ProgressViewer progress={studentProgress} showPayment={false} />
          )}
        </section>
      )}
    </PortalLayout>
  );
}
