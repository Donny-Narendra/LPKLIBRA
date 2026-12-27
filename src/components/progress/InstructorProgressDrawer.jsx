import { useEffect, useMemo, useState } from 'react';
import { portalGet, portalPut } from '../../lib/portalApi';
import {
  ABSENSI_META,
  ABSENSI_STATUSES,
  ALUMNI_TASK_META,
  ALUMNI_TASK_STATUSES,
  MATERI_META,
  MATERI_STATUSES,
  TUGAS_STATUSES,
  TUGAS_STATUS_META,
  TUGAS_SUMBER,
  TUGAS_SUMBER_META,
  applyParsedSheetRows,
} from '../../lib/progressSchema';
import SmartPasteModal from './SmartPasteModal';

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function canonicalAcademicSnapshot(draft) {
  return JSON.stringify({
    absensi: draft.absensi || [],
    materi: draft.materi || [],
    tugas_tes: draft.tugas_tes || [],
    alumni_tasks: draft.alumni_tasks || [],
    mentor_note: String(draft.mentor_note || '').trim(),
  });
}

/**
 * Panel Draf Lokal Progres Akademik Siswa untuk Instruktur.
 * - Isolasi ketat: TIDAK memiliki akses maupun tab Pembayaran.
 * - 0 Write saat mengetik / menambah / mengedit draf lokal.
 * - Mendukung fitur wajib "Tempel dari Google Sheets" (100% client-side) pada Tugas & Tes dan Tugas Alumni.
 * - Tombol tunggal "Simpan Progres": client-side diff -> 0 Write jika tidak berubah, 1 Write PUT jika berubah.
 */
export default function InstructorProgressDrawer({ student, onClose }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState(null);
  const [saving, setSaving] = useState(false);

  const [activeTab, setActiveTab] = useState('absensi');
  const [rowVersion, setRowVersion] = useState(0);
  const [originalSnapshot, setOriginalSnapshot] = useState('');

  const [draft, setDraft] = useState({
    absensi: [],
    materi: [],
    tugas_tes: [],
    alumni_tasks: [],
    mentor_note: '',
  });

  // Form tambah cepat per tab
  const [absForm, setAbsForm] = useState({ tanggal: todayIso(), status: 'hadir', catatan: '' });
  const [matForm, setMatForm] = useState({ tanggal: todayIso(), judul: '', status: 'cukup_paham', catatan: '' });
  const [tgsForm, setTgsForm] = useState({
    tanggal: todayIso(),
    judul: '',
    status: 'selesai',
    sumber: 'google_classroom',
    nilai: '',
    catatan: '',
  });
  const [almForm, setAlmForm] = useState({
    tanggal: todayIso(),
    judul: '',
    status: 'berjalan',
    nilai: '',
    tautan: '',
    catatan: '',
  });

  const [pasteModalTarget, setPasteModalTarget] = useState(null); // 'tugas_tes' | 'alumni_tasks' | null

  async function loadProgress() {
    if (!student?.student_id) return;
    setLoading(true);
    setError('');
    setNotice(null);

    const res = await portalGet(`/api/instructor/students/${encodeURIComponent(student.student_id)}/progress`);
    setLoading(false);

    if (!res.ok || !res.data?.progress) {
      setError(res.error || 'Gagal memuat progres akademik siswa.');
      return;
    }

    const p = res.data.progress;
    const loaded = {
      absensi: Array.isArray(p.absensi) ? p.absensi : [],
      materi: Array.isArray(p.materi) ? p.materi : [],
      tugas_tes: Array.isArray(p.tugas_tes) ? p.tugas_tes : [],
      alumni_tasks: Array.isArray(p.alumni_tasks) ? p.alumni_tasks : [],
      mentor_note: typeof p.mentor_note === 'string' ? p.mentor_note : '',
    };
    setDraft(loaded);
    setRowVersion(Number(p.row_version || 0));
    setOriginalSnapshot(canonicalAcademicSnapshot(loaded));
  }

  useEffect(() => {
    loadProgress();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [student?.student_id]);

  const isDirty = useMemo(() => {
    if (!originalSnapshot) return false;
    return canonicalAcademicSnapshot(draft) !== originalSnapshot;
  }, [draft, originalSnapshot]);

  function addAbsensi(e) {
    e.preventDefault();
    if (!absForm.tanggal) return;
    setDraft((prev) => ({
      ...prev,
      absensi: [
        {
          id: `abs_${Date.now()}`,
          tanggal: absForm.tanggal,
          status: absForm.status,
          catatan: absForm.catatan.trim(),
        },
        ...prev.absensi,
      ],
    }));
    setAbsForm({ tanggal: todayIso(), status: 'hadir', catatan: '' });
  }

  function addMateri(e) {
    e.preventDefault();
    if (!matForm.judul.trim()) return;
    setDraft((prev) => ({
      ...prev,
      materi: [
        {
          id: `mat_${Date.now()}`,
          tanggal: matForm.tanggal || todayIso(),
          judul: matForm.judul.trim(),
          status: matForm.status,
          catatan: matForm.catatan.trim(),
        },
        ...prev.materi,
      ],
    }));
    setMatForm({ tanggal: todayIso(), judul: '', status: 'cukup_paham', catatan: '' });
  }

  function addTugas(e) {
    e.preventDefault();
    if (!tgsForm.judul.trim()) return;
    const nilaiVal = tgsForm.nilai === '' ? null : Number(tgsForm.nilai);
    setDraft((prev) => ({
      ...prev,
      tugas_tes: [
        {
          id: `tgs_${Date.now()}`,
          tanggal: tgsForm.tanggal || todayIso(),
          judul: tgsForm.judul.trim(),
          status: tgsForm.status,
          sumber: tgsForm.sumber,
          nilai: Number.isFinite(nilaiVal) ? nilaiVal : null,
          catatan: tgsForm.catatan.trim(),
        },
        ...prev.tugas_tes,
      ],
    }));
    setTgsForm({
      tanggal: todayIso(),
      judul: '',
      status: 'selesai',
      sumber: 'google_classroom',
      nilai: '',
      catatan: '',
    });
  }

  function addAlumniTask(e) {
    e.preventDefault();
    if (!almForm.judul.trim()) return;
    const nilaiVal = almForm.nilai === '' ? null : Number(almForm.nilai);
    setDraft((prev) => ({
      ...prev,
      alumni_tasks: [
        {
          id: `alm_${Date.now()}`,
          tanggal: almForm.tanggal || todayIso(),
          judul: almForm.judul.trim(),
          status: almForm.status,
          nilai: Number.isFinite(nilaiVal) ? nilaiVal : null,
          tautan: almForm.tautan.trim() || null,
          catatan: almForm.catatan.trim(),
        },
        ...prev.alumni_tasks,
      ],
    }));
    setAlmForm({
      tanggal: todayIso(),
      judul: '',
      status: 'berjalan',
      nilai: '',
      tautan: '',
      catatan: '',
    });
  }

  function handleSmartPasteApply(parsedRows) {
    if (!pasteModalTarget) return;
    const currentList = draft[pasteModalTarget] || [];
    const result = applyParsedSheetRows(currentList, parsedRows, { target: pasteModalTarget });
    setDraft((prev) => ({
      ...prev,
      [pasteModalTarget]: result.items,
    }));
    setNotice({
      type: 'info',
      text: `Smart Paste masuk ke draf: ${result.added} baru, ${result.updated} diperbarui, ${result.skipped} dilewati. Klik "Simpan Progres" untuk menyimpan ke D1.`,
    });
  }

  async function handleSaveProgress() {
    if (saving) return;

    // Client-side diff: 0 Write D1 jika tidak ada perubahan.
    if (!isDirty) {
      setNotice({
        type: 'info',
        text: 'Tidak ada perubahan pada draf progres — 0 Write D1.',
      });
      return;
    }

    setSaving(true);
    setNotice(null);
    setError('');

    const payload = {
      absensi: draft.absensi,
      materi: draft.materi,
      tugas_tes: draft.tugas_tes,
      alumni_tasks: draft.alumni_tasks,
      mentor_note: draft.mentor_note,
      expected_row_version: rowVersion > 0 ? rowVersion : undefined,
    };

    const res = await portalPut(
      `/api/instructor/students/${encodeURIComponent(student.student_id)}/progress`,
      payload
    );
    setSaving(false);

    if (!res.ok) {
      setError(res.error || 'Gagal menyimpan progres siswa.');
      return;
    }

    const p = res.data?.progress;
    if (p) {
      const saved = {
        absensi: Array.isArray(p.absensi) ? p.absensi : [],
        materi: Array.isArray(p.materi) ? p.materi : [],
        tugas_tes: Array.isArray(p.tugas_tes) ? p.tugas_tes : [],
        alumni_tasks: Array.isArray(p.alumni_tasks) ? p.alumni_tasks : [],
        mentor_note: typeof p.mentor_note === 'string' ? p.mentor_note : '',
      };
      setDraft(saved);
      setRowVersion(Number(p.row_version || rowVersion + 1));
      setOriginalSnapshot(canonicalAcademicSnapshot(saved));
    }

    setNotice({
      type: 'success',
      text: `Progres akademik berhasil disimpan (${res.d1Writes} Write D1, 0 Read pasca-simpan).`,
    });
  }

  const tabs = [
    { id: 'absensi', label: `Absensi (${draft.absensi.length})` },
    { id: 'materi', label: `Materi (${draft.materi.length})` },
    { id: 'tugas_tes', label: `Tugas & Tes (${draft.tugas_tes.length})` },
    { id: 'alumni_tasks', label: `Tugas Alumni (${draft.alumni_tasks.length})` },
    { id: 'mentor_note', label: 'Catatan Mentor' },
  ];

  return (
    <div className="fixed inset-0 z-40 bg-navy-dark/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5">
      <div className="bg-white border border-warm-border rounded-2xl shadow-xl max-w-4xl w-full max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-warm-border bg-warm-alt/70 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-xs font-semibold text-slate-500">
              Kelola Progres Akademik Siswa (Draf Lokal • Tanpa Tab Pembayaran)
            </div>
            <h2 className="font-display font-extrabold text-navy-primary text-lg">
              {student.student_name || student.display_name || student.student_id}
            </h2>
          </div>
          <div className="flex items-center gap-2">
            {isDirty && (
              <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-100 text-amber-900">
                Ada perubahan belum disimpan
              </span>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-xl border border-warm-border text-xs font-semibold text-slate-600 hover:bg-warm-canvas"
            >
              Tutup ✕
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto flex-1 space-y-4">
          {error && (
            <div className="bg-cta-terracottaSoft border border-cta-terracotta/30 rounded-xl p-3.5 text-xs sm:text-sm text-cta-terracottaDark flex items-center justify-between gap-2">
              <span>{error}</span>
              <button
                type="button"
                onClick={loadProgress}
                className="underline font-semibold whitespace-nowrap"
              >
                Muat Ulang
              </button>
            </div>
          )}

          {notice && (
            <div
              className={`rounded-xl p-3.5 text-xs sm:text-sm border ${
                notice.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-sky-50 border-sky-200 text-sky-900'
              }`}
            >
              {notice.text}
            </div>
          )}

          {loading ? (
            <div className="py-10 text-center text-sm text-slate-500">
              Memuat progres akademik siswa...
            </div>
          ) : (
            <>
              {/* Tabs */}
              <div className="flex overflow-x-auto gap-1.5 border-b border-warm-border pb-2">
                {tabs.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition ${
                      activeTab === tab.id
                        ? 'bg-navy-primary text-white'
                        : 'bg-warm-canvas text-slate-700 hover:bg-navy-soft'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* Tab Absensi */}
              {activeTab === 'absensi' && (
                <div className="space-y-4">
                  <form onSubmit={addAbsensi} className="grid sm:grid-cols-4 gap-2.5 bg-warm-canvas p-3.5 rounded-xl border border-warm-border">
                    <input
                      type="date"
                      value={absForm.tanggal}
                      onChange={(e) => setAbsForm((p) => ({ ...p, tanggal: e.target.value }))}
                      className="rounded-lg border border-warm-border bg-white px-3 py-2 text-xs"
                      required
                    />
                    <select
                      value={absForm.status}
                      onChange={(e) => setAbsForm((p) => ({ ...p, status: e.target.value }))}
                      className="rounded-lg border border-warm-border bg-white px-3 py-2 text-xs"
                    >
                      {ABSENSI_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {ABSENSI_META[st].label}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      placeholder="Catatan singkat (opsional)"
                      value={absForm.catatan}
                      onChange={(e) => setAbsForm((p) => ({ ...p, catatan: e.target.value }))}
                      className="rounded-lg border border-warm-border bg-white px-3 py-2 text-xs"
                    />
                    <button
                      type="submit"
                      className="rounded-lg bg-navy-primary text-white text-xs font-semibold px-3 py-2 hover:bg-navy-dark"
                    >
                      + Tambah ke Draf
                    </button>
                  </form>

                  <div className="space-y-2">
                    {draft.absensi.map((row, idx) => (
                      <div
                        key={row.id || idx}
                        className="flex items-center justify-between gap-2 p-3 rounded-xl border border-warm-border text-xs"
                      >
                        <div>
                          <span className="font-semibold text-navy-primary">{row.tanggal}</span>{' '}
                          — <span className="font-medium">{ABSENSI_META[row.status]?.label || row.status}</span>
                          {row.catatan ? <span className="text-slate-500"> • {row.catatan}</span> : null}
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setDraft((p) => ({
                              ...p,
                              absensi: p.absensi.filter((_, i) => i !== idx),
                            }))
                          }
                          className="text-rose-600 hover:underline font-semibold"
                        >
                          Hapus
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Tab Materi */}
              {activeTab === 'materi' && (
                <div className="space-y-4">
                  <form onSubmit={addMateri} className="grid sm:grid-cols-5 gap-2.5 bg-warm-canvas p-3.5 rounded-xl border border-warm-border">
                    <input
                      type="date"
                      value={matForm.tanggal}
                      onChange={(e) => setMatForm((p) => ({ ...p, tanggal: e.target.value }))}
                      className="rounded-lg border border-warm-border bg-white px-3 py-2 text-xs"
                      required
                    />
                    <input
                      type="text"
                      placeholder="Judul materi / modul"
                      value={matForm.judul}
                      onChange={(e) => setMatForm((p) => ({ ...p, judul: e.target.value }))}
                      className="rounded-lg border border-warm-border bg-white px-3 py-2 text-xs sm:col-span-2"
                      required
                    />
                    <select
                      value={matForm.status}
                      onChange={(e) => setMatForm((p) => ({ ...p, status: e.target.value }))}
                      className="rounded-lg border border-warm-border bg-white px-3 py-2 text-xs"
                    >
                      {MATERI_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {MATERI_META[st].label}
                        </option>
                      ))}
                    </select>
                    <button
                      type="submit"
                      className="rounded-lg bg-navy-primary text-white text-xs font-semibold px-3 py-2 hover:bg-navy-dark"
                    >
                      + Tambah
                    </button>
                  </form>

                  <div className="space-y-2">
                    {draft.materi.map((row, idx) => (
                      <div
                        key={row.id || idx}
                        className="flex items-center justify-between gap-2 p-3 rounded-xl border border-warm-border text-xs"
                      >
                        <div>
                          <span className="font-semibold text-navy-primary">{row.judul}</span>{' '}
                          <span className="text-slate-500">({row.tanggal})</span> —{' '}
                          <span className="font-medium">{MATERI_META[row.status]?.label || row.status}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setDraft((p) => ({
                              ...p,
                              materi: p.materi.filter((_, i) => i !== idx),
                            }))
                          }
                          className="text-rose-600 hover:underline font-semibold"
                        >
                          Hapus
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Tab Tugas & Tes */}
              {activeTab === 'tugas_tes' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs text-slate-600">
                      Tambah manual atau tempel cepat dari Google Sheets / Classroom.
                    </span>
                    <button
                      type="button"
                      onClick={() => setPasteModalTarget('tugas_tes')}
                      className="px-3.5 py-2 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-950 text-xs font-bold transition"
                    >
                      📋 Tempel dari Google Sheets
                    </button>
                  </div>

                  <form onSubmit={addTugas} className="grid sm:grid-cols-6 gap-2 bg-warm-canvas p-3.5 rounded-xl border border-warm-border">
                    <input
                      type="date"
                      value={tgsForm.tanggal}
                      onChange={(e) => setTgsForm((p) => ({ ...p, tanggal: e.target.value }))}
                      className="rounded-lg border border-warm-border bg-white px-2.5 py-2 text-xs"
                      required
                    />
                    <input
                      type="text"
                      placeholder="Judul tugas / tes"
                      value={tgsForm.judul}
                      onChange={(e) => setTgsForm((p) => ({ ...p, judul: e.target.value }))}
                      className="rounded-lg border border-warm-border bg-white px-2.5 py-2 text-xs sm:col-span-2"
                      required
                    />
                    <select
                      value={tgsForm.status}
                      onChange={(e) => setTgsForm((p) => ({ ...p, status: e.target.value }))}
                      className="rounded-lg border border-warm-border bg-white px-2.5 py-2 text-xs"
                    >
                      {TUGAS_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {TUGAS_STATUS_META[st].label}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      placeholder="Nilai (0-100)"
                      value={tgsForm.nilai}
                      onChange={(e) => setTgsForm((p) => ({ ...p, nilai: e.target.value }))}
                      className="rounded-lg border border-warm-border bg-white px-2.5 py-2 text-xs"
                    />
                    <select
                      value={tgsForm.sumber}
                      onChange={(e) => setTgsForm((p) => ({ ...p, sumber: e.target.value }))}
                      className="rounded-lg border border-warm-border bg-white px-2.5 py-2 text-xs"
                    >
                      {TUGAS_SUMBER.map((src) => (
                        <option key={src} value={src}>
                          {TUGAS_SUMBER_META[src].label}
                        </option>
                      ))}
                    </select>
                    <button
                      type="submit"
                      className="sm:col-span-6 rounded-lg bg-navy-primary text-white text-xs font-semibold px-3 py-2 hover:bg-navy-dark"
                    >
                      + Tambah Tugas/Tes ke Draf
                    </button>
                  </form>

                  <div className="space-y-2">
                    {draft.tugas_tes.map((row, idx) => (
                      <div
                        key={row.id || idx}
                        className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl border border-warm-border text-xs"
                      >
                        <div>
                          <span className="font-semibold text-navy-primary">{row.judul}</span>{' '}
                          <span className="text-slate-500">
                            ({row.tanggal} • {TUGAS_SUMBER_META[row.sumber]?.label || row.sumber})
                          </span>{' '}
                          — <span className="font-medium">{TUGAS_STATUS_META[row.status]?.label || row.status}</span>
                          {row.nilai !== null && row.nilai !== undefined ? (
                            <span className="ml-2 font-bold text-navy-primary">Nilai: {row.nilai}</span>
                          ) : null}
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setDraft((p) => ({
                              ...p,
                              tugas_tes: p.tugas_tes.filter((_, i) => i !== idx),
                            }))
                          }
                          className="text-rose-600 hover:underline font-semibold"
                        >
                          Hapus
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Tab Tugas Alumni */}
              {activeTab === 'alumni_tasks' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs text-slate-600">
                      Proyek lanjutan / pendampingan alumni.
                    </span>
                    <button
                      type="button"
                      onClick={() => setPasteModalTarget('alumni_tasks')}
                      className="px-3.5 py-2 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-950 text-xs font-bold transition"
                    >
                      📋 Tempel dari Google Sheets
                    </button>
                  </div>

                  <form onSubmit={addAlumniTask} className="grid sm:grid-cols-6 gap-2 bg-warm-canvas p-3.5 rounded-xl border border-warm-border">
                    <input
                      type="date"
                      value={almForm.tanggal}
                      onChange={(e) => setAlmForm((p) => ({ ...p, tanggal: e.target.value }))}
                      className="rounded-lg border border-warm-border bg-white px-2.5 py-2 text-xs"
                      required
                    />
                    <input
                      type="text"
                      placeholder="Judul tugas alumni"
                      value={almForm.judul}
                      onChange={(e) => setAlmForm((p) => ({ ...p, judul: e.target.value }))}
                      className="rounded-lg border border-warm-border bg-white px-2.5 py-2 text-xs sm:col-span-2"
                      required
                    />
                    <select
                      value={almForm.status}
                      onChange={(e) => setAlmForm((p) => ({ ...p, status: e.target.value }))}
                      className="rounded-lg border border-warm-border bg-white px-2.5 py-2 text-xs"
                    >
                      {ALUMNI_TASK_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {ALUMNI_TASK_META[st].label}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      placeholder="Nilai"
                      value={almForm.nilai}
                      onChange={(e) => setAlmForm((p) => ({ ...p, nilai: e.target.value }))}
                      className="rounded-lg border border-warm-border bg-white px-2.5 py-2 text-xs"
                    />
                    <input
                      type="url"
                      placeholder="https://... (opsional)"
                      value={almForm.tautan}
                      onChange={(e) => setAlmForm((p) => ({ ...p, tautan: e.target.value }))}
                      className="rounded-lg border border-warm-border bg-white px-2.5 py-2 text-xs"
                    />
                    <button
                      type="submit"
                      className="sm:col-span-6 rounded-lg bg-navy-primary text-white text-xs font-semibold px-3 py-2 hover:bg-navy-dark"
                    >
                      + Tambah Tugas Alumni ke Draf
                    </button>
                  </form>

                  <div className="space-y-2">
                    {draft.alumni_tasks.map((row, idx) => (
                      <div
                        key={row.id || idx}
                        className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl border border-warm-border text-xs"
                      >
                        <div>
                          <span className="font-semibold text-navy-primary">{row.judul}</span>{' '}
                          <span className="text-slate-500">({row.tanggal})</span> —{' '}
                          <span className="font-medium">{ALUMNI_TASK_META[row.status]?.label || row.status}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setDraft((p) => ({
                              ...p,
                              alumni_tasks: p.alumni_tasks.filter((_, i) => i !== idx),
                            }))
                          }
                          className="text-rose-600 hover:underline font-semibold"
                        >
                          Hapus
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Tab Catatan Mentor */}
              {activeTab === 'mentor_note' && (
                <div>
                  <label className="block text-xs font-semibold text-navy-primary mb-1.5">
                    Catatan Mentor Terbaru (tampil di dasbor Siswa &amp; Orang Tua)
                  </label>
                  <textarea
                    rows={5}
                    maxLength={1000}
                    value={draft.mentor_note}
                    onChange={(e) => setDraft((p) => ({ ...p, mentor_note: e.target.value }))}
                    placeholder="Tulis apresiasi perkembangan belajar atau saran latihan untuk siswa..."
                    className="w-full rounded-xl border border-warm-border bg-warm-canvas px-3.5 py-3 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-navy-primary"
                  />
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer Action */}
        <div className="px-5 py-3.5 border-t border-warm-border bg-warm-alt/60 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs text-slate-500">
            Versi baris: v{rowVersion} • Simpan tunggal (1 Write D1, 0 Write jika tanpa perubahan)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-warm-border text-xs sm:text-sm font-semibold text-slate-700 hover:bg-warm-canvas"
            >
              Tutup
            </button>
            <button
              type="button"
              disabled={loading || saving}
              onClick={handleSaveProgress}
              className="px-5 py-2 rounded-xl bg-cta-terracotta hover:bg-cta-terracottaDark disabled:opacity-60 text-white text-xs sm:text-sm font-semibold transition"
            >
              {saving ? 'Menyimpan...' : 'Simpan Progres'}
            </button>
          </div>
        </div>
      </div>

      <SmartPasteModal
        open={Boolean(pasteModalTarget)}
        target={pasteModalTarget || 'tugas_tes'}
        existingItems={pasteModalTarget ? draft[pasteModalTarget] : []}
        onClose={() => setPasteModalTarget(null)}
        onApply={handleSmartPasteApply}
      />
    </div>
  );
}
