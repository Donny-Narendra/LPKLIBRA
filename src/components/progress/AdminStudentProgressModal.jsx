import { useEffect, useMemo, useState } from 'react';
import { portalGet, portalPost, portalPut } from '../../lib/portalApi';
import {
  ALUMNI_TASK_META,
  ALUMNI_TASK_STATUSES,
  PEMBAYARAN_JENIS,
  PEMBAYARAN_JENIS_META,
  PEMBAYARAN_METODE,
  PEMBAYARAN_METODE_META,
  PEMBAYARAN_STATUS_META,
  computePembayaranSummary,
  createEmptyPembayaran,
  formatRupiah,
  formatStudentCode,
} from '../../lib/progressSchema';
import ProgressViewer from './ProgressViewer';

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function canonicalAdminSnapshot(pembayaran, alumniTasks) {
  return JSON.stringify({
    pembayaran: {
      total_biaya: Number(pembayaran?.total_biaya || 0),
      jatuh_tempo: pembayaran?.jatuh_tempo || null,
      riwayat: Array.isArray(pembayaran?.riwayat) ? pembayaran.riwayat : [],
    },
    alumni_tasks: Array.isArray(alumniTasks) ? alumniTasks : [],
  });
}

/**
 * Panel Admin: Progres 5 Pilar, Pembayaran, Tugas Alumni & Akses PIN Orang Tua.
 * - Column-scoped update: Admin hanya mengubah `pembayaran` & `alumni_tasks`,
 *   tidak pernah menimpa kolom akademik milik Instruktur.
 * - Draf lokal + client-side diff -> 0 Write jika tidak ada perubahan, 1 Write jika berubah.
 * - Generator / Reset PIN 4-6 digit + tombol 1-klik "Salin Pesan WA Akses Orang Tua".
 */
export default function AdminStudentProgressModal({ student, onClose }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState(null);
  const [saving, setSaving] = useState(false);

  const [activeTab, setActiveTab] = useState('pembayaran'); // pembayaran | alumni | pin | preview
  const [fullProgress, setFullProgress] = useState(null);
  const [pembayaranDraft, setPembayaranDraft] = useState(createEmptyPembayaran());
  const [alumniDraft, setAlumniDraft] = useState([]);
  const [originalSnapshot, setOriginalSnapshot] = useState('');

  // Form transaksi pembayaran baru
  const [txForm, setTxForm] = useState({
    tanggal: todayIso(),
    nominal: '',
    metode: 'transfer',
    jenis: 'cicilan',
    catatan: '',
  });

  // Form tugas alumni baru
  const [almForm, setAlmForm] = useState({
    tanggal: todayIso(),
    judul: '',
    status: 'berjalan',
    nilai: '',
    tautan: '',
    catatan: '',
  });

  // PIN Orang Tua state
  const [hasParentPin, setHasParentPin] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [savingPin, setSavingPin] = useState(false);
  const [issuedPinInfo, setIssuedPinInfo] = useState(null);
  const [copiedWa, setCopiedWa] = useState(false);

  async function loadProgress() {
    if (!student?.id) return;
    setLoading(true);
    setError('');
    const res = await portalGet(`/api/admin/students/${encodeURIComponent(student.id)}/progress`);
    setLoading(false);

    if (!res.ok || !res.data?.progress) {
      setError(res.error || 'Gagal memuat progres & pembayaran siswa.');
      return;
    }

    const p = res.data.progress;
    const pay = p.pembayaran || createEmptyPembayaran();
    const alm = Array.isArray(p.alumni_tasks) ? p.alumni_tasks : [];
    setFullProgress(p);
    setPembayaranDraft(pay);
    setAlumniDraft(alm);
    setHasParentPin(Boolean(p.has_parent_pin));
    setOriginalSnapshot(canonicalAdminSnapshot(pay, alm));
  }

  useEffect(() => {
    loadProgress();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [student?.id]);

  const isDirty = useMemo(() => {
    if (!originalSnapshot) return false;
    return canonicalAdminSnapshot(pembayaranDraft, alumniDraft) !== originalSnapshot;
  }, [pembayaranDraft, alumniDraft, originalSnapshot]);

  const paySummary = useMemo(() => computePembayaranSummary(pembayaranDraft), [pembayaranDraft]);

  function handleAddTx(e) {
    e.preventDefault();
    const nom = Number(txForm.nominal);
    if (!Number.isFinite(nom) || nom < 0) return;
    setPembayaranDraft((prev) => ({
      ...prev,
      riwayat: [
        {
          id: `pay_${Date.now()}`,
          tanggal: txForm.tanggal || todayIso(),
          nominal: Math.round(nom),
          metode: txForm.metode,
          jenis: txForm.jenis,
          catatan: txForm.catatan.trim(),
        },
        ...(prev.riwayat || []),
      ],
    }));
    setTxForm({ tanggal: todayIso(), nominal: '', metode: 'transfer', jenis: 'cicilan', catatan: '' });
  }

  function handleAddAlumni(e) {
    e.preventDefault();
    if (!almForm.judul.trim()) return;
    const nilaiVal = almForm.nilai === '' ? null : Number(almForm.nilai);
    setAlumniDraft((prev) => [
      {
        id: `alm_${Date.now()}`,
        tanggal: almForm.tanggal || todayIso(),
        judul: almForm.judul.trim(),
        status: almForm.status,
        nilai: Number.isFinite(nilaiVal) ? nilaiVal : null,
        tautan: almForm.tautan.trim() || null,
        catatan: almForm.catatan.trim(),
      },
      ...prev,
    ]);
    setAlmForm({ tanggal: todayIso(), judul: '', status: 'berjalan', nilai: '', tautan: '', catatan: '' });
  }

  async function handleSaveAdminProgress() {
    if (saving) return;
    if (!isDirty) {
      setNotice({ type: 'info', text: 'Tidak ada perubahan pembayaran/alumni — 0 Write D1.' });
      return;
    }

    setSaving(true);
    setError('');
    setNotice(null);

    const res = await portalPut(`/api/admin/students/${encodeURIComponent(student.id)}/progress`, {
      pembayaran: pembayaranDraft,
      alumni_tasks: alumniDraft,
    });
    setSaving(false);

    if (!res.ok) {
      setError(res.error || 'Gagal menyimpan pembayaran/tugas alumni.');
      return;
    }

    const p = res.data?.progress;
    if (p) {
      const pay = p.pembayaran || createEmptyPembayaran();
      const alm = Array.isArray(p.alumni_tasks) ? p.alumni_tasks : [];
      setFullProgress(p);
      setPembayaranDraft(pay);
      setAlumniDraft(alm);
      setOriginalSnapshot(canonicalAdminSnapshot(pay, alm));
    }

    setNotice({
      type: 'success',
      text: `Data pembayaran & tugas alumni tersimpan (${res.d1Writes} Write D1, kolom akademik Instruktur tetap aman).`,
    });
  }

  async function handleSavePin(autoGenerate = false) {
    if (savingPin) return;
    if (!autoGenerate && !/^\d{4,6}$/.test(pinInput.trim())) {
      setError('PIN Orang Tua harus berupa 4 hingga 6 digit angka.');
      return;
    }

    setSavingPin(true);
    setError('');
    setCopiedWa(false);

    const res = await portalPost(
      `/api/admin/students/${encodeURIComponent(student.id)}/parent-pin`,
      autoGenerate ? { generate: true } : { pin: pinInput.trim() }
    );
    setSavingPin(false);

    if (!res.ok || !res.data?.pin) {
      setError(res.error || 'Gagal menyimpan PIN Orang Tua.');
      return;
    }

    setHasParentPin(true);
    setPinInput('');
    setIssuedPinInfo({
      student_code: res.data.student_code,
      display_name: res.data.display_name,
      pin: res.data.pin,
    });
  }

  function buildWaMessage() {
    if (!issuedPinInfo) return '';
    return [
      `Halo Bapak/Ibu Orang Tua dari *${issuedPinInfo.display_name}*,`,
      '',
      'Berikut akses khusus untuk memantau kehadiran, penguasaan materi, nilai tugas, dan status pembayaran putra/putri Anda di *LPK Libra*:',
      '',
      '🔗 Tautan Pantau: https://lpklibra.com/pantau-progres',
      `🆔 Kode Siswa: *${issuedPinInfo.student_code}*`,
      `🔑 PIN Akses: *${issuedPinInfo.pin}*`,
      '',
      'Mohon simpan PIN ini dengan aman. Jika ada kendala, silakan balas pesan ini. Terima kasih 🙏',
    ].join('\n');
  }

  async function handleCopyWaMessage() {
    const text = buildWaMessage();
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedWa(true);
    } catch {
      setCopiedWa(false);
    }
  }

  return (
    <div className="fixed inset-0 z-40 bg-navy-dark/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5">
      <div className="bg-white border border-warm-border rounded-2xl shadow-xl max-w-4xl w-full max-h-[92vh] flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-warm-border bg-warm-alt/70 flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-xs font-semibold text-slate-500">
              Panel Admin • Progres, Pembayaran &amp; Akses Orang Tua
            </div>
            <h2 className="font-display font-extrabold text-navy-primary text-lg">
              {student.display_name}{' '}
              <span className="text-xs font-mono font-normal text-slate-500">
                ({formatStudentCode(student.id)})
              </span>
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-xl border border-warm-border text-xs font-semibold text-slate-600 hover:bg-warm-canvas"
          >
            Tutup ✕
          </button>
        </div>

        <div className="p-5 overflow-y-auto flex-1 space-y-4">
          {error && (
            <div className="bg-cta-terracottaSoft border border-cta-terracotta/30 rounded-xl p-3.5 text-xs sm:text-sm text-cta-terracottaDark">
              {error}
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
              Memuat data progres &amp; pembayaran...
            </div>
          ) : (
            <>
              <div className="flex overflow-x-auto gap-1.5 border-b border-warm-border pb-2">
                {[
                  { id: 'pembayaran', label: 'Pembayaran' },
                  { id: 'alumni', label: `Tugas Alumni (${alumniDraft.length})` },
                  { id: 'pin', label: `Akses Orang Tua (PIN) ${hasParentPin ? '✓' : ''}` },
                  { id: 'preview', label: 'Lihat 5 Pilar Lengkap' },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setActiveTab(t.id)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition ${
                      activeTab === t.id
                        ? 'bg-navy-primary text-white'
                        : 'bg-warm-canvas text-slate-700 hover:bg-navy-soft'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {activeTab === 'pembayaran' && (
                <div className="space-y-4">
                  <div className="grid sm:grid-cols-3 gap-3 bg-navy-soft/30 border border-warm-border rounded-xl p-4">
                    <div>
                      <label className="block text-xs font-semibold text-navy-primary mb-1">
                        Total Biaya Paket (Rp)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={pembayaranDraft.total_biaya}
                        onChange={(e) =>
                          setPembayaranDraft((p) => ({
                            ...p,
                            total_biaya: Math.max(0, Number(e.target.value || 0)),
                          }))
                        }
                        className="w-full rounded-lg border border-warm-border bg-white px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-navy-primary mb-1">
                        Tanggal Jatuh Tempo (opsional)
                      </label>
                      <input
                        type="date"
                        value={pembayaranDraft.jatuh_tempo || ''}
                        onChange={(e) =>
                          setPembayaranDraft((p) => ({
                            ...p,
                            jatuh_tempo: e.target.value || null,
                          }))
                        }
                        className="w-full rounded-lg border border-warm-border bg-white px-3 py-2 text-sm"
                      />
                    </div>
                    <div className="flex flex-col justify-center">
                      <span className="text-xs text-slate-500">Status Otomatis</span>
                      <div className="font-bold text-navy-primary text-sm mt-0.5">
                        {PEMBAYARAN_STATUS_META[paySummary.status]?.label || paySummary.status} — Sisa{' '}
                        {formatRupiah(paySummary.sisa_tagihan)}
                      </div>
                    </div>
                  </div>

                  <form
                    onSubmit={handleAddTx}
                    className="grid sm:grid-cols-6 gap-2 bg-warm-canvas p-3.5 rounded-xl border border-warm-border"
                  >
                    <input
                      type="date"
                      value={txForm.tanggal}
                      onChange={(e) => setTxForm((p) => ({ ...p, tanggal: e.target.value }))}
                      className="rounded-lg border border-warm-border bg-white px-2.5 py-2 text-xs"
                      required
                    />
                    <input
                      type="number"
                      min={0}
                      placeholder="Nominal (Rp)"
                      value={txForm.nominal}
                      onChange={(e) => setTxForm((p) => ({ ...p, nominal: e.target.value }))}
                      className="rounded-lg border border-warm-border bg-white px-2.5 py-2 text-xs"
                      required
                    />
                    <select
                      value={txForm.jenis}
                      onChange={(e) => setTxForm((p) => ({ ...p, jenis: e.target.value }))}
                      className="rounded-lg border border-warm-border bg-white px-2.5 py-2 text-xs"
                    >
                      {PEMBAYARAN_JENIS.map((j) => (
                        <option key={j} value={j}>
                          {PEMBAYARAN_JENIS_META[j].label}
                        </option>
                      ))}
                    </select>
                    <select
                      value={txForm.metode}
                      onChange={(e) => setTxForm((p) => ({ ...p, metode: e.target.value }))}
                      className="rounded-lg border border-warm-border bg-white px-2.5 py-2 text-xs"
                    >
                      {PEMBAYARAN_METODE.map((m) => (
                        <option key={m} value={m}>
                          {PEMBAYARAN_METODE_META[m].label}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      placeholder="Catatan"
                      value={txForm.catatan}
                      onChange={(e) => setTxForm((p) => ({ ...p, catatan: e.target.value }))}
                      className="rounded-lg border border-warm-border bg-white px-2.5 py-2 text-xs"
                    />
                    <button
                      type="submit"
                      className="rounded-lg bg-navy-primary text-white text-xs font-semibold px-3 py-2 hover:bg-navy-dark"
                    >
                      + Tambah
                    </button>
                  </form>

                  <div className="space-y-2">
                    {(pembayaranDraft.riwayat || []).map((tx, idx) => (
                      <div
                        key={tx.id || idx}
                        className="flex items-center justify-between gap-2 p-3 rounded-xl border border-warm-border text-xs"
                      >
                        <div>
                          <span className="font-semibold text-navy-primary">
                            {PEMBAYARAN_JENIS_META[tx.jenis]?.label || tx.jenis} — {formatRupiah(tx.nominal)}
                          </span>{' '}
                          <span className="text-slate-500">
                            ({tx.tanggal} • {PEMBAYARAN_METODE_META[tx.metode]?.label || tx.metode})
                            {tx.catatan ? ` • ${tx.catatan}` : ''}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setPembayaranDraft((p) => ({
                              ...p,
                              riwayat: (p.riwayat || []).filter((_, i) => i !== idx),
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

              {activeTab === 'alumni' && (
                <div className="space-y-4">
                  <form
                    onSubmit={handleAddAlumni}
                    className="grid sm:grid-cols-6 gap-2 bg-warm-canvas p-3.5 rounded-xl border border-warm-border"
                  >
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
                      type="url"
                      placeholder="https://... (opsional)"
                      value={almForm.tautan}
                      onChange={(e) => setAlmForm((p) => ({ ...p, tautan: e.target.value }))}
                      className="rounded-lg border border-warm-border bg-white px-2.5 py-2 text-xs"
                    />
                    <button
                      type="submit"
                      className="rounded-lg bg-navy-primary text-white text-xs font-semibold px-3 py-2 hover:bg-navy-dark"
                    >
                      + Tambah
                    </button>
                  </form>

                  <div className="space-y-2">
                    {alumniDraft.map((row, idx) => (
                      <div
                        key={row.id || idx}
                        className="flex items-center justify-between gap-2 p-3 rounded-xl border border-warm-border text-xs"
                      >
                        <div>
                          <span className="font-semibold text-navy-primary">{row.judul}</span>{' '}
                          <span className="text-slate-500">({row.tanggal})</span> —{' '}
                          <span>{ALUMNI_TASK_META[row.status]?.label || row.status}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setAlumniDraft((p) => p.filter((_, i) => i !== idx))}
                          className="text-rose-600 hover:underline font-semibold"
                        >
                          Hapus
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {activeTab === 'pin' && (
                <div className="space-y-4">
                  <div className="bg-warm-canvas border border-warm-border rounded-xl p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-sm font-bold text-navy-primary">
                          Akses Orang Tua (PIN 4–6 Digit)
                        </div>
                        <p className="text-xs text-slate-600 mt-0.5">
                          Kode Siswa: <strong>{formatStudentCode(student.id)}</strong> • Status PIN:{' '}
                          <strong className={hasParentPin ? 'text-emerald-700' : 'text-amber-700'}>
                            {hasParentPin ? 'Sudah Aktif' : 'Belum Diatur'}
                          </strong>
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        value={pinInput}
                        onChange={(e) => setPinInput(e.target.value.replace(/\D/g, ''))}
                        placeholder="PIN manual (4-6 digit)"
                        className="rounded-xl border border-warm-border bg-white px-3.5 py-2 text-sm w-48"
                      />
                      <button
                        type="button"
                        disabled={savingPin}
                        onClick={() => handleSavePin(false)}
                        className="px-4 py-2 rounded-xl bg-navy-primary hover:bg-navy-dark text-white text-xs sm:text-sm font-semibold disabled:opacity-60"
                      >
                        Simpan PIN Manual
                      </button>
                      <button
                        type="button"
                        disabled={savingPin}
                        onClick={() => handleSavePin(true)}
                        className="px-4 py-2 rounded-xl bg-cta-terracotta hover:bg-cta-terracottaDark text-white text-xs sm:text-sm font-semibold disabled:opacity-60"
                      >
                        Generate PIN Otomatis (6 Digit)
                      </button>
                    </div>
                  </div>

                  {issuedPinInfo && (
                    <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 space-y-3">
                      <div className="text-sm font-bold text-emerald-900">
                        PIN Baru Berhasil Disimpan! (Ditampilkan 1x — segera kirim ke Orang Tua)
                      </div>
                      <pre className="text-xs bg-white border border-emerald-200 rounded-lg p-3 whitespace-pre-wrap text-slate-800 font-sans">
                        {buildWaMessage()}
                      </pre>
                      <button
                        type="button"
                        onClick={handleCopyWaMessage}
                        className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-semibold"
                      >
                        {copiedWa ? '✓ Pesan WA Tersalin!' : '📋 Salin Pesan WA Akses Orang Tua'}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'preview' && fullProgress && (
                <ProgressViewer
                  progress={{
                    ...fullProgress,
                    pembayaran: pembayaranDraft,
                    alumni_tasks: alumniDraft,
                  }}
                  showPayment={true}
                />
              )}
            </>
          )}
        </div>

        {(activeTab === 'pembayaran' || activeTab === 'alumni') && (
          <div className="px-5 py-3.5 border-t border-warm-border bg-warm-alt/60 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-slate-500">
              {isDirty ? 'Ada perubahan belum disimpan.' : 'Belum ada perubahan.'}
            </span>
            <button
              type="button"
              disabled={loading || saving}
              onClick={handleSaveAdminProgress}
              className="px-5 py-2 rounded-xl bg-cta-terracotta hover:bg-cta-terracottaDark disabled:opacity-60 text-white text-xs sm:text-sm font-semibold transition"
            >
              {saving ? 'Menyimpan...' : 'Simpan Pembayaran & Alumni'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
