import { useCallback, useEffect, useRef, useState } from 'react';
import { portalGet, portalPost } from '../../lib/portalApi';

const MAX_BATCH_STUDENTS = 8;

function getTodayDateInput() {
  return new Date().toISOString().slice(0, 10);
}

function getExistingCertNumber(row) {
  if (!row || typeof row !== 'object') return null;
  if (typeof row.cert_number === 'string' && row.cert_number.trim()) {
    return row.cert_number.trim();
  }
  if (typeof row.existing_cert_number === 'string' && row.existing_cert_number.trim()) {
    return row.existing_cert_number.trim();
  }
  if (
    row.certificate &&
    typeof row.certificate.cert_number === 'string' &&
    row.certificate.cert_number.trim()
  ) {
    return row.certificate.cert_number.trim();
  }
  return null;
}

function isStudentEligible(row) {
  return row?.completion_status === 'lulus' && !getExistingCertNumber(row);
}

function getCompletionBadge(status) {
  if (status === 'lulus') {
    return {
      label: 'Lulus',
      className: 'bg-status-greenSoft text-status-green',
    };
  }
  if (status === 'berjalan') {
    return {
      label: 'Berjalan',
      className: 'bg-cta-honeySoft text-cta-terracottaDark border border-cta-honey/40',
    };
  }
  return {
    label: status === 'belum_lulus' ? 'Belum Lulus' : String(status || 'Belum Lulus'),
    className: 'bg-cta-terracottaSoft text-cta-terracottaDark',
  };
}

export default function AdminCertIssuePanel({
  onIssuedSuccess,
  onUnauthorized,
  onMetricBadge,
}) {
  const mountedRef = useRef(true);
  const onUnauthorizedRef = useRef(onUnauthorized);
  const onMetricBadgeRef = useRef(onMetricBadge);
  onUnauthorizedRef.current = onUnauthorized;
  onMetricBadgeRef.current = onMetricBadge;

  const [classesLoading, setClassesLoading] = useState(false);
  const [classesError, setClassesError] = useState('');
  const [classesList, setClassesList] = useState([]);
  const [programsCatalog, setProgramsCatalog] = useState([]);
  const [selectedClassId, setSelectedClassId] = useState('');

  const [enrollmentsLoading, setEnrollmentsLoading] = useState(false);
  const [enrollmentsError, setEnrollmentsError] = useState('');
  const [enrollmentsLoadedClassId, setEnrollmentsLoadedClassId] = useState('');
  const [enrollments, setEnrollments] = useState([]);

  const [selectedStudentIds, setSelectedStudentIds] = useState([]);
  const [issuedDate, setIssuedDate] = useState(getTodayDateInput);
  const [issuing, setIssuing] = useState(false);
  const [issueNotice, setIssueNotice] = useState(null);

  const loadClasses = useCallback(async () => {
    setClassesLoading(true);
    setClassesError('');

    const res = await portalGet('/api/admin/classes?limit=20&include_programs=1');
    if (!mountedRef.current) return;

    if (res.status === 401) {
      if (typeof onUnauthorizedRef.current === 'function') onUnauthorizedRef.current();
      return;
    }
    if (!res.ok) {
      setClassesError(res.error || 'Gagal memuat daftar kelas.');
      setClassesLoading(false);
      return;
    }

    const fetchedClasses = Array.isArray(res.data?.classes) ? res.data.classes : [];
    setClassesList(fetchedClasses);
    if (Array.isArray(res.data?.programs)) {
      setProgramsCatalog(res.data.programs);
    }
    if (typeof onMetricBadgeRef.current === 'function') {
      onMetricBadgeRef.current(`Daftar kelas (${res.d1Reads} Read D1)`);
    }
    setClassesLoading(false);
  }, []);

  const loadEnrollments = useCallback(
    async (classId) => {
      const targetId = typeof classId === 'string' ? classId.trim() : '';
      if (!targetId) {
        setEnrollments([]);
        setEnrollmentsLoadedClassId('');
        setSelectedStudentIds([]);
        setEnrollmentsError('');
        return;
      }

      setEnrollmentsLoading(true);
      setEnrollmentsError('');
      setIssueNotice(null);
      setSelectedStudentIds([]);

      const res = await portalGet(
        `/api/admin/classes/${encodeURIComponent(targetId)}/enrollments`
      );
      if (!mountedRef.current) return;

      if (res.status === 401) {
        if (typeof onUnauthorizedRef.current === 'function') onUnauthorizedRef.current();
        return;
      }
      if (!res.ok) {
        setEnrollments([]);
        setEnrollmentsLoadedClassId('');
        setEnrollmentsError(res.error || 'Gagal memuat daftar siswa kelas.');
        setEnrollmentsLoading(false);
        return;
      }

      const rows = Array.isArray(res.data?.enrollments) ? res.data.enrollments : [];
      setEnrollments(rows);
      setEnrollmentsLoadedClassId(targetId);
      if (typeof onMetricBadgeRef.current === 'function') {
        onMetricBadgeRef.current(`Siswa kelas (${res.d1Reads} Read D1)`);
      }
      setEnrollmentsLoading(false);
    },
    []
  );

  useEffect(() => {
    mountedRef.current = true;
    loadClasses();
    return () => {
      mountedRef.current = false;
    };
  }, [loadClasses]);

  function handleClassChange(e) {
    const nextClassId = e.target.value;
    setSelectedClassId(nextClassId);
    loadEnrollments(nextClassId);
  }

  function toggleStudent(studentId) {
    setIssueNotice(null);
    setSelectedStudentIds((prev) => {
      if (prev.includes(studentId)) {
        return prev.filter((id) => id !== studentId);
      }
      if (prev.length >= MAX_BATCH_STUDENTS) {
        return prev;
      }
      return [...prev, studentId];
    });
  }

  function handleSelectAllEligible() {
    const eligibleIds = enrollments
      .filter((row) => isStudentEligible(row))
      .slice(0, MAX_BATCH_STUDENTS)
      .map((row) => row.student_id);
    setSelectedStudentIds(eligibleIds);
    setIssueNotice(null);
  }

  async function handleIssueBatch(e) {
    e.preventDefault();
    if (issuing) return;
    if (!selectedClassId) {
      setIssueNotice({ type: 'error', text: 'Pilih kelas/angkatan terlebih dahulu.' });
      return;
    }
    if (selectedStudentIds.length === 0) {
      setIssueNotice({
        type: 'error',
        text: 'Centang minimal 1 siswa berstatus lulus yang belum bersertifikat.',
      });
      return;
    }

    setIssuing(true);
    setIssueNotice(null);

    const payload = {
      class_id: selectedClassId,
      student_ids: selectedStudentIds,
    };
    if (issuedDate && issuedDate.trim()) {
      payload.issued_at = issuedDate.trim();
    }

    const res = await portalPost('/api/admin/certificates', payload);
    if (!mountedRef.current) return;

    if (res.status === 401) {
      if (typeof onUnauthorized === 'function') onUnauthorized();
      return;
    }

    if (!res.ok) {
      setIssueNotice({
        type: 'error',
        text: res.error || 'Gagal menerbitkan sertifikat massal.',
      });
      setIssuing(false);
      return;
    }

    const issuedRows = Array.isArray(res.data?.issued) ? res.data.issued : [];
    const issuedCount = Number(res.data?.count ?? issuedRows.length);
    const skippedCount = Array.isArray(res.data?.skipped) ? res.data.skipped.length : 0;

    // Tandai langsung di state lokal (0 Read pasca-simpan!).
    const issuedMap = new Map(issuedRows.map((row) => [row.student_id, row]));
    setEnrollments((prev) =>
      prev.map((stu) => {
        const cert = issuedMap.get(stu.student_id);
        if (!cert) return stu;
        return {
          ...stu,
          has_certificate: true,
          cert_number: cert.cert_number,
          existing_cert_number: cert.cert_number,
          certificate: {
            id: cert.id,
            cert_number: cert.cert_number,
            status: cert.status || 'valid',
          },
        };
      })
    );

    setSelectedStudentIds([]);
    if (typeof onMetricBadge === 'function') {
      onMetricBadge(`Terbit sertifikat (${res.d1Writes} Write D1)`);
    }
    if (typeof onIssuedSuccess === 'function' && issuedCount > 0) {
      onIssuedSuccess(issuedRows, issuedCount);
    }

    setIssueNotice({
      type: 'success',
      text: `${issuedCount} sertifikat berhasil diterbitkan${
        skippedCount > 0 ? `, ${skippedCount} dilewati (sudah memiliki sertifikat)` : ''
      }. Metrik: ${res.d1Writes} Write D1 (tanpa refetch).`,
    });
    setIssuing(false);
  }

  const programNameMap = new Map(programsCatalog.map((p) => [p.id, p.name]));
  const eligibleRows = enrollments.filter((row) => isStudentEligible(row));
  const showLoadedHint = enrollmentsLoadedClassId && enrollmentsLoadedClassId === selectedClassId;

  return (
    <section className="bg-white border border-warm-border rounded-2xl p-5 sm:p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
        <div>
          <h2 className="font-display font-bold text-navy-primary text-lg">
            Penerbitan Sertifikat Massal per Angkatan
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Pilih kelas, muat maksimal <strong>8 siswa</strong>, centang siswa berstatus{' '}
            <strong>Lulus</strong> yang belum bersertifikat, lalu terbitkan dalam 1 transaksi batch.
          </p>
        </div>

        <button
          type="button"
          onClick={loadClasses}
          disabled={classesLoading}
          className="shrink-0 px-3.5 py-1.5 rounded-xl border border-warm-border bg-warm-canvas hover:bg-warm-alt text-navy-primary text-xs font-semibold transition disabled:opacity-60"
        >
          {classesLoading ? 'Memuat...' : 'Segarkan Kelas'}
        </button>
      </div>

      {classesError && (
        <div
          role="alert"
          className="rounded-xl bg-cta-terracottaSoft border border-cta-terracotta/30 px-4 py-2.5 text-sm text-cta-terracottaDark"
        >
          {classesError}
        </div>
      )}

      {/* Pilih Kelas & Tanggal Terbit */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
        <div className="md:col-span-2">
          <label
            htmlFor="cert-issue-class"
            className="block text-xs font-semibold text-navy-primary mb-1"
          >
            Pilih Kelas / Angkatan
          </label>
          <div className="flex flex-col sm:flex-row gap-2">
            <select
              id="cert-issue-class"
              value={selectedClassId}
              onChange={handleClassChange}
              disabled={classesLoading}
              className="flex-1 rounded-xl border border-warm-border bg-warm-canvas px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-navy-primary"
            >
              <option value="">
                {classesLoading ? '-- Memuat daftar kelas... --' : '-- Pilih Kelas / Angkatan --'}
              </option>
              {classesList.map((cls) => {
                const programName = programNameMap.get(cls.program_id) || cls.program_id;
                return (
                  <option key={cls.id} value={cls.id}>
                    {cls.batch_code} — {programName}
                    {cls.status && cls.status !== 'aktif' ? ` (${cls.status})` : ''}
                  </option>
                );
              })}
            </select>
            <button
              type="button"
              onClick={() => loadEnrollments(selectedClassId)}
              disabled={!selectedClassId || enrollmentsLoading}
              className="shrink-0 px-4 py-2.5 rounded-xl bg-navy-primary hover:bg-navy-dark disabled:opacity-50 text-white text-sm font-semibold transition"
            >
              {enrollmentsLoading ? 'Memuat...' : 'Muat Siswa Kelas'}
            </button>
          </div>
        </div>

        <div>
          <label
            htmlFor="cert-issue-date"
            className="block text-xs font-semibold text-navy-primary mb-1"
          >
            Tanggal Terbit (Opsional)
          </label>
          <input
            id="cert-issue-date"
            type="date"
            value={issuedDate}
            onChange={(e) => setIssuedDate(e.target.value)}
            className="w-full rounded-xl border border-warm-border bg-warm-canvas px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-navy-primary"
          />
        </div>
      </div>

      {enrollmentsError && (
        <div
          role="alert"
          className="rounded-xl bg-cta-terracottaSoft border border-cta-terracotta/30 px-4 py-2.5 text-sm text-cta-terracottaDark"
        >
          {enrollmentsError}
        </div>
      )}

      {/* Daftar Siswa (maks. 8) */}
      {showLoadedHint && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-3 py-1 rounded-full bg-navy-soft text-navy-primary text-xs font-semibold">
                {enrollments.length} / {MAX_BATCH_STUDENTS} siswa terdaftar
              </span>
              <span className="px-3 py-1 rounded-full bg-status-greenSoft text-status-green text-xs font-semibold">
                {eligibleRows.length} siap diterbitkan
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleSelectAllEligible}
                disabled={eligibleRows.length === 0 || issuing}
                className="px-3 py-1.5 rounded-xl border border-warm-border bg-warm-canvas hover:bg-warm-alt disabled:opacity-50 text-navy-primary text-xs font-semibold transition"
              >
                Pilih Semua Lulus Belum Bersertifikat
              </button>
              {selectedStudentIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedStudentIds([])}
                  disabled={issuing}
                  className="px-3 py-1.5 rounded-xl border border-warm-border bg-warm-canvas hover:bg-warm-alt text-slate-600 text-xs font-semibold transition"
                >
                  Kosongkan
                </button>
              )}
            </div>
          </div>

          <div className="overflow-x-auto border border-warm-border rounded-xl">
            <table className="min-w-full divide-y divide-warm-border text-sm">
              <thead className="bg-warm-alt text-navy-primary">
                <tr>
                  <th className="px-4 py-3 text-left font-semibold w-12">Pilih</th>
                  <th className="px-4 py-3 text-left font-semibold">Nama Siswa</th>
                  <th className="px-4 py-3 text-left font-semibold">ID Login</th>
                  <th className="px-4 py-3 text-left font-semibold">Status Kelulusan</th>
                  <th className="px-4 py-3 text-left font-semibold">Sertifikat</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-warm-border bg-white">
                {enrollments.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                      Belum ada siswa terdaftar di kelas ini.
                    </td>
                  </tr>
                ) : (
                  enrollments.slice(0, MAX_BATCH_STUDENTS).map((stu) => {
                    const certNumber = getExistingCertNumber(stu);
                    const eligible = isStudentEligible(stu);
                    const checked = selectedStudentIds.includes(stu.student_id);
                    const statusBadge = getCompletionBadge(stu.completion_status);

                    return (
                      <tr
                        key={stu.id || stu.student_id}
                        className={checked ? 'bg-cta-terracottaSoft/40' : 'hover:bg-warm-canvas/70'}
                      >
                        <td className="px-4 py-3">
                          <input
                            type="checkbox"
                            aria-label={`Pilih ${stu.display_name}`}
                            checked={checked}
                            disabled={!eligible || issuing}
                            onChange={() => toggleStudent(stu.student_id)}
                            className="rounded border-warm-border text-cta-terracotta focus:ring-cta-terracotta disabled:opacity-40 disabled:cursor-not-allowed"
                          />
                        </td>
                        <td className="px-4 py-3 font-medium text-navy-primary">
                          {stu.display_name}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-slate-600">
                          {stu.login_id}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${statusBadge.className}`}
                          >
                            {statusBadge.label}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          {certNumber ? (
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-status-greenSoft text-status-green font-mono text-[11px] font-semibold">
                              {certNumber}
                            </span>
                          ) : (
                            <span className="text-xs text-slate-400">Belum terbit</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <form onSubmit={handleIssueBatch} className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={issuing || selectedStudentIds.length === 0 || !selectedClassId}
              className="bg-cta-terracotta hover:bg-cta-terracottaDark disabled:opacity-50 text-white text-sm font-semibold px-5 py-2.5 rounded-xl transition"
            >
              {issuing
                ? 'Menerbitkan...'
                : `Terbitkan Sertifikat Massal (${selectedStudentIds.length} Siswa)`}
            </button>
            <span className="text-xs text-slate-500">
              Siswa yang belum lulus atau sudah bersertifikat otomatis dikunci.
            </span>
          </form>
        </div>
      )}

      {issueNotice && (
        <div
          role="status"
          className={`rounded-xl px-4 py-2.5 text-xs sm:text-sm border ${
            issueNotice.type === 'success'
              ? 'bg-status-greenSoft text-status-green border-status-green/30'
              : 'bg-cta-terracottaSoft text-cta-terracottaDark border-cta-terracotta/30'
          }`}
        >
          {issueNotice.text}
        </div>
      )}
    </section>
  );
}
