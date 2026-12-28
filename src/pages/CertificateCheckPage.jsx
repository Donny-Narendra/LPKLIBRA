import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { waUrl } from '../data/siteContent';
import { portalGet } from '../lib/portalApi';
import { useSeoHead } from '../lib/seoHead';

const MAX_CERT_NUMBER_LENGTH = 64;

const TRACK_LABELS = {
  perkantoran: 'Perkantoran Modern',
  bisnis_erp: 'Aplikasi Bisnis & ERP',
  robotika: 'Robotika & Otomasi',
};

function formatDateId(iso) {
  if (!iso) return '-';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return String(iso);
  return date.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function normalizeModules(rawModules) {
  if (!Array.isArray(rawModules)) return [];
  return rawModules
    .filter((item) => item && typeof item === 'object')
    .map((item, idx) => {
      const title = String(item.title || item.name || item.code || `Modul ${idx + 1}`).trim();
      const hasScore =
        item.score !== null && item.score !== undefined && String(item.score).trim() !== '';
      return {
        key: item.code || `${title}-${idx}`,
        title: title || `Modul ${idx + 1}`,
        score: hasScore ? String(item.score).trim() : null,
      };
    });
}

export default function CertificateCheckPage() {
  useSeoHead({
    title: 'Cek Keaslian Sertifikat Online — LPK Libra Ngawi',
    description:
      'Verifikasi keaslian sertifikat pelatihan komputer, aplikasi bisnis, dan robotika LPK Libra Computer Ngawi secara online untuk HRD perusahaan dan instansi.',
    path: '/cek-sertifikat',
  });
  const [searchParams, setSearchParams] = useSearchParams();
  const initialQueryNomor = (searchParams.get('nomor') || '').trim().toUpperCase();

  const [certNumber, setCertNumber] = useState(initialQueryNomor);
  const [loading, setLoading] = useState(false);
  const [validationError, setValidationError] = useState('');
  const [result, setResult] = useState(null);
  const autoCheckedNomorRef = useRef('');
  const requestIdRef = useRef(0);

  const verifyCertificate = useCallback(
    async (rawNumber, { syncUrl = false } = {}) => {
      const cleaned = String(rawNumber || '').trim().toUpperCase();
      if (!cleaned) {
        setValidationError('Masukkan nomor sertifikat terlebih dahulu.');
        setResult(null);
        return;
      }
      if (cleaned.length > MAX_CERT_NUMBER_LENGTH) {
        setValidationError(`Nomor sertifikat maksimal ${MAX_CERT_NUMBER_LENGTH} karakter.`);
        setResult(null);
        return;
      }

      setValidationError('');
      setCertNumber(cleaned);
      setLoading(true);
      const currentReqId = ++requestIdRef.current;

      const res = await portalGet(
        `/api/certificates/verify?cert_number=${encodeURIComponent(cleaned)}`
      );

      if (currentReqId !== requestIdRef.current) {
        return;
      }

      setLoading(false);

      if (res.ok && res.data && res.data.found) {
        const isFromEdgeCache = res.edgeCache === 'HIT' || res.d1Reads === 0;
        setResult({
          kind: res.data.valid ? 'valid' : 'revoked',
          queriedNumber: cleaned,
          certificate: res.data.certificate || {},
          d1Reads: res.d1Reads ?? 0,
          edgeCache: res.edgeCache || (isFromEdgeCache ? 'HIT' : 'MISS'),
        });
        if (syncUrl) {
          autoCheckedNomorRef.current = cleaned;
          setSearchParams({ nomor: cleaned }, { replace: true });
        }
        return;
      }

      if (res.status === 404) {
        setResult({
          kind: 'not_found',
          queriedNumber: cleaned,
          message:
            (res.data && typeof res.data.error === 'string' && res.data.error) ||
            'Nomor sertifikat tidak ditemukan dalam arsip resmi LPK Libra.',
          d1Reads: res.d1Reads ?? 0,
        });
        return;
      }

      setResult({
        kind: 'error',
        queriedNumber: cleaned,
        message:
          res.error || 'Gagal memeriksa keaslian sertifikat. Silakan coba beberapa saat lagi.',
        d1Reads: res.d1Reads ?? 0,
      });
    },
    [setSearchParams]
  );

  // Jalankan verifikasi otomatis HANYA sekali jika halaman dibuka dengan query ?nomor=... (hasil scan QR).
  // Jika dibuka tanpa ?nomor=, lakukan 0 fetch ke server.
  useEffect(() => {
    if (!initialQueryNomor) return;
    if (autoCheckedNomorRef.current === initialQueryNomor) return;
    autoCheckedNomorRef.current = initialQueryNomor;
    verifyCertificate(initialQueryNomor, { syncUrl: false });
  }, [initialQueryNomor, verifyCertificate]);

  function handleSubmit(e) {
    e.preventDefault();
    verifyCertificate(certNumber, { syncUrl: true });
  }

  const program =
    result?.certificate?.program && typeof result.certificate.program === 'object'
      ? result.certificate.program
      : {};
  const programName =
    program.program_name || program.name || 'Program Sertifikasi LPK Libra';
  const batchCode = program.batch_code || '';
  const trackLabel = TRACK_LABELS[program.track_code] || '';
  const attendancePct =
    program.attendance_pct !== null &&
    program.attendance_pct !== undefined &&
    Number.isFinite(Number(program.attendance_pct))
      ? Number(program.attendance_pct)
      : null;
  const modules = normalizeModules(program.modules);

  const isEdgeHit = result?.edgeCache === 'HIT' || result?.d1Reads === 0;
  const sourceBadgeLabel = isEdgeHit
    ? 'Sumber: Edge Cache (0 Read D1)'
    : `Terverifikasi langsung (${result?.d1Reads || 1} Read D1)`;

  return (
    <div className="py-12 sm:py-20">
      <div className="max-w-[740px] mx-auto px-4 sm:px-6">
        <div className="bg-white border border-warm-border rounded-2xl p-6 sm:p-10 shadow-sm">
          <div className="inline-flex items-center gap-2 bg-status-greenSoft text-status-green text-xs font-semibold px-3 py-1 rounded-full mb-4">
            Validasi Resmi LPK Libra Ngawi
          </div>
          <h1 className="font-display font-extrabold text-navy-primary text-2xl sm:text-3xl mb-3">
            Cek Keaslian Sertifikat Online
          </h1>
          <p className="text-sm sm:text-base text-slate-600 leading-relaxed mb-6">
            Masukkan nomor sertifikat resmi LPK Libra atau pindai QR code pada PDF
            sertifikat untuk memeriksa nama lulusan, program pelatihan, dan rincian
            modul kompetensi.
          </p>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="cert-number"
                className="block text-sm font-semibold text-navy-primary mb-1.5"
              >
                Nomor Sertifikat
              </label>
              <input
                id="cert-number"
                type="text"
                autoComplete="off"
                spellCheck="false"
                maxLength={MAX_CERT_NUMBER_LENGTH}
                value={certNumber}
                onChange={(e) => {
                  setCertNumber(e.target.value);
                  if (validationError) setValidationError('');
                }}
                placeholder="Contoh: LBR-2026-0001"
                className="w-full rounded-xl border border-warm-border bg-warm-canvas px-4 py-3 text-sm font-mono text-slate-800 uppercase placeholder:font-sans placeholder:normal-case focus:outline-none focus:ring-2 focus:ring-navy-primary"
              />
              {validationError && (
                <p role="alert" className="text-xs font-medium text-cta-terracottaDark mt-1.5">
                  {validationError}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-cta-terracotta hover:bg-cta-terracottaDark disabled:opacity-60 disabled:cursor-not-allowed text-white font-semibold py-3.5 rounded-xl transition"
            >
              {loading ? 'Memeriksa Keaslian...' : 'Cek Keaslian Sertifikat'}
            </button>
          </form>

          {/* Hasil: Valid */}
          {result?.kind === 'valid' && (
            <div className="mt-6 bg-status-greenSoft border border-status-green/30 rounded-2xl p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-status-green/20">
                <span className="inline-flex items-center gap-1.5 bg-status-green text-white text-xs font-semibold px-3 py-1 rounded-full">
                  Sertifikat Asli &amp; Valid
                </span>
                <span className="inline-flex items-center bg-white/90 border border-status-green/25 text-status-green text-xs font-medium px-2.5 py-1 rounded-full">
                  {sourceBadgeLabel}
                </span>
              </div>

              <div className="mt-4 space-y-4">
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wide text-status-green">
                    Nama Lulusan
                  </div>
                  <div className="font-display font-extrabold text-navy-primary text-xl sm:text-2xl mt-0.5">
                    {result.certificate.graduate_name || '-'}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                  <div className="bg-white/80 border border-status-green/20 rounded-xl px-4 py-3">
                    <div className="text-xs text-slate-500">Nomor Sertifikat</div>
                    <div className="font-mono font-bold text-navy-primary mt-0.5 break-all">
                      {result.certificate.cert_number || result.queriedNumber}
                    </div>
                  </div>
                  <div className="bg-white/80 border border-status-green/20 rounded-xl px-4 py-3">
                    <div className="text-xs text-slate-500">Tanggal Terbit</div>
                    <div className="font-semibold text-navy-primary mt-0.5">
                      {formatDateId(result.certificate.issued_at)}
                    </div>
                  </div>
                </div>

                <div className="bg-white/85 border border-status-green/20 rounded-xl px-4 py-3.5">
                  <div className="text-xs text-slate-500">Program Pelatihan</div>
                  <div className="font-display font-bold text-navy-primary text-base mt-0.5">
                    {programName}
                  </div>
                  <div className="flex flex-wrap gap-2 mt-2 text-xs">
                    {trackLabel && (
                      <span className="px-2.5 py-0.5 rounded-full bg-navy-soft text-navy-primary font-semibold">
                        {trackLabel}
                      </span>
                    )}
                    {batchCode && (
                      <span className="px-2.5 py-0.5 rounded-full bg-warm-alt text-slate-700 font-medium">
                        Angkatan: {batchCode}
                      </span>
                    )}
                    {attendancePct !== null && (
                      <span className="px-2.5 py-0.5 rounded-full bg-status-greenSoft text-status-green border border-status-green/20 font-semibold">
                        Kehadiran: {attendancePct}%
                      </span>
                    )}
                  </div>
                </div>

                <div className="bg-white border border-warm-border rounded-xl overflow-hidden">
                  <div className="bg-navy-soft px-4 py-2.5 text-xs font-bold text-navy-primary uppercase tracking-wide">
                    Rincian Modul Kompetensi &amp; Nilai
                  </div>
                  {modules.length > 0 ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 divide-warm-border">
                      {modules.map((mod) => (
                        <div
                          key={mod.key}
                          className="flex items-center justify-between gap-3 px-4 py-3 border-b border-warm-border last:border-b-0 sm:odd:border-r"
                        >
                          <span className="text-sm text-slate-800">{mod.title}</span>
                          <span className="font-display font-bold text-sm text-status-green shrink-0">
                            {mod.score !== null ? mod.score : 'Tuntas'}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="px-4 py-3 text-sm text-slate-600 italic">
                      Standar kompetensi resmi program telah dipenuhi.
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Hasil: Dicabut */}
          {result?.kind === 'revoked' && (
            <div
              role="alert"
              className="mt-6 bg-cta-terracottaSoft border border-cta-terracotta/40 rounded-2xl p-5 sm:p-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <span className="inline-flex items-center bg-cta-terracottaDark text-white text-xs font-semibold px-3 py-1 rounded-full">
                  Sertifikat Dicabut
                </span>
                <span className="inline-flex items-center bg-white/90 border border-cta-terracotta/30 text-cta-terracottaDark text-xs font-medium px-2.5 py-1 rounded-full">
                  {sourceBadgeLabel}
                </span>
              </div>
              <h2 className="font-display font-bold text-navy-primary text-lg mb-1">
                Status Sertifikat Tidak Berlaku
              </h2>
              <p className="text-sm text-slate-700 leading-relaxed mb-3">
                Sertifikat nomor{' '}
                <strong className="font-mono">
                  {result.certificate.cert_number || result.queriedNumber}
                </strong>
                {result.certificate.graduate_name
                  ? ` atas nama ${result.certificate.graduate_name}`
                  : ''}{' '}
                saat ini berstatus <strong>dicabut</strong> oleh LPK Libra Ngawi. Untuk
                klarifikasi resmi bagi HRD atau instansi, silakan hubungi admin kami.
              </p>
              <a
                href={waUrl(
                  `Halo Admin LPK Libra, saya ingin klarifikasi status sertifikat yang dicabut dengan nomor: ${result.certificate.cert_number || result.queriedNumber}`
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center text-sm font-semibold text-cta-terracottaDark hover:underline"
              >
                Hubungi Admin via WhatsApp →
              </a>
            </div>
          )}

          {/* Hasil: Tidak Ditemukan */}
          {result?.kind === 'not_found' && (
            <div
              role="status"
              className="mt-6 bg-warm-alt border border-warm-border rounded-2xl p-5 sm:p-6 text-sm text-slate-700 leading-relaxed"
            >
              <div className="font-display font-bold text-navy-primary text-base mb-1.5">
                Nomor Sertifikat Tidak Ditemukan
              </div>
              <p className="mb-2">
                {result.message} (Nomor yang dicari:{' '}
                <strong className="font-mono">{result.queriedNumber}</strong>).
              </p>
              <p className="text-xs text-slate-600 mb-3">
                Pastikan tidak ada salah ketik huruf, angka, atau tanda hubung (/ dan -).
                Untuk arsip lulusan lama yang belum terindeks online, tim kami siap
                membantu pengecekan manual.
              </p>
              <a
                href={waUrl(
                  `Halo Admin LPK Libra, saya ingin verifikasi keaslian sertifikat dengan nomor: ${result.queriedNumber}`
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center text-sm font-semibold text-cta-terracotta hover:underline"
              >
                Verifikasi Manual via WhatsApp Admin →
              </a>
            </div>
          )}

          {/* Hasil: Error jaringan/server */}
          {result?.kind === 'error' && (
            <div
              role="alert"
              className="mt-6 bg-cta-terracottaSoft border border-cta-terracotta/30 rounded-2xl p-5 text-sm text-cta-terracottaDark leading-relaxed"
            >
              <div className="font-display font-bold text-base mb-1">
                Gagal Memeriksa Sertifikat
              </div>
              <p className="mb-3">{result.message}</p>
              <a
                href={waUrl(
                  `Halo Admin LPK Libra, saya ingin verifikasi keaslian sertifikat dengan nomor: ${result.queriedNumber}`
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center font-semibold hover:underline"
              >
                Konfirmasi via WhatsApp Admin →
              </a>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
