import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import BrandLogo from '../BrandLogo';
import {
  buildCertificateLogoUrl,
  buildFaviconUrl,
  DEFAULT_SITE_BRANDING,
  normalizeSiteBranding,
  syncDocumentFavicons,
  writeCachedSiteBranding,
} from '../../lib/branding';
import { portalGet, portalPost, portalPut } from '../../lib/portalApi';

const MAX_UPLOAD_BYTES = 2 * 1024 * 1024; // 2 MB
const ALLOWED_MIME_TYPES = new Set([
  'image/png',
  'image/webp',
  'image/jpeg',
  'image/avif',
]);
const ALLOWED_EXT_RE = /\.(?:png|webp|jpe?g|avif)$/i;
const FORBIDDEN_EXT_RE = /\.(?:svg|ico|gif|bmp|tiff?|pdf)$/i;

async function verifyDecodableBitmap(file) {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      const width = bitmap.width;
      const height = bitmap.height;
      if (typeof bitmap.close === 'function') {
        bitmap.close();
      }
      if (width > 0 && height > 0) {
        return { width, height };
      }
    } catch {
      // Lanjut fallback Image() bila createImageBitmap tidak mendukung format tertentu
    }
  }

  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const width = img.naturalWidth || img.width || 0;
      const height = img.naturalHeight || img.height || 0;
      URL.revokeObjectURL(objectUrl);
      if (width > 0 && height > 0) {
        resolve({ width, height });
      } else {
        reject(new Error('File gambar tidak memiliki dimensi valid.'));
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('File gambar rusak atau format tidak didukung oleh browser.'));
    };
    img.src = objectUrl;
  });
}

function validateImageFile(file) {
  if (!file) {
    return 'Tidak ada file yang dipilih.';
  }
  const name = String(file.name || '').trim();
  if (FORBIDDEN_EXT_RE.test(name)) {
    return 'Format SVG/ICO tidak diizinkan. Unggah gambar PNG, WebP, JPG, atau AVIF (file .ico dibentuk otomatis oleh Cloudinary).';
  }
  const mime = String(file.type || '').toLowerCase();
  if ((mime && !ALLOWED_MIME_TYPES.has(mime)) || (!mime && !ALLOWED_EXT_RE.test(name))) {
    return 'Hanya format PNG, WebP, JPG, atau AVIF yang diizinkan.';
  }
  if (file.size <= 0) {
    return 'File gambar kosong.';
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return 'Ukuran gambar maksimal 2 MB.';
  }
  return null;
}

export default function AdminBrandingPanel({
  onUnauthorized,
  onMetricBadge,
  onPublishedSuccess,
}) {
  const mountedRef = useRef(true);
  const logoInputRef = useRef(null);
  const faviconInputRef = useRef(null);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [savedState, setSavedState] = useState({ ...DEFAULT_SITE_BRANDING });
  const [form, setForm] = useState({ ...DEFAULT_SITE_BRANDING });
  const [updatedAt, setUpdatedAt] = useState(null);

  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [uploadingFavicon, setUploadingFavicon] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState(null);

  const loadBranding = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    const res = await portalGet('/api/admin/branding');
    if (!mountedRef.current) return;

    if (res.status === 401) {
      if (typeof onUnauthorized === 'function') onUnauthorized();
      return;
    }

    if (!res.ok) {
      setLoadError(res.error || 'Gagal memuat pengaturan situs.');
      setLoading(false);
      return;
    }

    const normalized = normalizeSiteBranding(res.data?.branding || DEFAULT_SITE_BRANDING);
    setSavedState(normalized);
    setForm(normalized);
    setUpdatedAt(res.data?.updated_at || null);
    if (typeof onMetricBadge === 'function') {
      onMetricBadge(`Pengaturan Situs (${res.d1Reads} Read D1)`);
    }
    setLoading(false);
  }, [onMetricBadge, onUnauthorized]);

  useEffect(() => {
    mountedRef.current = true;
    loadBranding();
    return () => {
      mountedRef.current = false;
    };
  }, [loadBranding]);

  // Client-side diff: tombol Simpan & Publikasikan wajib disabled bila tidak ada perubahan (0 Write D1)
  const hasChanges = useMemo(() => {
    return (
      form.siteName.trim() !== savedState.siteName.trim() ||
      form.tagline.trim() !== savedState.tagline.trim() ||
      form.logoUrl.trim() !== savedState.logoUrl.trim() ||
      form.faviconUrl.trim() !== savedState.faviconUrl.trim() ||
      Boolean(form.useLogoAsFavicon) !== Boolean(savedState.useLogoAsFavicon)
    );
  }, [form, savedState]);

  const previewBranding = useMemo(() => {
    const effectiveFaviconUrl =
      form.faviconUrl.trim() || (form.useLogoAsFavicon ? form.logoUrl.trim() : '');
    return {
      siteName: form.siteName.trim() || DEFAULT_SITE_BRANDING.siteName,
      tagline: form.tagline.trim(),
      logoUrl: form.logoUrl.trim(),
      faviconUrl: form.faviconUrl.trim(),
      useLogoAsFavicon: Boolean(form.useLogoAsFavicon),
      effectiveFaviconUrl,
    };
  }, [form]);

  const previewFaviconSrc = previewBranding.effectiveFaviconUrl
    ? buildFaviconUrl(previewBranding.effectiveFaviconUrl, 48, 'png')
    : '';
  const previewCertLogoSrc = previewBranding.logoUrl
    ? buildCertificateLogoUrl(previewBranding.logoUrl)
    : '';

  async function uploadBrandingImage(file, targetField) {
    const validationErr = validateImageFile(file);
    if (validationErr) {
      setNotice({ type: 'error', text: validationErr });
      return;
    }

    const setBusy = targetField === 'logoUrl' ? setUploadingLogo : setUploadingFavicon;
    setBusy(true);
    setNotice(null);

    try {
      const dims = await verifyDecodableBitmap(file);

      // 1) Minta tanda tangan SHA-1 Cloudinary (0 Read D1, 0 Write D1)
      const sigRes = await portalPost('/api/admin/cloudinary-signature', {
        purpose: 'branding',
      });
      if (!mountedRef.current) return;

      if (sigRes.status === 401) {
        if (typeof onUnauthorized === 'function') onUnauthorized();
        return;
      }

      if (!sigRes.ok || !sigRes.data?.signature) {
        setNotice({
          type: 'error',
          text:
            sigRes.error ||
            'Gagal mendapatkan tanda tangan unggah Cloudinary. Periksa konfigurasi server.',
        });
        setBusy(false);
        return;
      }

      const { cloudName, apiKey, timestamp, folder, allowed_formats, transformation, signature } =
        sigRes.data;

      // 2) Unggah langsung dari browser ke Cloudinary (tanpa melewati D1)
      const formData = new FormData();
      formData.append('file', file);
      formData.append('api_key', apiKey);
      formData.append('timestamp', String(timestamp));
      formData.append('folder', folder);
      formData.append('allowed_formats', allowed_formats);
      formData.append('transformation', transformation);
      formData.append('signature', signature);

      const uploadResp = await fetch(
        `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`,
        {
          method: 'POST',
          body: formData,
        }
      );

      const uploadJson = await uploadResp.json().catch(() => null);
      if (!mountedRef.current) return;

      if (!uploadResp.ok || !uploadJson?.secure_url) {
        const msg =
          uploadJson?.error?.message ||
          `Unggahan Cloudinary gagal (HTTP ${uploadResp.status}).`;
        setNotice({ type: 'error', text: msg });
        setBusy(false);
        return;
      }

      const cleanUrl = String(uploadJson.secure_url).trim();
      setForm((prev) => ({
        ...prev,
        [targetField]: cleanUrl,
      }));
      setNotice({
        type: 'info',
        text: `${
          targetField === 'logoUrl' ? 'Logo utama' : 'Favicon'
        } berhasil diunggah (${dims.width}×${dims.height} px). Klik "Simpan & Publikasikan Pengaturan Situs" untuk menerapkan ke website & PDF E-Sertifikat.`,
      });
      if (typeof onMetricBadge === 'function') {
        onMetricBadge('Unggah Cloudinary (0 Read D1)');
      }
    } catch (err) {
      if (mountedRef.current) {
        setNotice({
          type: 'error',
          text: err?.message || 'Gagal memproses atau mengunggah file gambar.',
        });
      }
    } finally {
      if (mountedRef.current) {
        setBusy(false);
      }
    }
  }

  function handleLogoFileChange(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) {
      uploadBrandingImage(file, 'logoUrl');
    }
  }

  function handleFaviconFileChange(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) {
      uploadBrandingImage(file, 'faviconUrl');
    }
  }

  function handleResetDefaults() {
    setForm({ ...DEFAULT_SITE_BRANDING });
    setNotice({
      type: 'info',
      text: 'Formulir dikembalikan ke pengaturan default LPK Libra Ngawi. Klik "Simpan & Publikasikan" untuk menerapkannya.',
    });
  }

  async function handleSaveAndPublish(e) {
    e.preventDefault();
    if (saving || !hasChanges) return;

    const cleanName = form.siteName.trim();
    if (cleanName.length < 2 || cleanName.length > 60) {
      setNotice({
        type: 'error',
        text: 'Nama lembaga wajib diisi antara 2 hingga 60 karakter.',
      });
      return;
    }

    const cleanTagline = form.tagline.trim();
    if (cleanTagline.length > 120) {
      setNotice({
        type: 'error',
        text: 'Tagline singkat maksimal 120 karakter.',
      });
      return;
    }

    setSaving(true);
    setNotice(null);

    const res = await portalPut('/api/admin/branding', {
      site_name: cleanName,
      tagline: cleanTagline,
      logo_url: form.logoUrl.trim(),
      favicon_url: form.faviconUrl.trim(),
      use_logo_as_favicon: Boolean(form.useLogoAsFavicon),
    });

    if (!mountedRef.current) return;

    if (res.status === 401) {
      if (typeof onUnauthorized === 'function') onUnauthorized();
      return;
    }

    if (!res.ok) {
      setNotice({
        type: 'error',
        text: res.error || 'Gagal menyimpan pengaturan situs.',
      });
      setSaving(false);
      return;
    }

    const normalized = normalizeSiteBranding(res.data?.branding || form);
    setSavedState(normalized);
    setForm(normalized);
    setUpdatedAt(res.data?.updated_at || new Date().toISOString());

    // Segarkan cache lokal, favicon tab browser, dan seluruh BrandLogo secara instan
    writeCachedSiteBranding(normalized);
    syncDocumentFavicons(normalized);

    if (typeof onPublishedSuccess === 'function' && res.data?.publish_version) {
      onPublishedSuccess(res.data.publish_version);
    }

    if (typeof onMetricBadge === 'function') {
      onMetricBadge(
        `Pengaturan Situs (${res.d1Reads} Read, ${res.d1Writes} Write D1)`
      );
    }

    setNotice({
      type: 'success',
      text: res.data?.unchanged
        ? 'Tidak ada perubahan baru yang perlu disimpan (0 Write D1).'
        : 'Pengaturan Situs berhasil disimpan dan langsung dipublikasikan ke Website, Favicon, & Kop PDF E-Sertifikat.',
    });
    setSaving(false);
  }

  if (loading) {
    return (
      <div className="bg-white border border-warm-border rounded-2xl p-6 shadow-sm">
        <div className="flex items-center gap-3 text-sm text-slate-600">
          <span className="w-5 h-5 rounded-full border-2 border-navy-soft border-t-navy-primary animate-spin" />
          <span>Memuat pengaturan identitas lembaga, logo, dan favicon...</span>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSaveAndPublish} className="space-y-6">
      {/* Header Panel */}
      <div className="bg-white border border-warm-border rounded-2xl p-5 sm:p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-navy-soft text-navy-primary text-[11px] font-semibold mb-2">
              Branding &amp; Identitas Lembaga
            </div>
            <h2 className="font-display font-extrabold text-navy-primary text-lg sm:text-xl">
              Pengaturan Situs (Identitas Lembaga, Logo &amp; Favicon)
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 mt-1">
              Perubahan langsung disinkronkan ke Edge Cache website, tab browser (`/favicon.ico`),
              portal akademik, dan kop <strong>PDF E-Sertifikat</strong> siswa (0 Read D1 untuk pengunjung).
            </p>
          </div>
          {updatedAt && (
            <div className="text-[11px] text-slate-500 shrink-0">
              Terakhir diperbarui:{' '}
              <span className="font-semibold text-slate-700">
                {new Date(updatedAt).toLocaleString('id-ID', {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
            </div>
          )}
        </div>

        {loadError && (
          <div
            role="alert"
            className="mt-4 bg-cta-terracottaSoft border border-cta-terracotta/30 rounded-xl p-3.5 text-xs sm:text-sm text-cta-terracottaDark"
          >
            {loadError}
          </div>
        )}

        {notice && (
          <div
            role={notice.type === 'error' ? 'alert' : 'status'}
            className={`mt-4 rounded-xl p-3.5 text-xs sm:text-sm leading-relaxed border ${
              notice.type === 'error'
                ? 'bg-cta-terracottaSoft border-cta-terracotta/30 text-cta-terracottaDark'
                : notice.type === 'success'
                  ? 'bg-status-greenSoft border-status-green/30 text-status-green'
                  : 'bg-amber-50 border-amber-200 text-amber-900'
            }`}
          >
            {notice.text}
          </div>
        )}
      </div>

      {/* BAGIAN 1: Identitas Lembaga & Pratinjau Mini Real-Time */}
      <section className="bg-white border border-warm-border rounded-2xl p-5 sm:p-6 shadow-sm space-y-5">
        <div>
          <h3 className="font-display font-bold text-navy-primary text-base">
            1. Identitas Lembaga &amp; Pratinjau Langsung
          </h3>
          <p className="text-xs text-slate-600 mt-0.5">
            Ubah nama resmi dan tagline singkat yang tampil di website, SEO, serta kop sertifikat.
          </p>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="branding-site-name"
                className="text-xs font-semibold text-navy-primary"
              >
                Nama Lembaga <span className="text-cta-terracotta">*</span>
              </label>
              <span className="text-[11px] text-slate-500">{form.siteName.length}/60</span>
            </div>
            <input
              id="branding-site-name"
              type="text"
              maxLength={60}
              required
              value={form.siteName}
              onChange={(e) => setForm((prev) => ({ ...prev, siteName: e.target.value }))}
              placeholder="LPK Libra Ngawi"
              className="w-full rounded-xl border border-warm-border bg-warm-canvas px-3.5 py-2.5 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-navy-primary"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="branding-tagline"
                className="text-xs font-semibold text-navy-primary"
              >
                Tagline Singkat
              </label>
              <span className="text-[11px] text-slate-500">{form.tagline.length}/120</span>
            </div>
            <input
              id="branding-tagline"
              type="text"
              maxLength={120}
              value={form.tagline}
              onChange={(e) => setForm((prev) => ({ ...prev, tagline: e.target.value }))}
              placeholder="Perkantoran, Bisnis & Robotika • Est. 2007"
              className="w-full rounded-xl border border-warm-border bg-warm-canvas px-3.5 py-2.5 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-navy-primary"
            />
          </div>
        </div>

        {/* 3 Pratinjau Mini Real-Time */}
        <div className="pt-2">
          <div className="text-xs font-semibold text-navy-primary mb-2.5">
            Pratinjau Mini Real-Time (3 Tampilan Sekaligus)
          </div>

          <div className="grid lg:grid-cols-3 gap-4">
            {/* (a) Navbar Website */}
            <div className="rounded-xl border border-warm-border bg-warm-canvas p-3.5 flex flex-col justify-between">
              <div className="text-[11px] font-semibold text-slate-500 mb-2">
                (a) Navbar Website
              </div>
              <div className="rounded-lg bg-white border border-warm-border px-3 py-2.5 flex items-center justify-between gap-2 shadow-xs">
                <BrandLogo branding={previewBranding} showTagline size="sm" />
                <span className="px-2 py-1 rounded-md bg-navy-primary text-white text-[10px] font-semibold shrink-0">
                  Masuk
                </span>
              </div>
            </div>

            {/* (b) Tab Browser */}
            <div className="rounded-xl border border-warm-border bg-warm-canvas p-3.5 flex flex-col justify-between">
              <div className="text-[11px] font-semibold text-slate-500 mb-2">
                (b) Tab Browser (Favicon + Nama)
              </div>
              <div className="rounded-t-lg bg-slate-200/80 px-2 pt-2">
                <div className="bg-white rounded-t-lg px-3 py-2 flex items-center gap-2 border border-b-0 border-slate-300/70 max-w-[240px]">
                  {previewFaviconSrc ? (
                    <img
                      src={previewFaviconSrc}
                      alt="Pratinjau Favicon"
                      className="w-4 h-4 object-contain shrink-0 rounded-sm"
                    />
                  ) : (
                    <span className="w-4 h-4 rounded-sm bg-navy-primary text-white text-[9px] font-bold flex items-center justify-center shrink-0">
                      {previewBranding.siteName.charAt(0).toUpperCase() || 'L'}
                    </span>
                  )}
                  <span className="text-xs font-medium text-slate-700 truncate">
                    {previewBranding.siteName}
                  </span>
                  <span className="ml-auto text-[10px] text-slate-400">×</span>
                </div>
              </div>
            </div>

            {/* (c) Mini Kop E-Sertifikat PDF */}
            <div className="rounded-xl border border-warm-border bg-warm-canvas p-3.5 flex flex-col justify-between">
              <div className="text-[11px] font-semibold text-slate-500 mb-2">
                (c) Mini Kop PDF E-Sertifikat
              </div>
              <div className="rounded-lg bg-[#FAF8F5] border-2 border-navy-primary p-2.5 relative overflow-hidden">
                <div className="h-1 bg-cta-terracotta rounded-full mb-2" />
                <div className="flex items-center justify-center gap-2.5">
                  {previewCertLogoSrc ? (
                    <img
                      src={previewCertLogoSrc}
                      alt="Pratinjau Logo Sertifikat"
                      className="max-h-9 max-w-[54px] w-auto object-contain shrink-0"
                    />
                  ) : (
                    <span className="w-8 h-8 rounded-md bg-navy-primary border border-cta-terracotta text-white font-display font-extrabold text-sm flex items-center justify-center shrink-0">
                      {previewBranding.siteName.charAt(0).toUpperCase() || 'L'}
                    </span>
                  )}
                  <div className="min-w-0 text-left">
                    <div className="font-display font-extrabold text-navy-primary text-[11px] uppercase leading-tight truncate">
                      {previewBranding.siteName}
                    </div>
                    <div className="text-[9px] font-semibold text-cta-terracotta truncate">
                      {previewBranding.tagline || 'Lembaga Pelatihan Kerja Resmi'}
                    </div>
                    <div className="text-[8px] text-slate-500 truncate">
                      SERTIFIKAT KOMPETENSI • QR TERVALIDASI
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* BAGIAN 2: Logo Utama Website & Kop E-Sertifikat */}
      <section className="bg-white border border-warm-border rounded-2xl p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="space-y-1">
            <h3 className="font-display font-bold text-navy-primary text-base">
              2. Logo Utama Website &amp; Kop E-Sertifikat
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed max-w-2xl">
              Logo ini otomatis tampil di <strong>Website Publik</strong>, <strong>Portal Akademik</strong>,
              serta <strong>Kop PDF E-Sertifikat</strong> siswa (dikonversi tajam ke PNG cetak).
              Rekomendasi: PNG/WebP transparan resolusi tajam minimal 300 px (maks. 2 MB).
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 p-4 rounded-xl bg-warm-canvas border border-warm-border">
          <div className="w-28 h-20 rounded-xl bg-white border border-warm-border flex items-center justify-center p-2 shrink-0">
            {form.logoUrl ? (
              <img
                src={buildCertificateLogoUrl(form.logoUrl)}
                alt="Logo utama saat ini"
                className="max-h-full max-w-full object-contain"
              />
            ) : (
              <span className="w-11 h-11 rounded-xl bg-navy-primary text-white font-display font-extrabold text-xl flex items-center justify-center">
                {previewBranding.siteName.charAt(0).toUpperCase() || 'L'}
              </span>
            )}
          </div>

          <div className="space-y-2.5 flex-1 min-w-0">
            <div className="text-xs text-slate-600">
              Status:{' '}
              <span className="font-semibold text-navy-primary">
                {form.logoUrl ? 'Logo kustom aktif' : 'Menggunakan lencana inisial bawaan'}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <input
                ref={logoInputRef}
                type="file"
                accept="image/png,image/webp,image/jpeg,image/avif"
                onChange={handleLogoFileChange}
                className="hidden"
              />
              <button
                type="button"
                disabled={uploadingLogo || saving}
                onClick={() => logoInputRef.current?.click()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-navy-primary hover:bg-navy-dark disabled:opacity-60 text-white text-xs font-semibold transition"
              >
                {uploadingLogo ? 'Mengunggah Logo...' : 'Unggah Logo'}
              </button>

              {form.logoUrl && (
                <button
                  type="button"
                  disabled={uploadingLogo || saving}
                  onClick={() => setForm((prev) => ({ ...prev, logoUrl: '' }))}
                  className="inline-flex items-center px-3.5 py-2 rounded-xl border border-warm-border bg-white hover:bg-warm-alt text-slate-700 text-xs font-semibold transition"
                >
                  Hapus / Pakai Inisial
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* BAGIAN 3: Favicon Tab Browser */}
      <section className="bg-white border border-warm-border rounded-2xl p-5 sm:p-6 shadow-sm space-y-4">
        <div className="space-y-1">
          <h3 className="font-display font-bold text-navy-primary text-base">
            3. Favicon Tab Browser
          </h3>
          <p className="text-xs text-slate-600 leading-relaxed max-w-2xl">
            Ukuran <code>48×48</code>, <code>180×180</code>, <code>192×192</code>, dan rute{' '}
            <code>/favicon.ico</code> dibentuk otomatis oleh Cloudinary dari gambar PNG/WebP Anda
            (rekomendasi rasio 1:1 minimal 192×192 px, maks. 2 MB). Tidak perlu mengunggah file <code>.ico</code> mentah.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 p-4 rounded-xl bg-warm-canvas border border-warm-border">
          <div className="w-16 h-16 rounded-xl bg-white border border-warm-border flex items-center justify-center p-2 shrink-0">
            {previewFaviconSrc ? (
              <img
                src={previewFaviconSrc}
                alt="Favicon aktif"
                className="w-10 h-10 object-contain"
              />
            ) : (
              <span className="w-10 h-10 rounded-lg bg-navy-primary text-white font-display font-extrabold text-base flex items-center justify-center">
                {previewBranding.siteName.charAt(0).toUpperCase() || 'L'}
              </span>
            )}
          </div>

          <div className="space-y-2.5 flex-1 min-w-0">
            <div className="text-xs text-slate-600">
              Sumber Favicon Aktif:{' '}
              <span className="font-semibold text-navy-primary">
                {form.faviconUrl
                  ? 'Favicon terpisah (kustom)'
                  : form.useLogoAsFavicon && form.logoUrl
                    ? 'Otomatis mengikuti Logo Utama'
                    : 'Bawaan default'}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <input
                ref={faviconInputRef}
                type="file"
                accept="image/png,image/webp,image/jpeg,image/avif"
                onChange={handleFaviconFileChange}
                className="hidden"
              />
              <button
                type="button"
                disabled={uploadingFavicon || saving}
                onClick={() => faviconInputRef.current?.click()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-navy-primary hover:bg-navy-dark disabled:opacity-60 text-white text-xs font-semibold transition"
              >
                {uploadingFavicon ? 'Mengunggah Favicon...' : 'Unggah Favicon'}
              </button>

              {form.faviconUrl && (
                <button
                  type="button"
                  disabled={uploadingFavicon || saving}
                  onClick={() => setForm((prev) => ({ ...prev, faviconUrl: '' }))}
                  className="inline-flex items-center px-3.5 py-2 rounded-xl border border-warm-border bg-white hover:bg-warm-alt text-slate-700 text-xs font-semibold transition"
                >
                  Hapus Favicon
                </button>
              )}
            </div>

            <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={Boolean(form.useLogoAsFavicon)}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, useLogoAsFavicon: e.target.checked }))
                }
                className="mt-0.5 rounded border-warm-border text-navy-primary focus:ring-navy-primary"
              />
              <span>
                Gunakan <strong>Logo utama</strong> sebagai Favicon jika Favicon terpisah kosong
              </span>
            </label>
          </div>
        </div>
      </section>

      {/* Baris Tombol Aksi */}
      <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3 bg-white border border-warm-border rounded-2xl p-4 sm:p-5 shadow-sm">
        <button
          type="button"
          onClick={handleResetDefaults}
          disabled={saving || uploadingLogo || uploadingFavicon}
          className="inline-flex items-center justify-center px-4 py-2.5 rounded-xl border border-warm-border bg-warm-canvas hover:bg-warm-alt text-slate-700 text-xs sm:text-sm font-semibold transition disabled:opacity-50"
        >
          Reset ke Default
        </button>

        <div className="flex items-center gap-3">
          {!hasChanges && (
            <span className="text-xs text-slate-500 hidden sm:inline">
              Belum ada perubahan (0 Write D1)
            </span>
          )}
          <button
            type="submit"
            disabled={!hasChanges || saving || uploadingLogo || uploadingFavicon}
            className="w-full sm:w-auto inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-cta-terracotta hover:bg-cta-terracottaDark disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs sm:text-sm font-semibold transition shadow-sm"
          >
            {saving
              ? 'Menyimpan & Mempublikasikan...'
              : 'Simpan & Publikasikan Pengaturan Situs'}
          </button>
        </div>
      </div>
    </form>
  );
}
