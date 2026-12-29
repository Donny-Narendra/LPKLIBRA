import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import PortalLayout from '../../components/PortalLayout';
import InstructorProgressDrawer from '../../components/progress/InstructorProgressDrawer';
import { portalGet, portalPatch } from '../../lib/portalApi';
import { clearAllPortalCaches, writePortalCache } from '../../lib/portalStorage';
import { mergeRowsById, syncPortalWithEdge } from '../../lib/syncEngine';

const STATUS_OPTIONS = [
  { value: 'berjalan', label: 'Berjalan' },
  { value: 'lulus', label: 'Lulus' },
  { value: 'belum_lulus', label: 'Belum Lulus' },
];

function sortJsonValue(value) {
  if (Array.isArray(value)) {
    return value.map(sortJsonValue);
  }
  if (value !== null && typeof value === 'object') {
    const sorted = {};
    for (const key of Object.keys(value).sort()) {
      sorted[key] = sortJsonValue(value[key]);
    }
    return sorted;
  }
  return value;
}

function parseJsonObjectSafe(raw) {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    return raw;
  }
  if (typeof raw !== 'string' || raw.trim() === '') {
    return {};
  }
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function parseModulesSafe(raw) {
  if (Array.isArray(raw)) return raw;
  if (typeof raw !== 'string' || raw.trim() === '') return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function normalizeReportForDiff(obj) {
  const base = obj && typeof obj === 'object' && !Array.isArray(obj) ? obj : {};
  const next = {};

  for (const key of Object.keys(base)) {
    if (key === 'scores' && base.scores && typeof base.scores === 'object' && !Array.isArray(base.scores)) {
      const cleanScores = {};
      for (const sk of Object.keys(base.scores)) {
        const val = base.scores[sk];
        if (val !== '' && val !== null && val !== undefined && Number.isFinite(Number(val))) {
          cleanScores[sk] = Number(val);
        }
      }
      if (Object.keys(cleanScores).length > 0) {
        next.scores = cleanScores;
      }
    } else if (key === 'notes') {
      const trimmed = typeof base.notes === 'string' ? base.notes.trim() : '';
      if (trimmed !== '') {
        next.notes = trimmed;
      }
    } else {
      next[key] = base[key];
    }
  }

  return next;
}

function canonicalStringifyReport(obj) {
  return JSON.stringify(sortJsonValue(normalizeReportForDiff(obj)));
}

function buildReportsMap(enrollments) {
  const map = {};
  if (!Array.isArray(enrollments)) return map;
  for (const row of enrollments) {
    if (!row?.id) continue;
    map[row.id] = {
      completion_status: row.completion_status || 'berjalan',
      reportObj: parseJsonObjectSafe(row.report_json),
    };
  }
  return map;
}

function readScoreInput(reportObj, code) {
  if (reportObj?.scores && typeof reportObj.scores === 'object' && reportObj.scores[code] !== undefined) {
    return String(reportObj.scores[code]);
  }
  if (reportObj && reportObj[code] !== undefined && typeof reportObj[code] !== 'object') {
    return String(reportObj[code]);
  }
  return '';
}

function ClassesIcon() {
  return (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={1.9} viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" d="M4.26 10.147a60.438 60.438 0 0 0-.491 6.347A48.62 48.62 0 0 1 12 20.904a48.62 48.62 0 0 1 8.232-4.41 60.46 60.46 0 0 0-.491-6.347m-15.482 0a50.636 50.636 0 0 0-2.658-.813A59.906 59.906 0 0 1 12 3.493a59.903 59.903 0 0 1 10.399 5.84c-.896.248-1.783.52-2.658.814m-15.482 0A50.717 50.717 0 0 1 12 13.489a50.702 50.702 0 0 1 7.74-3.342" />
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

function ArchiveIcon() {
  return (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={1.9} viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" d="m20.25 7.5-.625 10.632a2.25 2.25 0 0 1-2.247 2.118H6.622a2.25 2.25 0 0 1-2.247-2.118L3.75 7.5M10 11.25h4M3.375 7.5h17.25c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125Z" />
    </svg>
  );
}

export default function InstructorDashboard({ user, onLogoutComplete }) {
  const navigate = useNavigate();
  const mountedRef = useRef(true);
  const hasDirtyRef = useRef(false);

  const [activeTab, setActiveTab] = useState('active');
  const [activeClasses, setActiveClasses] = useState([]);
  const [enrollments, setEnrollments] = useState([]);
  const [selectedClassId, setSelectedClassId] = useState('');

  const [originalReportsById, setOriginalReportsById] = useState({});
  const [draftReportsById, setDraftReportsById] = useState({});
  const [classroomDraftByClassId, setClassroomDraftByClassId] = useState({});

  const [syncMeta, setSyncMeta] = useState({
    status: 'loading',
    version: 0,
    d1Reads: 0,
    error: '',
  });
  const [syncing, setSyncing] = useState(false);

  const [classroomSaving, setClassroomSaving] = useState(false);
  const [classroomNotice, setClassroomNotice] = useState(null);
  const [reportsSaving, setReportsSaving] = useState(false);
  const [reportsNotice, setReportsNotice] = useState(null);
  const [progressStudent, setProgressStudent] = useState(null);

  // Lazy load state untuk tab Arsip Kelas
  const [archiveLoaded, setArchiveLoaded] = useState(false);
  const [archiveLoading, setArchiveLoading] = useState(false);
  const [archiveClasses, setArchiveClasses] = useState([]);
  const [archiveError, setArchiveError] = useState('');
  const [archiveHasMore, setArchiveHasMore] = useState(false);
  const [archiveOffset, setArchiveOffset] = useState(0);
  const [archiveReads, setArchiveReads] = useState(null);

  const handleUnauthorized = useCallback(() => {
    clearAllPortalCaches();
    if (typeof onLogoutComplete === 'function') onLogoutComplete();
    navigate('/login', { replace: true });
  }, [navigate, onLogoutComplete]);

  const applyActivePayload = useCallback((data) => {
    const classesList = Array.isArray(data?.classes)
      ? data.classes.filter((c) => !c.status || c.status === 'aktif')
      : [];
    const enrollmentsList = Array.isArray(data?.enrollments) ? data.enrollments : [];

    setActiveClasses(classesList);
    setEnrollments(enrollmentsList);

    const reportsMap = buildReportsMap(enrollmentsList);
    setOriginalReportsById(reportsMap);
    setDraftReportsById(reportsMap);

    const urlDrafts = {};
    for (const cls of classesList) {
      urlDrafts[cls.id] = cls.classroom_url || '';
    }
    setClassroomDraftByClassId(urlDrafts);

    setSelectedClassId((prev) => {
      if (prev && classesList.some((c) => c.id === prev)) return prev;
      return classesList[0]?.id || '';
    });
  }, []);

  const runSync = useCallback(
    async (forceDelta = false) => {
      if (!user?.id) return;
      setSyncing(true);
      setSyncMeta((prev) => ({ ...prev, error: '' }));

      let hydratedFromCache = false;
      const result = await syncPortalWithEdge({
        role: 'instruktur',
        userId: user.id,
        isLabComputer: Boolean(user.lab),
        forceDelta,
        onLocalReady: (cached) => {
          if (!mountedRef.current || !cached?.data) return;
          hydratedFromCache = true;
          // Jangan menimpa draf lokal bila user sudah punya perubahan yang belum disimpan.
          if (!hasDirtyRef.current) {
            applyActivePayload(cached.data);
          }
          setSyncMeta((prev) => ({
            ...prev,
            version: cached.last_synced_version || 0,
          }));
        },
      });

      if (!mountedRef.current) return;

      if (result.unauthorized) {
        handleUnauthorized();
        return;
      }

      if (result.data && !(hydratedFromCache && result.status === 'up_to_date_0_read')) {
        applyActivePayload(result.data);
      }

      setSyncMeta({
        status: result.status,
        version: result.version ?? 0,
        d1Reads: result.d1Reads ?? 0,
        error: result.error || '',
      });
      setSyncing(false);
    },
    [user?.id, user?.lab, applyActivePayload, handleUnauthorized]
  );

  useEffect(() => {
    mountedRef.current = true;
    runSync(false);
    return () => {
      mountedRef.current = false;
    };
  }, [runSync]);

  const loadArchiveClasses = useCallback(
    async (offset = 0, append = false) => {
      if (archiveLoading) return;
      setArchiveLoading(true);
      setArchiveError('');

      const res = await portalGet(
        `/api/instructor/sync?scope=archive&limit=20&offset=${offset}`
      );

      if (!mountedRef.current) return;

      if (res.status === 401) {
        handleUnauthorized();
        return;
      }

      if (!res.ok) {
        setArchiveError(res.error || 'Gagal memuat arsip kelas.');
        setArchiveLoading(false);
        return;
      }

      const fetched = Array.isArray(res.data?.classes) ? res.data.classes : [];
      setArchiveClasses((prev) => (append ? mergeRowsById(prev, fetched) : fetched));
      setArchiveHasMore(Boolean(res.data?.pagination?.has_more));
      setArchiveOffset(offset + fetched.length);
      setArchiveReads(res.d1Reads);
      setArchiveLoaded(true);
      setArchiveLoading(false);
    },
    [archiveLoading, handleUnauthorized]
  );

  function handleTabChange(nextTab) {
    setActiveTab(nextTab);
    // Lazy load: baru memanggil endpoint archive saat tab Arsip diklik pertama kali.
    if (nextTab === 'archive' && !archiveLoaded && !archiveLoading) {
      loadArchiveClasses(0, false);
    }
  }

  const selectedClass = useMemo(
    () => activeClasses.find((c) => c.id === selectedClassId) || null,
    [activeClasses, selectedClassId]
  );

  const selectedModules = useMemo(
    () => parseModulesSafe(selectedClass?.modules_json),
    [selectedClass?.modules_json]
  );

  const classEnrollments = useMemo(
    () => enrollments.filter((row) => row.class_id === selectedClassId),
    [enrollments, selectedClassId]
  );

  // Hitung dirtyRows secara client-side diff terhadap originalReportsById.
  const dirtyRows = useMemo(() => {
    const changed = [];
    for (const row of classEnrollments) {
      const orig = originalReportsById[row.id];
      const draft = draftReportsById[row.id];
      if (!orig || !draft) continue;

      const statusChanged = draft.completion_status !== orig.completion_status;
      const reportCanonicalDraft = canonicalStringifyReport(draft.reportObj);
      const reportCanonicalOrig = canonicalStringifyReport(orig.reportObj);
      const reportChanged = reportCanonicalDraft !== reportCanonicalOrig;

      if (statusChanged || reportChanged) {
        changed.push({
          id: row.id,
          completion_status: draft.completion_status,
          report_json: reportCanonicalDraft,
        });
      }
    }
    return changed;
  }, [classEnrollments, originalReportsById, draftReportsById]);

  const dirtyIdSet = useMemo(
    () => new Set(dirtyRows.map((item) => item.id)),
    [dirtyRows]
  );

  const dirtyCountByClass = useMemo(() => {
    const counts = {};
    for (const row of enrollments) {
      const orig = originalReportsById[row.id];
      const draft = draftReportsById[row.id];
      if (!orig || !draft) continue;
      if (
        draft.completion_status !== orig.completion_status ||
        canonicalStringifyReport(draft.reportObj) !== canonicalStringifyReport(orig.reportObj)
      ) {
        counts[row.class_id] = (counts[row.class_id] || 0) + 1;
      }
    }
    return counts;
  }, [enrollments, originalReportsById, draftReportsById]);

  function handleStatusChange(enrollmentId, nextStatus) {
    setReportsNotice(null);
    setDraftReportsById((prev) => ({
      ...prev,
      [enrollmentId]: {
        ...(prev[enrollmentId] || { reportObj: {} }),
        completion_status: nextStatus,
      },
    }));
  }

  function handleScoreChange(enrollmentId, moduleCode, rawValue) {
    setReportsNotice(null);
    setDraftReportsById((prev) => {
      const current = prev[enrollmentId] || { completion_status: 'berjalan', reportObj: {} };
      const nextReport = { ...current.reportObj };
      const nextScores = {
        ...(nextReport.scores && typeof nextReport.scores === 'object' ? nextReport.scores : {}),
      };
      if (rawValue === '') {
        delete nextScores[moduleCode];
      } else {
        nextScores[moduleCode] = rawValue;
      }
      nextReport.scores = nextScores;
      return {
        ...prev,
        [enrollmentId]: {
          ...current,
          reportObj: nextReport,
        },
      };
    });
  }

  function handleNotesChange(enrollmentId, nextNotes) {
    setReportsNotice(null);
    setDraftReportsById((prev) => {
      const current = prev[enrollmentId] || { completion_status: 'berjalan', reportObj: {} };
      return {
        ...prev,
        [enrollmentId]: {
          ...current,
          reportObj: {
            ...current.reportObj,
            notes: nextNotes,
          },
        },
      };
    });
  }

  function handleResetClassDraft() {
    setReportsNotice(null);
    setDraftReportsById((prev) => {
      const next = { ...prev };
      for (const row of classEnrollments) {
        if (originalReportsById[row.id]) {
          next[row.id] = originalReportsById[row.id];
        }
      }
      return next;
    });
  }

  async function handleSaveClassroom(e) {
    e.preventDefault();
    if (!selectedClass || classroomSaving) return;

    const draftUrl = (classroomDraftByClassId[selectedClass.id] ?? '').trim();
    const originalUrl = (selectedClass.classroom_url ?? '').trim();

    // Client-side diff: 0 Write bila URL tidak berubah.
    if (draftUrl === originalUrl) {
      setClassroomNotice({
        type: 'info',
        text: 'Tidak ada perubahan tautan Google Classroom (0 Write).',
      });
      return;
    }

    if (draftUrl !== '') {
      let valid = false;
      try {
        const parsed = new URL(draftUrl);
        valid =
          parsed.protocol === 'https:' &&
          parsed.hostname.toLowerCase() === 'classroom.google.com';
      } catch {
        valid = false;
      }
      if (!valid) {
        setClassroomNotice({
          type: 'error',
          text: 'Tautan harus menggunakan https://classroom.google.com/ atau dikosongkan untuk menghapus.',
        });
        return;
      }
    }

    setClassroomSaving(true);
    setClassroomNotice(null);

    const res = await portalPatch(
      `/api/instructor/classes/${encodeURIComponent(selectedClass.id)}/classroom`,
      { classroom_url: draftUrl }
    );

    if (!mountedRef.current) return;

    if (res.status === 401) {
      handleUnauthorized();
      return;
    }

    if (!res.ok) {
      setClassroomNotice({
        type: 'error',
        text: res.error || 'Gagal memperbarui tautan Google Classroom.',
      });
      setClassroomSaving(false);
      return;
    }

    // Patch langsung state & cache lokal dari respons tanpa Read ulang (0 Read pasca-simpan).
    const patchedClass = { ...selectedClass, ...(res.data?.class || {}) };
    const nextClasses = activeClasses.map((cls) =>
      cls.id === selectedClass.id ? patchedClass : cls
    );
    const nextVersion = Math.max(
      syncMeta.version,
      Number(res.data?.instructor_version) || 0,
      Number(patchedClass.row_version) || 0
    );

    setActiveClasses(nextClasses);
    setClassroomDraftByClassId((prev) => ({
      ...prev,
      [selectedClass.id]: patchedClass.classroom_url || '',
    }));
    writePortalCache(
      user.id,
      {
        data: { classes: nextClasses, enrollments },
        last_synced_version: nextVersion,
        synced_at: new Date().toISOString(),
      },
      Boolean(user.lab)
    );
    setSyncMeta((prev) => ({ ...prev, version: nextVersion }));

    if (res.data?.unchanged) {
      setClassroomNotice({
        type: 'info',
        text: 'Tidak ada perubahan tautan Google Classroom (0 Write).',
      });
    } else {
      setClassroomNotice({
        type: 'success',
        text: `Tautan tersimpan (${res.d1Writes} Write, 0 Read pasca-simpan). ${res.data?.notified_students ?? 0} siswa menerima penanda pembaruan.`,
      });
    }
    setClassroomSaving(false);
  }

  async function handleSaveReports() {
    if (!selectedClass || reportsSaving) return;

    // Client-side diff: 0 Write bila tidak ada baris berubah.
    if (dirtyRows.length === 0) {
      setReportsNotice({
        type: 'info',
        text: 'Tidak ada perubahan nilai untuk disimpan (0 Write).',
      });
      return;
    }

    setReportsSaving(true);
    setReportsNotice(null);

    const res = await portalPatch(
      `/api/instructor/classes/${encodeURIComponent(selectedClass.id)}/reports`,
      { dirty_rows: dirtyRows }
    );

    if (!mountedRef.current) return;

    if (res.status === 401) {
      handleUnauthorized();
      return;
    }

    if (!res.ok) {
      setReportsNotice({
        type: 'error',
        text: res.error || 'Gagal menyimpan perubahan nilai siswa.',
      });
      setReportsSaving(false);
      return;
    }

    const updatedRows = Array.isArray(res.data?.updated) ? res.data.updated : [];
    if (updatedRows.length === 0) {
      setReportsNotice({
        type: 'info',
        text: 'Tidak ada perubahan nilai untuk disimpan (0 Write).',
      });
      setReportsSaving(false);
      return;
    }

    // Patch state & cache lokal langsung dari respons simpan (0 Read pasca-simpan).
    const nextEnrollments = mergeRowsById(enrollments, updatedRows);
    const updatedMap = buildReportsMap(updatedRows);
    const nextVersion = Math.max(
      syncMeta.version,
      Number(res.data?.instructor_version) || 0,
      ...updatedRows.map((row) => Number(row.row_version) || 0)
    );

    setEnrollments(nextEnrollments);
    setOriginalReportsById((prev) => ({ ...prev, ...updatedMap }));
    setDraftReportsById((prev) => ({ ...prev, ...updatedMap }));

    writePortalCache(
      user.id,
      {
        data: { classes: activeClasses, enrollments: nextEnrollments },
        last_synced_version: nextVersion,
        synced_at: new Date().toISOString(),
      },
      Boolean(user.lab)
    );
    setSyncMeta((prev) => ({ ...prev, version: nextVersion }));

    setReportsNotice({
      type: 'success',
      text: `${updatedRows.length} siswa berhasil disimpan (${res.d1Writes} Write, 0 Read pasca-simpan).`,
    });
    setReportsSaving(false);
  }

  const syncBadgeText = useMemo(() => {
    switch (syncMeta.status) {
      case 'up_to_date_0_read':
        return 'Tersinkron (0 Read D1)';
      case 'synced_delta':
        return `Diperbarui (${syncMeta.d1Reads} Read D1)`;
      case 'synced_initial':
        return `Kelas aktif siap (${syncMeta.d1Reads} Read D1)`;
      case 'error':
        return 'Menampilkan cache lokal';
      default:
        return 'Menyinkronkan...';
    }
  }, [syncMeta.status, syncMeta.d1Reads]);

  const totalDirtyAllClasses = useMemo(
    () => Object.values(dirtyCountByClass).reduce((sum, n) => sum + n, 0),
    [dirtyCountByClass]
  );

  useEffect(() => {
    hasDirtyRef.current = totalDirtyAllClasses > 0;
  }, [totalDirtyAllClasses]);

  const navItems = [
    {
      id: 'active',
      label: 'Kelas Aktif',
      shortLabel: 'Aktif',
      icon: <ClassesIcon />,
      badge: totalDirtyAllClasses,
    },
    {
      id: 'archive',
      label: 'Arsip Kelas',
      shortLabel: 'Arsip',
      icon: <ArchiveIcon />,
    },
    {
      id: 'profile',
      label: 'Profil & Keamanan',
      shortLabel: 'Profil',
      icon: <ProfileIcon />,
      to: '/instruktur/profil',
    },
  ];

  return (
    <PortalLayout
      user={user}
      title={`Ruang Instruktur — ${user?.display_name || 'Instruktur'}`}
      subtitle="Kelola tautan Google Classroom dan raport siswa per angkatan (Patch-Only Write)."
      navItems={navItems}
      activeTab={activeTab}
      onTabChange={handleTabChange}
      syncBadgeText={syncBadgeText}
      onSyncClick={() => runSync(false)}
      syncLabel="Cek Pembaruan"
      syncing={syncing}
      onLogoutComplete={onLogoutComplete}
    >
      {syncMeta.error && (
        <div
          role="alert"
          className="mb-5 bg-cta-terracottaSoft border border-cta-terracotta/30 rounded-2xl px-4 py-3 text-sm text-cta-terracottaDark"
        >
          {syncMeta.error}
        </div>
      )}

      {/* TAB KELAS AKTIF */}
      {activeTab === 'active' && (
        <div className="space-y-6">
          {/* Pemilih Kelas Aktif */}
          <section className="bg-white border border-warm-border rounded-2xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h2 className="font-display font-bold text-navy-primary text-base">
                Pilih Kelas Aktif ({activeClasses.length})
              </h2>
              <span className="text-xs text-slate-500">
                Versi lokal: <span className="font-mono font-semibold text-navy-primary">v{syncMeta.version}</span>
              </span>
            </div>

            {activeClasses.length === 0 ? (
              <p className="text-sm text-slate-600">
                {syncing
                  ? 'Memuat daftar kelas aktif...'
                  : 'Saat ini belum ada kelas berstatus aktif yang ditugaskan kepada Anda.'}
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {activeClasses.map((cls) => {
                  const isSelected = cls.id === selectedClassId;
                  const studentCount = enrollments.filter((e) => e.class_id === cls.id).length;
                  const dirtyCount = dirtyCountByClass[cls.id] || 0;

                  return (
                    <button
                      key={cls.id}
                      type="button"
                      onClick={() => {
                        setSelectedClassId(cls.id);
                        setClassroomNotice(null);
                        setReportsNotice(null);
                      }}
                      className={`text-left rounded-xl p-4 border transition ${
                        isSelected
                          ? 'bg-navy-soft border-navy-primary ring-1 ring-navy-primary'
                          : 'bg-warm-canvas border-warm-border hover:bg-warm-alt'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-white text-navy-primary border border-warm-border">
                          {cls.batch_code}
                        </span>
                        {dirtyCount > 0 && (
                          <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-cta-terracotta text-white">
                            {dirtyCount} belum disimpan
                          </span>
                        )}
                      </div>
                      <div className="font-display font-bold text-navy-primary text-sm leading-snug">
                        {cls.program_name || 'Program LPK Libra'}
                      </div>
                      <div className="text-xs text-slate-600 mt-1">
                        {cls.schedule_text || 'Jadwal fleksibel'} · {studentCount} siswa
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {selectedClass && (
            <>
              {/* Form Tautan Google Classroom (Level Kelas) */}
              <section className="bg-white border border-warm-border rounded-2xl p-5 sm:p-6">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
                  <div>
                    <h2 className="font-display font-bold text-navy-primary text-base">
                      Tautan Google Classroom — {selectedClass.batch_code}
                    </h2>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Cukup 1 kali simpan di level kelas (berlaku untuk seluruh siswa pada angkatan ini).
                    </p>
                  </div>
                </div>

                <form onSubmit={handleSaveClassroom} className="flex flex-col sm:flex-row gap-3">
                  <input
                    type="text"
                    value={classroomDraftByClassId[selectedClass.id] ?? ''}
                    onChange={(e) => {
                      const val = e.target.value;
                      setClassroomNotice(null);
                      setClassroomDraftByClassId((prev) => ({
                        ...prev,
                        [selectedClass.id]: val,
                      }));
                    }}
                    placeholder="https://classroom.google.com/c/..."
                    className="flex-1 rounded-xl border border-warm-border bg-warm-canvas px-4 py-2.5 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-navy-primary"
                  />
                  <button
                    type="submit"
                    disabled={classroomSaving}
                    className="shrink-0 bg-navy-primary hover:bg-navy-dark disabled:opacity-60 text-white text-sm font-semibold px-5 py-2.5 rounded-xl transition"
                  >
                    {classroomSaving ? 'Menyimpan...' : 'Simpan Tautan'}
                  </button>
                </form>

                {classroomNotice && (
                  <div
                    role="status"
                    className={`mt-3 rounded-xl px-4 py-2.5 text-xs sm:text-sm border ${
                      classroomNotice.type === 'success'
                        ? 'bg-status-greenSoft text-status-green border-status-green/30'
                        : classroomNotice.type === 'error'
                          ? 'bg-cta-terracottaSoft text-cta-terracottaDark border-cta-terracotta/30'
                          : 'bg-warm-alt text-slate-700 border-warm-border'
                    }`}
                  >
                    {classroomNotice.text}
                  </div>
                )}
              </section>

              {/* Editor Raport Siswa (Draf Lokal + Batch Dirty Save) */}
              <section className="bg-white border border-warm-border rounded-2xl p-5 sm:p-6">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4 pb-4 border-b border-warm-border">
                  <div>
                    <h2 className="font-display font-bold text-navy-primary text-base">
                      Editor Raport Siswa ({classEnrollments.length} / 8)
                    </h2>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Perubahan disimpan sebagai draf lokal terlebih dahulu. Hanya siswa yang diubah yang akan dikirim ke D1.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {dirtyRows.length > 0 && (
                      <button
                        type="button"
                        onClick={handleResetClassDraft}
                        disabled={reportsSaving}
                        className="px-3.5 py-2 rounded-xl border border-warm-border bg-warm-canvas hover:bg-warm-alt text-slate-700 text-xs sm:text-sm font-semibold transition"
                      >
                        Batalkan Draf
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleSaveReports}
                      disabled={reportsSaving}
                      className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-cta-terracotta hover:bg-cta-terracottaDark disabled:opacity-60 text-white text-sm font-semibold transition"
                    >
                      <span>{reportsSaving ? 'Menyimpan...' : 'Simpan Nilai'}</span>
                      {dirtyRows.length > 0 && (
                        <span className="px-2 py-0.5 rounded-full bg-white/20 text-xs font-bold">
                          {dirtyRows.length}
                        </span>
                      )}
                    </button>
                  </div>
                </div>

                {dirtyRows.length > 0 && (
                  <div className="mb-4 rounded-xl bg-cta-honeySoft border border-cta-honey/40 px-4 py-2.5 text-xs sm:text-sm text-cta-terracottaDark font-medium">
                    {dirtyRows.length} siswa memiliki perubahan belum disimpan. Klik{' '}
                    <strong>Simpan Nilai</strong> untuk menyimpan sekaligus dalam 1 transaksi batch.
                  </div>
                )}

                {reportsNotice && (
                  <div
                    role="status"
                    className={`mb-4 rounded-xl px-4 py-2.5 text-xs sm:text-sm border ${
                      reportsNotice.type === 'success'
                        ? 'bg-status-greenSoft text-status-green border-status-green/30'
                        : reportsNotice.type === 'error'
                          ? 'bg-cta-terracottaSoft text-cta-terracottaDark border-cta-terracotta/30'
                          : 'bg-warm-alt text-slate-700 border-warm-border'
                    }`}
                  >
                    {reportsNotice.text}
                  </div>
                )}

                {classEnrollments.length === 0 ? (
                  <div className="rounded-xl bg-warm-canvas border border-warm-border p-6 text-center text-sm text-slate-600">
                    Belum ada siswa yang terdaftar pada kelas ini.
                  </div>
                ) : (
                  <div className="space-y-4">
                    {classEnrollments.map((row) => {
                      const draft = draftReportsById[row.id] || {
                        completion_status: row.completion_status || 'berjalan',
                        reportObj: {},
                      };
                      const isDirty = dirtyIdSet.has(row.id);

                      return (
                        <div
                          key={row.id}
                          className={`rounded-2xl border p-4 transition ${
                            isDirty
                              ? 'border-cta-terracotta/60 bg-cta-terracottaSoft/40'
                              : 'border-warm-border bg-warm-canvas'
                          }`}
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-3">
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-display font-bold text-navy-primary text-sm sm:text-base">
                                  {row.display_name || row.student_id}
                                </span>
                                {isDirty && (
                                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-cta-terracotta text-white">
                                    Belum disimpan
                                  </span>
                                )}
                              </div>
                              <div className="text-xs text-slate-500 font-mono">
                                {row.login_id || row.student_id}
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  setProgressStudent({
                                    student_id: row.student_id,
                                    student_name: row.display_name || row.student_id,
                                  })
                                }
                                className="px-3 py-1.5 rounded-xl bg-navy-primary hover:bg-navy-dark text-white text-xs font-semibold transition"
                              >
                                Kelola Progres
                              </button>
                              <label
                                htmlFor={`status-${row.id}`}
                                className="text-xs font-semibold text-slate-600"
                              >
                                Status:
                              </label>
                              <select
                                id={`status-${row.id}`}
                                value={draft.completion_status}
                                onChange={(e) => handleStatusChange(row.id, e.target.value)}
                                className="rounded-xl border border-warm-border bg-white px-3 py-1.5 text-sm text-navy-primary font-semibold focus:outline-none focus:ring-2 focus:ring-navy-primary"
                              >
                                {STATUS_OPTIONS.map((opt) => (
                                  <option key={opt.value} value={opt.value}>
                                    {opt.label}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>

                          {selectedModules.length > 0 && (
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-3">
                              {selectedModules.map((mod) => (
                                <div key={mod.code}>
                                  <label
                                    htmlFor={`score-${row.id}-${mod.code}`}
                                    className="block text-xs font-medium text-slate-600 mb-1 truncate"
                                    title={mod.title}
                                  >
                                    {mod.title}
                                  </label>
                                  <input
                                    id={`score-${row.id}-${mod.code}`}
                                    type="number"
                                    min="0"
                                    max="100"
                                    step="1"
                                    placeholder="0-100"
                                    value={readScoreInput(draft.reportObj, mod.code)}
                                    onChange={(e) =>
                                      handleScoreChange(row.id, mod.code, e.target.value)
                                    }
                                    className="w-full rounded-xl border border-warm-border bg-white px-3 py-2 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-navy-primary"
                                  />
                                </div>
                              ))}
                            </div>
                          )}

                          <div>
                            <label
                              htmlFor={`notes-${row.id}`}
                              className="block text-xs font-medium text-slate-600 mb-1"
                            >
                              Catatan Instruktur
                            </label>
                            <textarea
                              id={`notes-${row.id}`}
                              rows={2}
                              value={typeof draft.reportObj?.notes === 'string' ? draft.reportObj.notes : ''}
                              onChange={(e) => handleNotesChange(row.id, e.target.value)}
                              placeholder="Tulis perkembangan belajar atau umpan balik singkat..."
                              className="w-full rounded-xl border border-warm-border bg-white px-3 py-2 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-navy-primary"
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      )}

      {/* TAB ARSIP KELAS (LAZY LOADED) */}
      {activeTab === 'archive' && (
        <section className="bg-white border border-warm-border rounded-2xl p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4 pb-3 border-b border-warm-border">
            <div>
              <h2 className="font-display font-bold text-navy-primary text-lg">
                Arsip Kelas Selesai
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Dimuat secara lazy hanya saat tab Arsip dibuka (maks. 20 baris per halaman).
              </p>
            </div>
            {archiveReads !== null && (
              <span className="px-2.5 py-1 rounded-full bg-navy-soft text-navy-primary text-xs font-semibold">
                {archiveReads} Read D1
              </span>
            )}
          </div>

          {archiveError && (
            <div
              role="alert"
              className="mb-4 rounded-xl bg-cta-terracottaSoft border border-cta-terracotta/30 px-4 py-3 text-sm text-cta-terracottaDark"
            >
              {archiveError}
            </div>
          )}

          {archiveLoading && archiveClasses.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-600">
              Memuat arsip kelas...
            </div>
          ) : archiveClasses.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-600">
              Belum ada kelas berstatus selesai atau arsip.
            </div>
          ) : (
            <div className="space-y-3">
              {archiveClasses.map((cls) => (
                <div
                  key={cls.id}
                  className="rounded-xl border border-warm-border bg-warm-canvas p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-white border border-warm-border text-navy-primary">
                        {cls.batch_code}
                      </span>
                      <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-warm-alt text-slate-600 capitalize">
                        {cls.status}
                      </span>
                    </div>
                    <div className="font-display font-bold text-navy-primary text-sm sm:text-base">
                      {cls.program_name || 'Program LPK Libra'}
                    </div>
                    <div className="text-xs text-slate-600 mt-0.5">
                      {cls.schedule_text || '-'}
                    </div>
                  </div>
                </div>
              ))}

              {archiveHasMore && (
                <div className="pt-2 text-center">
                  <button
                    type="button"
                    onClick={() => loadArchiveClasses(archiveOffset, true)}
                    disabled={archiveLoading}
                    className="px-4 py-2 rounded-xl border border-warm-border bg-warm-canvas hover:bg-warm-alt text-navy-primary text-sm font-semibold transition disabled:opacity-60"
                  >
                    {archiveLoading ? 'Memuat...' : 'Muat Lebih Banyak'}
                  </button>
                </div>
              )}
            </div>
          )}
        </section>
      )}
      {progressStudent && (
        <InstructorProgressDrawer
          student={progressStudent}
          onClose={() => setProgressStudent(null)}
        />
      )}
    </PortalLayout>
  );
}
