import { useMemo, useState } from 'react';
import {
  ALUMNI_TASK_META,
  TUGAS_STATUS_META,
  parseGoogleSheetsPaste,
} from '../../lib/progressSchema';

/**
 * Modal 100% Client-Side "Tempel dari Google Sheets".
 * Mengurai format clipboard TSV (4 kolom atau 2 kolom cepat), melewati baris header otomatis,
 * mendeteksi duplikat judul dengan opsi per baris (Perbarui data lama / Lewati),
 * lalu memasukkan hasilnya ke draf lokal tanpa menyentuh D1.
 */
export default function SmartPasteModal({
  open,
  target = 'tugas_tes',
  existingItems = [],
  onClose,
  onApply,
}) {
  const [rawText, setRawText] = useState('');
  const [duplicateOverrides, setDuplicateOverrides] = useState({});

  const parsed = useMemo(
    () =>
      parseGoogleSheetsPaste(rawText, {
        target,
        existingItems,
      }),
    [rawText, target, existingItems]
  );

  const previewRows = useMemo(
    () =>
      parsed.rows.map((row) => ({
        ...row,
        duplicateAction: row.isDuplicate
          ? duplicateOverrides[row.rowIndex] || row.duplicateAction
          : 'insert',
      })),
    [parsed.rows, duplicateOverrides]
  );

  if (!open) return null;

  const isAlumni = target === 'alumni_tasks';
  const statusMetaMap = isAlumni ? ALUMNI_TASK_META : TUGAS_STATUS_META;

  function handleApply() {
    if (previewRows.length === 0) return;
    onApply(previewRows);
    setRawText('');
    setDuplicateOverrides({});
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 bg-navy-dark/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white border border-warm-border rounded-2xl shadow-xl max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-warm-border flex items-center justify-between bg-warm-alt/70">
          <div>
            <h3 className="font-display font-bold text-navy-primary text-base sm:text-lg">
              Tempel Ringkas dari Google Sheets ({isAlumni ? 'Tugas Alumni' : 'Tugas & Tes'})
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              100% diproses di browser Anda (0 Write D1 sampai Anda menekan Simpan Progres).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-500 hover:text-navy-primary text-sm font-semibold px-2 py-1"
          >
            Tutup ✕
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          <div className="bg-navy-soft/40 border border-warm-border rounded-xl p-3 text-xs text-slate-700 leading-relaxed">
            <strong>Format yang didukung (salin langsung sel dari Google Sheets):</strong>
            <ul className="list-disc pl-4 mt-1 space-y-0.5">
              <li>
                <strong>4 kolom:</strong> <code>Tanggal [Tab] Judul Tugas/Tes [Tab] Status [Tab] Nilai</code>
              </li>
              <li>
                <strong>2 kolom cepat:</strong> <code>Judul Tugas/Tes [Tab] Nilai</code> (tanggal otomatis hari ini, status otomatis Selesai jika nilai 0–100)
              </li>
              <li>Baris header (seperti Tanggal / Judul / Status / Nilai) dilewati otomatis.</li>
            </ul>
          </div>

          <div>
            <label className="block text-xs font-semibold text-navy-primary mb-1.5">
              Tempel (Ctrl+V) baris dari Google Sheets di sini:
            </label>
            <textarea
              rows={5}
              value={rawText}
              onChange={(e) => {
                setRawText(e.target.value);
                setDuplicateOverrides({});
              }}
              placeholder={`Contoh:\nTanggal\tJudul Tugas\tStatus\tNilai\n2026-12-20\tLatihan VLOOKUP Excel\tSelesai\t92\n2026-12-22\tKuis Google Forms\tRemedial\t68`}
              className="w-full rounded-xl border border-warm-border bg-warm-canvas px-3.5 py-2.5 text-xs sm:text-sm font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-navy-primary"
            />
          </div>

          {parsed.warnings.length > 0 && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-900 space-y-1">
              {parsed.warnings.map((w, idx) => (
                <div key={idx}>• {w}</div>
              ))}
            </div>
          )}

          {previewRows.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-navy-primary">
                  Pratinjau Hasil Urai ({previewRows.length} baris
                  {parsed.skippedHeader ? ', baris header dilewati' : ''})
                </span>
              </div>
              <div className="overflow-x-auto border border-warm-border rounded-xl">
                <table className="w-full text-left text-xs">
                  <thead className="bg-warm-alt text-slate-600 border-b border-warm-border">
                    <tr>
                      <th className="px-3 py-2 font-semibold">Tanggal</th>
                      <th className="px-3 py-2 font-semibold">Judul</th>
                      <th className="px-3 py-2 font-semibold">Status</th>
                      <th className="px-3 py-2 font-semibold">Nilai</th>
                      <th className="px-3 py-2 font-semibold">Duplikat</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-warm-border">
                    {previewRows.map((row) => (
                      <tr key={row.rowIndex} className={row.isDuplicate ? 'bg-amber-50/40' : ''}>
                        <td className="px-3 py-2 whitespace-nowrap">{row.tanggal}</td>
                        <td className="px-3 py-2 font-medium text-navy-primary">{row.judul}</td>
                        <td className="px-3 py-2 whitespace-nowrap">
                          {statusMetaMap[row.status]?.label || row.status}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap">
                          {row.nilai !== null && row.nilai !== undefined ? row.nilai : '-'}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap">
                          {row.isDuplicate ? (
                            <select
                              value={row.duplicateAction}
                              onChange={(e) =>
                                setDuplicateOverrides((prev) => ({
                                  ...prev,
                                  [row.rowIndex]: e.target.value,
                                }))
                              }
                              className="rounded-lg border border-amber-300 bg-white px-2 py-1 text-xs text-amber-900"
                            >
                              <option value="update">Perbarui data lama</option>
                              <option value="skip">Lewati</option>
                            </select>
                          ) : (
                            <span className="text-emerald-700 font-medium">Baru</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-warm-border bg-warm-alt/50 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-warm-border text-xs sm:text-sm font-semibold text-slate-700 hover:bg-warm-canvas"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={previewRows.length === 0}
            onClick={handleApply}
            className="px-4 py-2 rounded-xl bg-navy-primary hover:bg-navy-dark disabled:opacity-50 text-white text-xs sm:text-sm font-semibold transition"
          >
            Masukkan {previewRows.length} Baris ke Draf
          </button>
        </div>
      </div>
    </div>
  );
}
