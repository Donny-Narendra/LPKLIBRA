import { useCallback, useEffect, useRef, useState } from 'react';
import { portalDelete, portalGet, portalPatch, portalPost } from '../../lib/portalApi';
import {
  GOOGLE_REVIEWS_SLUG,
  getPublicContentUrl,
  isSafeHttpsUrl,
} from '../../lib/publicContent';
import { GOOGLE_REVIEWS_URL } from '../../data/siteContent';
import { resolveImagePreset } from '../../lib/cloudinaryImage';
import ResponsiveImage from '../ResponsiveImage';
import MarkdownRenderer from '../MarkdownRenderer';

const PAGE_LIMIT = 20;
const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
]);
const MAX_IMAGE_FILE_BYTES = 5 * 1024 * 1024; // 5 MB

const CONTENT_TYPES = [
  { value: 'paket_harga', label: 'Paket Harga & Cicilan', group: 'marketing' },
  { value: 'promo', label: 'Promo Gelombang', group: 'marketing' },
  { value: 'testimoni', label: 'Testimoni Alumni', group: 'marketing' },
  { value: 'mitra_sekolah', label: 'Sekolah Mitra', group: 'marketing' },
  { value: 'custom_project', label: 'Studi Kasus Otomasi Custom', group: 'marketing' },
  { value: 'blog', label: 'Artikel Blog', group: 'editorial' },
  { value: 'kreasi_alumni', label: 'Kreasi Alumni', group: 'editorial' },
  { value: 'kit_robotika', label: 'Kit Robotika', group: 'editorial' },
];

const CONTENT_TYPE_LABELS = Object.fromEntries(
  CONTENT_TYPES.map((item) => [item.value, item.label])
);

const TRACK_OPTIONS = [
  { value: '', label: 'Umum' },
  { value: 'perkantoran', label: 'Perkantoran Modern' },
  { value: 'bisnis_erp', label: 'Aplikasi Bisnis & ERP' },
  { value: 'robotika', label: 'Robotika' },
];

const TRACK_LABELS = Object.fromEntries(
  TRACK_OPTIONS.map((item) => [item.value, item.label])
);

const MARKETING_PRESETS = [
  {
    id: 'harga_promo',
    title: 'Paket Harga & Promo Gelombang',
    desc: 'Kelola label harga/cicilan program dan banner promo gelombang aktif.',
    defaultType: 'paket_harga',
    secondaryType: 'promo',
    defaultTrack: 'perkantoran',
  },
  {
    id: 'testimoni',
    title: 'Testimoni Alumni',
    desc: 'Nama alumni, program/status singkat, dan kutipan asli untuk blok kepercayaan.',
    defaultType: 'testimoni',
    defaultTrack: 'perkantoran',
  },
  {
    id: 'mitra_custom',
    title: 'Sekolah Mitra & Studi Kasus Custom',
    desc: 'Daftar sekolah mitra ekskul dan studi kasus proyek otomasi custom.',
    defaultType: 'mitra_sekolah',
    secondaryType: 'custom_project',
    defaultTrack: 'robotika',
  },
];

const FIELD_GUIDES = {
  paket_harga: {
    titleLabel: 'Nama Paket / Program *',
    titlePlaceholder: 'Contoh: Paket Kilat 2 Minggu Microsoft Office & Google Workspace',
    summaryLabel: 'Label Harga / Skema Cicilan',
    summaryPlaceholder: 'Contoh: Rp 450.000 (bisa dicicil 2x • termasuk laptop & uji kompetensi gratis)',
    bodyLabel: 'Pesan Promo Aktif & Rincian Paket',
    bodyPlaceholder: 'Tulis rincian fasilitas, jadwal gelombang berjalan, atau bonus pendaftaran...',
  },
  promo: {
    titleLabel: 'Judul Promo Gelombang *',
    titlePlaceholder: 'Contoh: Promo Gelombang Bulan Ini — Potongan Rp 50.000 Daftar Awal',
    summaryLabel: 'Pesan Promo Singkat (Tampil di Banner Beranda)',
    summaryPlaceholder: 'Contoh: Berlaku untuk pendaftaran kelas Perkantoran & ERP sebelum kuota 8 peserta penuh.',
    bodyLabel: 'Syarat & Rincian Promo',
    bodyPlaceholder: 'Tulis detail ketentuan promo gelombang...',
  },
  testimoni: {
    titleLabel: 'Nama Alumni *',
    titlePlaceholder: 'Contoh: Siti Rahmawati',
    summaryLabel: 'Program & Status Singkat',
    summaryPlaceholder: 'Contoh: Alumni Perkantoran Modern • Staf Admin Kantor Desa',
    bodyLabel: 'Kutipan Testimoni Alumni',
    bodyPlaceholder: 'Tulis kutipan pengalaman belajar di kelas kecil maksimal 8 peserta LPK Libra...',
  },
  mitra_sekolah: {
    titleLabel: 'Nama Sekolah / Lembaga Mitra *',
    titlePlaceholder: 'Contoh: SMPN 2 Ngawi — Kemitraan Ekskul Robotika',
    summaryLabel: 'Ringkasan Hasil Kemitraan',
    summaryPlaceholder: 'Contoh: 28 siswa aktif merakit proyek sensor dan lulus dengan raport & sertifikat resmi.',
    bodyLabel: 'Rincian Program Kemitraan (opsional)',
    bodyPlaceholder: 'Tulis informasi tambahan kegiatan ekskul atau pelatihan staf lembaga...',
  },
  custom_project: {
    titleLabel: 'Nama Proyek / Studi Kasus Custom *',
    titlePlaceholder: 'Contoh: Sistem Kontrol Suhu & Kelembapan Kumbung Jamur UMKM Ngawi',
    summaryLabel: 'Ringkasan Hasil Proyek',
    summaryPlaceholder: 'Contoh: Otomasi penyiraman & pemantauan suhu real-time yang memangkas waktu perawatan harian.',
    bodyLabel: 'Detail Teknis & Manfaat Proyek',
    bodyPlaceholder: 'Tulis latar belakang kebutuhan klien, solusi rakitan, dan hasil penerapan...',
  },
  default: {
    titleLabel: 'Judul *',
    titlePlaceholder: 'Contoh: Tips Microsoft Excel untuk Admin Kantor',
    summaryLabel: 'Ringkasan Singkat',
    summaryPlaceholder: 'Ringkasan singkat yang tampil di kartu halaman publik...',
    bodyLabel: 'Isi Konten (multi-paragraf)',
    bodyPlaceholder: 'Tulis isi artikel, deskripsi kreasi alumni, studi kasus custom, atau rincian promo...',
  },
};

function getFieldGuide(contentType) {
  return FIELD_GUIDES[contentType] || FIELD_GUIDES.default;
}

function buildProductMarketingMarkdown(items) {
  const published = (Array.isArray(items) ? items : []).filter(
    (item) => item && item.status === 'terbit'
  );

  const byType = (type) => published.filter((item) => item.content_type === type);
  const paketHarga = byType('paket_harga');
  const promo = byType('promo');
  const testimoni = byType('testimoni').filter((item) => item.slug !== GOOGLE_REVIEWS_SLUG);
  const mitraSekolah = byType('mitra_sekolah');
  const customProjects = byType('custom_project');

  const lines = [
    '<!-- Potongan sinkronisasi dari Panel Admin LPK Libra (status: terbit) -->',
    '### Harga & Promo Saat Ini',
  ];

  if (paketHarga.length === 0 && promo.length === 0) {
    lines.push('- *(Belum ada paket harga atau promo berstatus terbit pada daftar yang sedang dimuat)*');
  } else {
    for (const item of paketHarga) {
      const track = TRACK_LABELS[item.track_code || ''] || 'Umum';
      const priceInfo = item.summary ? ` — **${item.summary}**` : '';
      const extra = item.body ? ` (${item.body.split(/\r?\n/)[0].trim()})` : '';
      lines.push(`- **[Paket Harga • ${track}] ${item.title}**${priceInfo}${extra}`);
    }
    for (const item of promo) {
      const track = TRACK_LABELS[item.track_code || ''] || 'Umum';
      const detail = item.summary || (item.body ? item.body.split(/\r?\n/)[0].trim() : '');
      lines.push(`- **[Promo • ${track}] ${item.title}**${detail ? ` — ${detail}` : ''}`);
    }
  }

  lines.push('', '### Testimoni Alumni Terbit');
  if (testimoni.length === 0) {
    lines.push('- *(Belum ada testimoni alumni berstatus terbit pada daftar yang sedang dimuat)*');
  } else {
    for (const item of testimoni) {
      const track = TRACK_LABELS[item.track_code || ''] || 'Umum';
      const meta = item.summary ? ` (${item.summary})` : '';
      const quote = (item.body || item.summary || '').replace(/\s+/g, ' ').trim();
      lines.push(`- **${item.title}**${meta} [${track}]: "${quote}"`);
    }
  }

  lines.push('', '### Sekolah Mitra & Studi Kasus Custom Terbit');
  if (mitraSekolah.length === 0 && customProjects.length === 0) {
    lines.push('- *(Belum ada sekolah mitra atau studi kasus custom berstatus terbit pada daftar yang sedang dimuat)*');
  } else {
    for (const item of mitraSekolah) {
      const track = TRACK_LABELS[item.track_code || ''] || 'Umum';
      const outcome = item.summary ? ` — ${item.summary}` : '';
      lines.push(`- **[Sekolah Mitra • ${track}] ${item.title}**${outcome}`);
    }
    for (const item of customProjects) {
      const track = TRACK_LABELS[item.track_code || ''] || 'Umum';
      const outcome = item.summary ? ` — ${item.summary}` : '';
      lines.push(`- **[Studi Kasus Custom • ${track}] ${item.title}**${outcome}`);
    }
  }

  return {
    markdown: lines.join('\n'),
    counts: {
      paket_harga: paketHarga.length,
      promo: promo.length,
      testimoni: testimoni.length,
      mitra_sekolah: mitraSekolah.length,
      custom_project: customProjects.length,
    },
  };
}

const DEFAULT_FORM = {
  content_type: 'blog',
  track_code: '',
  title: '',
  slug: '',
  summary: '',
  body: '',
  image_url: '',
  status: 'draf',
};

function toSlugPreview(rawValue, fallbackTitle = '') {
  const source =
    typeof rawValue === 'string' && rawValue.trim().length > 0 ? rawValue : fallbackTitle;
  return String(source || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-')
    .slice(0, 120)
    .replace(/-+$/g, '');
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

function validateImageUrlClient(rawUrl) {
  const value = String(rawUrl || '').trim();
  if (!value) return null;
  const lower = value.toLowerCase();
  if (lower.startsWith('data:') || lower.startsWith('javascript:')) {
    return 'Tautan gambar tidak boleh memakai skema data: atau javascript: (tanpa unggah biner).';
  }
  if (value.startsWith('/')) {
    if (value.startsWith('//') || value.startsWith('/\\')) {
      return 'Path relatif gambar harus diawali satu garis miring (/).';
    }
    return null;
  }
  try {
    const parsed = new URL(value);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return null;
    }
  } catch {
    // Kembalikan pesan error standar di bawah.
  }
  return 'Tautan gambar harus berupa path relatif (/images/...) atau URL https://.';
}

function formatFileSize(bytes) {
  const num = Number(bytes);
  if (!Number.isFinite(num) || num <= 0) return '';
  if (num >= 1024 * 1024) {
    return `${(num / (1024 * 1024)).toFixed(2)} MB`;
  }
  return `${Math.max(1, Math.round(num / 1024))} KB`;
}

async function verifyDecodableImage(file) {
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
      // Lanjut fallback Image() bila createImageBitmap gagal untuk format/browser tertentu.
    }
  }

  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const width = img.naturalWidth;
      const height = img.naturalHeight;
      URL.revokeObjectURL(objectUrl);
      if (width > 0 && height > 0) {
        resolve({ width, height });
      } else {
        reject(
          new Error(
            'File gambar tidak dapat dibaca. Pastikan file benar-benar gambar JPG, PNG, WebP, atau AVIF yang utuh.'
          )
        );
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(
        new Error(
          'File rusak atau bukan gambar valid. Pastikan file benar-benar JPG, PNG, WebP, atau AVIF.'
        )
      );
    };
    img.src = objectUrl;
  });
}

function uploadFileToCloudinary({
  cloudName,
  apiKey,
  timestamp,
  folder,
  allowedFormats,
  transformation,
  signature,
  file,
  onProgress,
}) {
  return new Promise((resolve, reject) => {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('api_key', apiKey);
    formData.append('timestamp', String(timestamp));
    formData.append('folder', folder);
    formData.append('allowed_formats', allowedFormats);
    formData.append('transformation', transformation);
    formData.append('signature', signature);

    const xhr = new XMLHttpRequest();
    xhr.open(
      'POST',
      `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`
    );

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && typeof onProgress === 'function') {
        const percent = Math.min(
          100,
          Math.max(0, Math.round((event.loaded / event.total) * 100))
        );
        onProgress(percent);
      }
    };

    xhr.onload = () => {
      let parsed = null;
      try {
        parsed = xhr.responseText ? JSON.parse(xhr.responseText) : null;
      } catch {
        parsed = null;
      }
      if (xhr.status >= 200 && xhr.status < 300 && parsed?.secure_url) {
        resolve(parsed);
        return;
      }
      const message =
        parsed?.error?.message ||
        `Gagal mengunggah gambar ke Cloudinary (HTTP ${xhr.status}).`;
      reject(new Error(message));
    };

    xhr.onerror = () => {
      reject(new Error('Gagal terhubung ke Cloudinary. Periksa koneksi internet Anda.'));
    };

    xhr.send(formData);
  });
}

function matchesActiveFilters(item, typeFilter, statusFilter) {
  if (typeFilter && item.content_type !== typeFilter) return false;
  if (statusFilter && item.status !== statusFilter) return false;
  return true;
}

export default function AdminPublicContentPanel({
  publishVersion = 1,
  onPublishedSuccess,
  onUnauthorized,
  onMetricBadge,
}) {
  const mountedRef = useRef(true);
  const formRef = useRef(null);
  const fileInputRef = useRef(null);
  const onUnauthorizedRef = useRef(onUnauthorized);
  const onMetricBadgeRef = useRef(onMetricBadge);
  onUnauthorizedRef.current = onUnauthorized;
  onMetricBadgeRef.current = onMetricBadge;

  const [publishing, setPublishing] = useState(false);
  const [publishNotice, setPublishNotice] = useState(null);
  const [copyNotice, setCopyNotice] = useState(null);

  const [contentsList, setContentsList] = useState([]);
  const [loadingList, setLoadingList] = useState(false);
  const [listError, setListError] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);

  const [editingItem, setEditingItem] = useState(null);
  const [form, setForm] = useState(DEFAULT_FORM);
  const [bodyTab, setBodyTab] = useState('edit');
  const [saving, setSaving] = useState(false);
  const [formNotice, setFormNotice] = useState(null);
  const [rowBusyId, setRowBusyId] = useState('');
  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadNotice, setUploadNotice] = useState(null);
  const [uploadedMeta, setUploadedMeta] = useState(null);
  const [previewFailed, setPreviewFailed] = useState(false);

  const [googleReviewsItem, setGoogleReviewsItem] = useState(null);
  const [googleReviewsUrlInput, setGoogleReviewsUrlInput] = useState(GOOGLE_REVIEWS_URL);
  const [savingGoogleReviews, setSavingGoogleReviews] = useState(false);
  const [googleReviewsNotice, setGoogleReviewsNotice] = useState(null);

  const loadContents = useCallback(
    async ({ type = '', status = '', targetPage = 1 } = {}) => {
      setLoadingList(true);
      setListError('');

      const params = new URLSearchParams();
      params.set('limit', String(PAGE_LIMIT));
      params.set('page', String(targetPage));
      if (type) params.set('content_type', type);
      if (status) params.set('status', status);

      const res = await portalGet(`/api/admin/contents?${params.toString()}`);
      if (!mountedRef.current) return;

      if (res.status === 401) {
        if (typeof onUnauthorizedRef.current === 'function') onUnauthorizedRef.current();
        return;
      }
      if (!res.ok) {
        setListError(res.error || 'Gagal memuat daftar konten publik.');
        setLoadingList(false);
        return;
      }

      const loadedRows = Array.isArray(res.data?.contents) ? res.data.contents : [];
      setContentsList(loadedRows);
      setPage(Number(res.data?.page) || targetPage);

      const foundReviews = loadedRows.find(
        (row) => row.content_type === 'testimoni' && row.slug === GOOGLE_REVIEWS_SLUG
      );
      if (foundReviews) {
        setGoogleReviewsItem(foundReviews);
        setGoogleReviewsUrlInput(
          isSafeHttpsUrl(foundReviews.summary) ? foundReviews.summary.trim() : GOOGLE_REVIEWS_URL
        );
      } else if (!type && targetPage === 1 && loadedRows.length === PAGE_LIMIT) {
        const extraRes = await portalGet(
          `/api/admin/contents?content_type=testimoni&limit=${PAGE_LIMIT}&page=1`
        );
        if (mountedRef.current && extraRes.ok) {
          const testiRows = Array.isArray(extraRes.data?.contents) ? extraRes.data.contents : [];
          const foundExtra = testiRows.find((row) => row.slug === GOOGLE_REVIEWS_SLUG);
          if (foundExtra) {
            setGoogleReviewsItem(foundExtra);
            setGoogleReviewsUrlInput(
              isSafeHttpsUrl(foundExtra.summary) ? foundExtra.summary.trim() : GOOGLE_REVIEWS_URL
            );
          }
        }
      }

      if (typeof onMetricBadgeRef.current === 'function') {
        onMetricBadgeRef.current(`Konten publik (${res.d1Reads} Read D1)`);
      }
      setLoadingList(false);
    },
    []
  );

  useEffect(() => {
    mountedRef.current = true;
    loadContents({ type: '', status: '', targetPage: 1 });
    return () => {
      mountedRef.current = false;
    };
  }, [loadContents]);

  async function handlePublishWebsite() {
    if (publishing) return;
    setPublishing(true);
    setPublishNotice(null);

    const res = await portalPost('/api/admin/publish', {});
    if (!mountedRef.current) return;

    if (res.status === 401) {
      if (typeof onUnauthorized === 'function') onUnauthorized();
      return;
    }
    if (!res.ok) {
      setPublishNotice({
        type: 'error',
        text: res.error || 'Gagal mempublikasikan konten ke website.',
      });
      setPublishing(false);
      return;
    }

    const nextVersion = Number(res.data?.publish_version) || Number(publishVersion) + 1;
    const counts = res.data?.counts || {};

    if (typeof onMetricBadge === 'function') {
      onMetricBadge(`Publikasi Edge v${nextVersion} (${res.d1Writes} Write D1)`);
    }
    if (typeof onPublishedSuccess === 'function') {
      onPublishedSuccess(nextVersion, counts, res.d1Writes);
    }

    setPublishNotice({
      type: 'success',
      text:
        `Website berhasil dipublikasikan ke v${nextVersion} ` +
        `(paket_harga: ${counts.paket_harga ?? 0}, promo: ${counts.promo ?? 0}, ` +
        `testimoni: ${counts.testimoni ?? 0}, mitra_sekolah: ${counts.mitra_sekolah ?? 0}, ` +
        `custom_project: ${counts.custom_project ?? 0}, blog: ${counts.blog ?? 0}, ` +
        `kreasi_alumni: ${counts.kreasi_alumni ?? 0}, kit_robotika: ${counts.kit_robotika ?? 0}; ` +
        `total: ${counts.total ?? 0}). Metrik: ${res.d1Reads} Read / ${res.d1Writes} Write D1.`,
    });
    setPublishing(false);
  }

  async function handleSaveGoogleReviewsUrl(e) {
    e.preventDefault();
    if (savingGoogleReviews) return;

    const trimmedUrl = googleReviewsUrlInput.trim();
    if (!isSafeHttpsUrl(trimmedUrl)) {
      setGoogleReviewsNotice({
        type: 'error',
        text: 'Tautan Google Bisnis wajib diawali https:// dan berupa URL yang valid (bukan javascript: atau data:).',
      });
      return;
    }

    if (
      googleReviewsItem &&
      (googleReviewsItem.summary || '').trim() === trimmedUrl &&
      googleReviewsItem.status === 'terbit'
    ) {
      if (typeof onMetricBadge === 'function') {
        onMetricBadge('Tautan Google Bisnis (0 Write D1)');
      }
      setGoogleReviewsNotice({
        type: 'success',
        text: 'Tidak ada perubahan terdeteksi — tautan tidak dikirim ulang (0 Write D1).',
      });
      return;
    }

    setSavingGoogleReviews(true);
    setGoogleReviewsNotice(null);

    let res;
    if (googleReviewsItem) {
      const patch = {};
      if ((googleReviewsItem.summary || '').trim() !== trimmedUrl) {
        patch.summary = trimmedUrl;
      }
      if (googleReviewsItem.status !== 'terbit') {
        patch.status = 'terbit';
      }
      res = await portalPatch(
        `/api/admin/contents/${encodeURIComponent(googleReviewsItem.id)}`,
        patch
      );
    } else {
      res = await portalPost('/api/admin/contents', {
        content_type: 'testimoni',
        slug: GOOGLE_REVIEWS_SLUG,
        title: 'Tautan Google Bisnis (Lihat Semua Testimoni)',
        summary: trimmedUrl,
        body: '',
        image_url: '',
        status: 'terbit',
      });
    }

    if (!mountedRef.current) return;

    if (res.status === 401) {
      if (typeof onUnauthorized === 'function') onUnauthorized();
      return;
    }
    if (!res.ok || !res.data?.content) {
      setGoogleReviewsNotice({
        type: 'error',
        text: res.error || 'Gagal menyimpan tautan Google Bisnis.',
      });
      setSavingGoogleReviews(false);
      return;
    }

    const saved = res.data.content;
    setGoogleReviewsItem(saved);
    setGoogleReviewsUrlInput(saved.summary || trimmedUrl);
    setContentsList((prev) => {
      const existsInList = prev.some((row) => row.id === saved.id);
      if (existsInList) {
        return prev.map((row) => (row.id === saved.id ? saved : row));
      }
      if (page === 1 && matchesActiveFilters(saved, typeFilter, statusFilter)) {
        return [saved, ...prev].slice(0, PAGE_LIMIT);
      }
      return prev;
    });

    if (typeof onMetricBadge === 'function') {
      onMetricBadge(`Tautan Google Bisnis (${res.d1Writes} Write D1)`);
    }
    setGoogleReviewsNotice({
      type: 'success',
      text: `Tautan Google Bisnis tersimpan (${res.d1Writes} Write D1). Klik "Publikasikan ke Website" agar tombol publik ikut diperbarui.`,
    });
    setSavingGoogleReviews(false);
  }

  function handleSelectMarketingPreset(presetType, defaultTrack = '') {
    setEditingItem(null);
    setForm({
      ...DEFAULT_FORM,
      content_type: presetType,
      track_code: defaultTrack,
    });
    setFormNotice(null);
    setUploadNotice(null);
    setPreviewFailed(false);
    if (formRef.current && typeof formRef.current.scrollIntoView === 'function') {
      formRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  async function handleCopyMarketingSummary() {
    setCopyNotice(null);
    const { markdown, counts } = buildProductMarketingMarkdown(contentsList);
    const totalMarketing =
      counts.paket_harga +
      counts.promo +
      counts.testimoni +
      counts.mitra_sekolah +
      counts.custom_project;

    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(markdown);
      } else {
        const helper = document.createElement('textarea');
        helper.value = markdown;
        helper.setAttribute('readonly', '');
        helper.style.position = 'fixed';
        helper.style.opacity = '0';
        document.body.appendChild(helper);
        helper.select();
        document.execCommand('copy');
        document.body.removeChild(helper);
      }

      if (typeof onMetricBadge === 'function') {
        onMetricBadge('Salin ringkasan pemasaran (0 Read D1)');
      }
      setCopyNotice({
        type: 'success',
        text:
          `Ringkasan Markdown untuk .agents/product-marketing.md berhasil disalin (0 Read D1 • ` +
          `${totalMarketing} item terbit pada daftar saat ini: harga=${counts.paket_harga}, promo=${counts.promo}, ` +
          `testimoni=${counts.testimoni}, mitra=${counts.mitra_sekolah}, custom=${counts.custom_project}).` +
          (typeFilter || statusFilter === 'draf'
            ? ' Tip: pilih filter "Semua Kategori" & "Semua/Terbit" agar seluruh kategori ikut tersalin.'
            : ''),
      });
    } catch {
      setCopyNotice({
        type: 'error',
        text: 'Gagal menyalin ke clipboard browser. Pastikan izin clipboard diaktifkan.',
      });
    }
  }

  function resetForm() {
    setEditingItem(null);
    setForm(DEFAULT_FORM);
    setBodyTab('edit');
    setUploadNotice(null);
    setUploadProgress(0);
    setUploadedMeta(null);
    setPreviewFailed(false);
  }

  function handleStartEdit(item) {
    setEditingItem(item);
    setBodyTab('edit');
    setForm({
      content_type: item.content_type || 'blog',
      track_code: item.track_code || '',
      title: item.title || '',
      slug: item.slug || '',
      summary: item.summary || '',
      body: item.body || '',
      image_url: item.image_url || '',
      status: item.status || 'draf',
    });
    setFormNotice(null);
    setUploadNotice(null);
    setUploadProgress(0);
    setUploadedMeta(null);
    setPreviewFailed(false);
    if (formRef.current && typeof formRef.current.scrollIntoView === 'function') {
      formRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  async function handleImageFileChange(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || uploadingImage) return;

    setUploadNotice(null);

    if (!ALLOWED_IMAGE_MIME_TYPES.has(file.type)) {
      setUploadNotice({
        type: 'error',
        text: 'Format file ditolak. Gunakan gambar JPG, PNG, WebP, atau AVIF (SVG, HEIC, PDF, dan file non-gambar tidak diizinkan).',
      });
      return;
    }

    if (file.size > MAX_IMAGE_FILE_BYTES) {
      setUploadNotice({
        type: 'error',
        text: 'Ukuran file gambar maksimal 5 MB. Kompres gambar terlebih dahulu sebelum mengunggah.',
      });
      return;
    }

    setUploadingImage(true);
    setUploadProgress(5);

    try {
      const localDims = await verifyDecodableImage(file);
      if (!mountedRef.current) return;

      const sigRes = await portalPost('/api/admin/cloudinary-signature', {});
      if (!mountedRef.current) return;

      if (sigRes.status === 401) {
        if (typeof onUnauthorized === 'function') onUnauthorized();
        return;
      }

      if (
        !sigRes.ok ||
        !sigRes.data?.cloudName ||
        !sigRes.data?.apiKey ||
        !sigRes.data?.signature ||
        !sigRes.data?.allowed_formats ||
        !sigRes.data?.transformation
      ) {
        setUploadNotice({
          type: 'error',
          text: sigRes.error || 'Gagal mendapatkan tanda tangan unggah Cloudinary.',
        });
        return;
      }

      const uploaded = await uploadFileToCloudinary({
        cloudName: sigRes.data.cloudName,
        apiKey: sigRes.data.apiKey,
        timestamp: sigRes.data.timestamp,
        folder: sigRes.data.folder,
        allowedFormats: sigRes.data.allowed_formats,
        transformation: sigRes.data.transformation,
        signature: sigRes.data.signature,
        file,
        onProgress: (percent) => {
          if (mountedRef.current) {
            setUploadProgress(Math.max(10, percent));
          }
        },
      });
      if (!mountedRef.current) return;

      const masterUrl = String(uploaded.secure_url || '').trim();
      const urlError = validateImageUrlClient(masterUrl);
      if (urlError || !masterUrl) {
        setUploadNotice({
          type: 'error',
          text: urlError || 'URL gambar dari Cloudinary tidak valid.',
        });
        return;
      }

      setForm((prev) => ({ ...prev, image_url: masterUrl }));
      setUploadedMeta({
        width: Number(uploaded.width) || localDims.width,
        height: Number(uploaded.height) || localDims.height,
        bytes: Number(uploaded.bytes) || file.size,
        format: typeof uploaded.format === 'string' ? uploaded.format.toUpperCase() : '',
      });
      setPreviewFailed(false);
      setUploadProgress(100);
      if (typeof onMetricBadge === 'function') {
        onMetricBadge('Unggah gambar Cloudinary (0 Read / 0 Write D1)');
      }
      setUploadNotice({
        type: 'success',
        text: 'Gambar master berhasil diunggah ke Cloudinary (maks. 1600px, 0 Read/Write D1). Klik Simpan untuk menyimpan tautan ke D1.',
      });
    } catch (err) {
      if (!mountedRef.current) return;
      setUploadNotice({
        type: 'error',
        text: err?.message || 'Gagal mengunggah gambar ke Cloudinary.',
      });
    } finally {
      if (mountedRef.current) {
        setUploadingImage(false);
      }
    }
  }

  function handleClearImage() {
    setForm((prev) => ({ ...prev, image_url: '' }));
    setUploadNotice(null);
    setUploadProgress(0);
    setUploadedMeta(null);
    setPreviewFailed(false);
  }

  async function handleSaveForm(e) {
    e.preventDefault();
    if (saving) return;

    const trimmedTitle = form.title.trim();
    if (!trimmedTitle) {
      setFormNotice({ type: 'error', text: 'Judul konten wajib diisi.' });
      return;
    }

    const imageError = validateImageUrlClient(form.image_url);
    if (imageError) {
      setFormNotice({ type: 'error', text: imageError });
      return;
    }

    const normalizedSlug = toSlugPreview(form.slug, trimmedTitle);
    if (!normalizedSlug) {
      setFormNotice({
        type: 'error',
        text: 'Slug tidak valid. Gunakan huruf atau angka pada judul atau slug.',
      });
      return;
    }

    const normalizedTrack = form.track_code.trim();
    const trimmedSummary = form.summary.trim();
    const trimmedImageUrl = form.image_url.trim();

    // Mode Edit: Client-side diff (0 Write jika tidak ada perubahan!)
    if (editingItem) {
      const patch = {};
      if (form.content_type !== editingItem.content_type) {
        patch.content_type = form.content_type;
      }
      if ((normalizedTrack || null) !== (editingItem.track_code || null)) {
        patch.track_code = normalizedTrack || null;
      }
      if (trimmedTitle !== (editingItem.title || '').trim()) {
        patch.title = trimmedTitle;
      }
      if (normalizedSlug !== (editingItem.slug || '')) {
        patch.slug = normalizedSlug;
      }
      if (trimmedSummary !== (editingItem.summary || '').trim()) {
        patch.summary = trimmedSummary;
      }
      if (form.body !== (editingItem.body || '')) {
        patch.body = form.body;
      }
      if (trimmedImageUrl !== (editingItem.image_url || '').trim()) {
        patch.image_url = trimmedImageUrl;
      }
      if (form.status !== editingItem.status) {
        patch.status = form.status;
      }

      if (Object.keys(patch).length === 0) {
        if (typeof onMetricBadge === 'function') {
          onMetricBadge('Simpan draf (0 Write D1)');
        }
        setFormNotice({
          type: 'success',
          text: 'Tidak ada perubahan terdeteksi — permintaan dibatalkan (0 Write D1).',
        });
        return;
      }

      setSaving(true);
      setFormNotice(null);

      const res = await portalPatch(
        `/api/admin/contents/${encodeURIComponent(editingItem.id)}`,
        patch
      );
      if (!mountedRef.current) return;

      if (res.status === 401) {
        if (typeof onUnauthorized === 'function') onUnauthorized();
        return;
      }
      if (!res.ok || !res.data?.content) {
        setFormNotice({
          type: 'error',
          text: res.error || 'Gagal memperbarui draf konten.',
        });
        setSaving(false);
        return;
      }

      const updated = res.data.content;
      setContentsList((prev) => {
        if (!matchesActiveFilters(updated, typeFilter, statusFilter)) {
          return prev.filter((row) => row.id !== updated.id);
        }
        return prev.map((row) => (row.id === updated.id ? updated : row));
      });
      if (updated.content_type === 'testimoni' && updated.slug === GOOGLE_REVIEWS_SLUG) {
        setGoogleReviewsItem(updated);
        setGoogleReviewsUrlInput(
          isSafeHttpsUrl(updated.summary) ? updated.summary.trim() : GOOGLE_REVIEWS_URL
        );
      }

      if (typeof onMetricBadge === 'function') {
        onMetricBadge(`Perbarui konten (${res.d1Writes} Write D1)`);
      }
      resetForm();
      setFormNotice({
        type: 'success',
        text: `Konten "${updated.title}" berhasil diperbarui (${res.d1Writes} Write D1). Perubahan belum tayang sampai Anda menekan "Publikasikan ke Website".`,
      });
      setSaving(false);
      return;
    }

    // Mode Tambah Baru
    setSaving(true);
    setFormNotice(null);

    const res = await portalPost('/api/admin/contents', {
      content_type: form.content_type,
      track_code: normalizedTrack,
      title: trimmedTitle,
      slug: form.slug.trim() ? normalizedSlug : '',
      summary: trimmedSummary,
      body: form.body,
      image_url: trimmedImageUrl,
      status: form.status,
    });
    if (!mountedRef.current) return;

    if (res.status === 401) {
      if (typeof onUnauthorized === 'function') onUnauthorized();
      return;
    }
    if (!res.ok || !res.data?.content) {
      setFormNotice({
        type: 'error',
        text: res.error || 'Gagal menambahkan draf konten baru.',
      });
      setSaving(false);
      return;
    }

    const created = res.data.content;
    if (page === 1 && matchesActiveFilters(created, typeFilter, statusFilter)) {
      setContentsList((prev) => [created, ...prev].slice(0, PAGE_LIMIT));
    }

    if (typeof onMetricBadge === 'function') {
      onMetricBadge(`Tambah konten (${res.d1Writes} Write D1)`);
    }
    setForm((prev) => ({
      ...DEFAULT_FORM,
      content_type: prev.content_type,
    }));
    setUploadedMeta(null);
    setUploadNotice(null);
    setUploadProgress(0);
    setPreviewFailed(false);
    setFormNotice({
      type: 'success',
      text: `Konten "${created.title}" disimpan sebagai ${created.status} (${res.d1Writes} Write D1). Klik "Publikasikan ke Website" jika siap tayang.`,
    });
    setSaving(false);
  }

  async function handleToggleStatus(item) {
    if (rowBusyId) return;
    const nextStatus = item.status === 'terbit' ? 'draf' : 'terbit';
    setRowBusyId(item.id);
    setFormNotice(null);

    const res = await portalPatch(`/api/admin/contents/${encodeURIComponent(item.id)}`, {
      status: nextStatus,
    });
    if (!mountedRef.current) return;

    if (res.status === 401) {
      if (typeof onUnauthorized === 'function') onUnauthorized();
      return;
    }
    if (!res.ok || !res.data?.content) {
      setListError(res.error || 'Gagal mengubah status konten.');
      setRowBusyId('');
      return;
    }

    const updated = res.data.content;
    setContentsList((prev) => {
      if (!matchesActiveFilters(updated, typeFilter, statusFilter)) {
        return prev.filter((row) => row.id !== updated.id);
      }
      return prev.map((row) => (row.id === updated.id ? updated : row));
    });
    if (editingItem?.id === updated.id) {
      setEditingItem(updated);
      setForm((prev) => ({ ...prev, status: updated.status }));
    }
    if (typeof onMetricBadge === 'function') {
      onMetricBadge(`Ubah status (${res.d1Writes} Write D1)`);
    }
    setFormNotice({
      type: 'success',
      text: `Status "${updated.title}" diubah menjadi ${updated.status} (${res.d1Writes} Write D1). Tekan "Publikasikan ke Website" untuk menyegarkan Edge Cache publik.`,
    });
    setRowBusyId('');
  }

  async function handleDelete(item) {
    if (rowBusyId) return;
    const confirmed = window.confirm(
      `Hapus konten "${item.title}" dari daftar konten? Tindakan ini tidak dapat dibatalkan.`
    );
    if (!confirmed) return;

    setRowBusyId(item.id);
    setListError('');
    setFormNotice(null);

    const res = await portalDelete(`/api/admin/contents/${encodeURIComponent(item.id)}`);
    if (!mountedRef.current) return;

    if (res.status === 401) {
      if (typeof onUnauthorized === 'function') onUnauthorized();
      return;
    }
    if (!res.ok) {
      setListError(res.error || 'Gagal menghapus konten.');
      setRowBusyId('');
      return;
    }

    setContentsList((prev) => prev.filter((row) => row.id !== item.id));
    if (googleReviewsItem?.id === item.id) {
      setGoogleReviewsItem(null);
      setGoogleReviewsUrlInput(GOOGLE_REVIEWS_URL);
    }
    if (editingItem?.id === item.id) {
      resetForm();
    }
    if (typeof onMetricBadge === 'function') {
      onMetricBadge(`Hapus konten (${res.d1Writes} Write D1)`);
    }
    setFormNotice({
      type: 'success',
      text: `Konten "${item.title}" berhasil dihapus (${res.d1Writes} Write D1).`,
    });
    setRowBusyId('');
  }

  const slugPreview = toSlugPreview(form.slug, form.title);
  const fieldGuide = getFieldGuide(form.content_type);
  const activeImagePreset = resolveImagePreset({ contentType: form.content_type });
  const trimmedImageUrl = form.image_url.trim();
  const canPreviewImage =
    trimmedImageUrl.length > 0 && validateImageUrlClient(trimmedImageUrl) === null;
  const formPublishUrl = getPublicContentUrl({
    content_type: form.content_type,
    slug: slugPreview,
    track_code: form.track_code,
  });

  return (
    <div className="space-y-6">
      {/* Banner Publikasi Terkontrol */}
      <section className="bg-navy-primary text-white rounded-2xl p-5 sm:p-6 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-white/15 text-white text-xs font-bold">
                Versi Publikasi Global: v{publishVersion}
              </span>
              <span className="text-xs text-white/75">Edge Cache Terkontrol</span>
            </div>
            <h2 className="font-display font-bold text-lg text-white">
              Publikasi &amp; Pesan Pemasaran Website
            </h2>
            <p className="text-xs sm:text-sm text-white/85 max-w-2xl">
              Perubahan draf harga, promo, testimoni, dan mitra tidak menyentuh website publik.
              Klik tombol publikasi untuk menyegarkan Edge Cache publik (0 Read D1 bagi pengunjung).
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleCopyMarketingSummary}
              className="bg-white/10 hover:bg-white/20 border border-white/25 text-white font-semibold text-xs sm:text-sm px-4 py-3 rounded-xl transition text-center"
            >
              Salin Ringkasan .agents/product-marketing.md
            </button>
            <button
              type="button"
              onClick={handlePublishWebsite}
              disabled={publishing}
              className="bg-cta-terracotta hover:bg-cta-terracottaDark disabled:opacity-60 text-white font-display font-bold text-sm px-5 py-3 rounded-xl shadow-md transition"
            >
              {publishing ? 'Mempublikasikan...' : 'Publikasikan ke Website'}
            </button>
          </div>
        </div>

        {publishNotice && (
          <div
            role="status"
            className={`mt-4 rounded-xl px-4 py-2.5 text-xs sm:text-sm border ${
              publishNotice.type === 'success'
                ? 'bg-white text-status-green border-white/40'
                : 'bg-cta-terracottaSoft text-cta-terracottaDark border-cta-terracotta/40'
            }`}
          >
            {publishNotice.text}
          </div>
        )}

        {copyNotice && (
          <div
            role="status"
            className={`mt-3 rounded-xl px-4 py-2.5 text-xs sm:text-sm border ${
              copyNotice.type === 'success'
                ? 'bg-white text-navy-primary border-white/40'
                : 'bg-cta-terracottaSoft text-cta-terracottaDark border-cta-terracotta/40'
            }`}
          >
            {copyNotice.text}
          </div>
        )}
      </section>

      {/* Pengumuman & Panduan Rutin Admin (SEO & Publikasi) */}
      <section
        aria-label="Pengumuman kebiasaan mingguan admin"
        className="bg-cta-honeySoft/70 border border-cta-honey/40 rounded-2xl p-5 sm:p-6 shadow-sm"
      >
        <div className="flex flex-wrap items-center gap-2 mb-2">
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-white/90 border border-cta-honey/40 text-amber-900 text-[11px] font-semibold uppercase tracking-wider">
            Pengumuman Admin
          </span>
        </div>
        <h2 className="font-display font-bold text-navy-primary text-base sm:text-lg mb-3">
          Kebiasaan Mingguan 15 Menit agar Peringkat Terus Naik
        </h2>
        <div className="space-y-2.5 text-xs sm:text-sm text-slate-700 leading-relaxed">
          <p>
            <strong className="text-navy-primary">Setiap ada promo/jadwal baru:</strong> Terbitkan
            di Konten Publik Admin → klik <strong>Publikasikan ke Website</strong> → lakukan{' '}
            <em>Request Indexing</em> di Google Search Console untuk URL yang diperbarui, lalu salin
            ringkasannya ke Google Business Profile.
          </p>
          <p>
            <strong className="text-navy-primary">Setiap 2 minggu:</strong> Terbitkan 1 artikel
            tanya-jawab praktis di <code className="font-mono text-navy-primary">/blog</code> lewat
            Panel Admin yang menjawab pertanyaan nyata warga/sekolah di Ngawi.
          </p>
          <p>
            <strong className="text-navy-primary">Sebulan sekali:</strong> Cek menu Performa
            (Performance) di Google Search Console untuk melihat kueri apa saja yang mulai
            memunculkan impresi di Google, lalu perkuat judul dan paragraf pembuka halaman Anda
            memakai kata kunci yang benar-benar dicari pengguna tersebut.
          </p>
        </div>
      </section>

      {/* Pintasan Terstruktur: Pesan Pemasaran Dinamis */}
      <section className="bg-warm-canvas border border-warm-border rounded-2xl p-5 sm:p-6">
        <div className="mb-4">
          <h2 className="font-display font-bold text-navy-primary text-base sm:text-lg">
            Pesan Pemasaran Dinamis (Tanpa Ubah Kode)
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Pilih salah satu blok pemasaran di bawah untuk langsung membuka formulir terpandu atau memfilter daftar.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {MARKETING_PRESETS.map((preset) => (
            <div
              key={preset.id}
              className="bg-white border border-warm-border rounded-xl p-4 flex flex-col justify-between gap-3"
            >
              <div>
                <h3 className="font-display font-bold text-navy-primary text-sm">
                  {preset.title}
                </h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">{preset.desc}</p>

                {preset.id === 'testimoni' && (
                  <form
                    onSubmit={handleSaveGoogleReviewsUrl}
                    className="mt-3 pt-3 border-t border-warm-border space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="google-reviews-url-input"
                        className="text-[11px] font-semibold text-navy-primary"
                      >
                        Tautan Google Bisnis (Lihat Semua Testimoni)
                      </label>
                      {isSafeHttpsUrl(googleReviewsUrlInput) && (
                        <a
                          href={googleReviewsUrlInput.trim()}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[11px] font-semibold text-cta-terracotta hover:underline shrink-0"
                        >
                          Uji ↗
                        </a>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <input
                        id="google-reviews-url-input"
                        type="text"
                        inputMode="url"
                        maxLength={1000}
                        value={googleReviewsUrlInput}
                        onChange={(e) => {
                          setGoogleReviewsUrlInput(e.target.value);
                          setGoogleReviewsNotice(null);
                        }}
                        placeholder={GOOGLE_REVIEWS_URL}
                        className="min-w-0 flex-1 rounded-lg border border-warm-border bg-warm-canvas px-2.5 py-1.5 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-navy-primary"
                      />
                      <button
                        type="submit"
                        disabled={savingGoogleReviews}
                        className="shrink-0 px-2.5 py-1.5 rounded-lg bg-cta-terracotta hover:bg-cta-terracottaDark disabled:opacity-60 text-white text-xs font-semibold transition"
                      >
                        {savingGoogleReviews ? '...' : 'Simpan'}
                      </button>
                    </div>
                    {googleReviewsNotice && (
                      <p
                        role="status"
                        className={`text-[11px] leading-snug ${
                          googleReviewsNotice.type === 'success'
                            ? 'text-status-green'
                            : 'text-cta-terracottaDark'
                        }`}
                      >
                        {googleReviewsNotice.text}
                      </p>
                    )}
                  </form>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-warm-border">
                <button
                  type="button"
                  onClick={() =>
                    handleSelectMarketingPreset(preset.defaultType, preset.defaultTrack)
                  }
                  className="px-3 py-1.5 rounded-lg bg-navy-primary hover:bg-navy-dark text-white text-xs font-semibold transition"
                >
                  + {CONTENT_TYPE_LABELS[preset.defaultType]}
                </button>
                {preset.secondaryType && (
                  <button
                    type="button"
                    onClick={() =>
                      handleSelectMarketingPreset(preset.secondaryType, preset.defaultTrack)
                    }
                    className="px-3 py-1.5 rounded-lg border border-warm-border bg-warm-canvas hover:bg-warm-alt text-navy-primary text-xs font-semibold transition"
                  >
                    + {CONTENT_TYPE_LABELS[preset.secondaryType]}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setTypeFilter(preset.defaultType);
                    loadContents({
                      type: preset.defaultType,
                      status: statusFilter,
                      targetPage: 1,
                    });
                  }}
                  className="text-xs font-semibold text-cta-terracotta hover:underline ml-auto"
                >
                  Filter
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Form Tambah / Edit Konten */}
      <section
        ref={formRef}
        className="bg-white border border-warm-border rounded-2xl p-5 sm:p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h2 className="font-display font-bold text-navy-primary text-lg">
              {editingItem ? `Edit Konten: ${editingItem.title}` : 'Tambah Konten Publik (Draf)'}
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              {editingItem
                ? 'Hanya kolom yang berubah akan dikirim ke server (client-side diff, 0 Write jika tidak ada perubahan).'
                : 'Default tersimpan sebagai draf. Gambar memakai tautan statis, tanpa unggah biner ke D1.'}
            </p>
          </div>
          {editingItem && (
            <button
              type="button"
              onClick={resetForm}
              className="px-3.5 py-1.5 rounded-xl border border-warm-border bg-warm-canvas hover:bg-warm-alt text-slate-700 text-xs font-semibold transition"
            >
              Batal Edit
            </button>
          )}
        </div>

        <form onSubmit={handleSaveForm} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label
                htmlFor="content-type"
                className="block text-xs font-semibold text-navy-primary mb-1"
              >
                Kategori Konten *
              </label>
              <select
                id="content-type"
                value={form.content_type}
                onChange={(e) => setForm((p) => ({ ...p, content_type: e.target.value }))}
                className="w-full rounded-xl border border-warm-border bg-warm-canvas px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-navy-primary"
              >
                {CONTENT_TYPES.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="content-track"
                className="block text-xs font-semibold text-navy-primary mb-1"
              >
                Jalur Program
              </label>
              <select
                id="content-track"
                value={form.track_code}
                onChange={(e) => setForm((p) => ({ ...p, track_code: e.target.value }))}
                className="w-full rounded-xl border border-warm-border bg-warm-canvas px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-navy-primary"
              >
                {TRACK_OPTIONS.map((opt) => (
                  <option key={opt.value || 'umum'} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="content-status"
                className="block text-xs font-semibold text-navy-primary mb-1"
              >
                Status
              </label>
              <select
                id="content-status"
                value={form.status}
                onChange={(e) => setForm((p) => ({ ...p, status: e.target.value }))}
                className="w-full rounded-xl border border-warm-border bg-warm-canvas px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-navy-primary"
              >
                <option value="draf">Draf (belum tayang)</option>
                <option value="terbit">Terbit (siap dipublikasikan)</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="content-title"
                className="block text-xs font-semibold text-navy-primary mb-1"
              >
                {fieldGuide.titleLabel}
              </label>
              <input
                id="content-title"
                type="text"
                required
                maxLength={200}
                value={form.title}
                onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                placeholder={fieldGuide.titlePlaceholder}
                className="w-full rounded-xl border border-warm-border bg-warm-canvas px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-navy-primary"
              />
            </div>

            <div>
              <label
                htmlFor="content-slug"
                className="block text-xs font-semibold text-navy-primary mb-1"
              >
                Slug (opsional, otomatis kebab-case)
              </label>
              <input
                id="content-slug"
                type="text"
                maxLength={120}
                value={form.slug}
                onChange={(e) => setForm((p) => ({ ...p, slug: e.target.value }))}
                placeholder={slugPreview || 'otomatis-dari-judul'}
                className="w-full rounded-xl border border-warm-border bg-warm-canvas px-3.5 py-2.5 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-navy-primary"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-3 rounded-xl border border-warm-border bg-warm-canvas/70 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="min-w-0">
                <span className="font-semibold text-navy-primary">Link Publikasi: </span>
                <span className="font-mono text-slate-700 break-all">{formPublishUrl}</span>
              </div>
              <a
                href={formPublishUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="shrink-0 font-semibold text-cta-terracotta hover:underline"
              >
                Buka Halaman ↗
              </a>
            </div>

            <div className="sm:col-span-2 lg:col-span-3">
              <label
                htmlFor="content-image-url"
                className="block text-xs font-semibold text-navy-primary mb-1"
              >
                Tautan Gambar Statis (opsional)
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  id="content-image-url"
                  type="text"
                  maxLength={500}
                  value={form.image_url}
                  onChange={(e) => {
                    setForm((p) => ({ ...p, image_url: e.target.value }));
                    setUploadedMeta(null);
                    setPreviewFailed(false);
                  }}
                  placeholder="/images/artikel.webp atau https://res.cloudinary.com/..."
                  className="flex-1 rounded-xl border border-warm-border bg-warm-canvas px-3.5 py-2.5 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-navy-primary"
                />
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/avif"
                  onChange={handleImageFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={uploadingImage || saving}
                  onClick={() => fileInputRef.current?.click()}
                  className="shrink-0 px-4 py-2.5 rounded-xl border border-navy-primary/25 bg-navy-soft hover:bg-navy-primary hover:text-white disabled:opacity-60 text-navy-primary text-xs sm:text-sm font-semibold transition"
                >
                  {uploadingImage ? `Mengunggah (${uploadProgress}%)...` : 'Unggah Gambar'}
                </button>
              </div>
              <p className="text-[11px] text-slate-500 mt-1">
                Unggah langsung ke Cloudinary (JPG/PNG/WebP/AVIF, maks. 5 MB, 0 Read/Write D1) atau
                tempel tautan manual (<span className="font-mono">/images/...</span> atau{' '}
                <span className="font-mono">https://...</span>).
              </p>

              {uploadingImage && (
                <div className="mt-2 space-y-1" role="status" aria-live="polite">
                  <div className="flex items-center justify-between text-[11px] font-medium text-navy-primary">
                    <span>Mengunggah gambar langsung ke Cloudinary...</span>
                    <span>{uploadProgress}%</span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-warm-alt overflow-hidden">
                    <div
                      className="h-full bg-navy-primary transition-all duration-150"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                </div>
              )}

              {uploadNotice && (
                <div
                  role="status"
                  className={`mt-2 rounded-xl px-3.5 py-2 text-xs border ${
                    uploadNotice.type === 'success'
                      ? 'bg-status-greenSoft text-status-green border-status-green/30'
                      : 'bg-cta-terracottaSoft text-cta-terracottaDark border-cta-terracotta/30'
                  }`}
                >
                  {uploadNotice.text}
                </div>
              )}

              {trimmedImageUrl.length > 0 && (
                <div className="mt-2.5 flex flex-col sm:flex-row sm:items-start gap-3.5 rounded-xl border border-warm-border bg-warm-canvas/60 p-3">
                  <div
                    className={`shrink-0 ${
                      activeImagePreset.ratio === '1:1' ? 'w-28 sm:w-32' : 'w-full sm:w-56'
                    }`}
                  >
                    {canPreviewImage && !previewFailed ? (
                      <ResponsiveImage
                        src={trimmedImageUrl}
                        alt="Pratinjau gambar konten"
                        contentType={form.content_type}
                        defaultWidth={480}
                        sizes="(max-width: 640px) 100vw, 240px"
                        onError={() => setPreviewFailed(true)}
                        className="rounded-lg border border-warm-border"
                      />
                    ) : (
                      <div
                        className={`w-full ${activeImagePreset.containerClass} rounded-lg border border-warm-border bg-white flex items-center justify-center text-[11px] text-slate-500 text-center px-2`}
                      >
                        Pratinjau tidak tersedia
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-navy-soft text-navy-primary text-[11px] font-semibold">
                        {activeImagePreset.previewBadge}
                      </span>
                      {uploadedMeta && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-white border border-warm-border text-slate-600 text-[11px] font-medium">
                          {uploadedMeta.width} × {uploadedMeta.height} px
                          {uploadedMeta.bytes ? ` • ${formatFileSize(uploadedMeta.bytes)}` : ''}
                          {uploadedMeta.format ? ` • ${uploadedMeta.format}` : ''}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] font-mono text-slate-600 break-all line-clamp-2">
                      {trimmedImageUrl}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Rasio pratinjau mengikuti Kategori Konten ({CONTENT_TYPE_LABELS[form.content_type] || form.content_type}).
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={uploadingImage || saving}
                    onClick={handleClearImage}
                    className="px-3 py-1.5 rounded-lg border border-cta-terracotta/30 bg-cta-terracottaSoft hover:bg-cta-terracotta hover:text-white disabled:opacity-50 text-cta-terracottaDark text-xs font-semibold transition shrink-0 self-start"
                  >
                    Hapus Gambar
                  </button>
                </div>
              )}
            </div>

            <div className="sm:col-span-2 lg:col-span-3">
              <label
                htmlFor="content-summary"
                className="block text-xs font-semibold text-navy-primary mb-1"
              >
                {fieldGuide.summaryLabel}
              </label>
              <textarea
                id="content-summary"
                rows={2}
                maxLength={1000}
                value={form.summary}
                onChange={(e) => setForm((p) => ({ ...p, summary: e.target.value }))}
                placeholder={fieldGuide.summaryPlaceholder}
                className="w-full rounded-xl border border-warm-border bg-warm-canvas px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-navy-primary"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-3">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                <label
                  htmlFor="content-body"
                  className="block text-xs font-semibold text-navy-primary"
                >
                  {fieldGuide.bodyLabel}
                </label>
                <div
                  role="tablist"
                  aria-label="Mode editor konten"
                  className="inline-flex rounded-lg border border-warm-border bg-warm-canvas p-0.5 text-xs"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={bodyTab === 'edit'}
                    onClick={() => setBodyTab('edit')}
                    className={`px-2.5 py-1 rounded-md font-semibold transition ${
                      bodyTab === 'edit'
                        ? 'bg-navy-primary text-white shadow-sm'
                        : 'text-slate-600 hover:text-navy-primary'
                    }`}
                  >
                    Edit (Markdown)
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={bodyTab === 'preview'}
                    onClick={() => setBodyTab('preview')}
                    className={`px-2.5 py-1 rounded-md font-semibold transition ${
                      bodyTab === 'preview'
                        ? 'bg-navy-primary text-white shadow-sm'
                        : 'text-slate-600 hover:text-navy-primary'
                    }`}
                  >
                    Pratinjau
                  </button>
                </div>
              </div>

              <p className="text-[11px] text-slate-500 mb-2">
                Sintaks Markdown:{' '}
                <code className="font-mono bg-warm-alt px-1 rounded text-navy-primary">## Sub-judul</code>,{' '}
                <code className="font-mono bg-warm-alt px-1 rounded text-navy-primary">**tebal**</code>,{' '}
                <code className="font-mono bg-warm-alt px-1 rounded text-navy-primary">- poin</code>,{' '}
                <code className="font-mono bg-warm-alt px-1 rounded text-navy-primary">1. urutan</code>{' '}
                (pratinjau lokal di browser, 0 API call).
              </p>

              {bodyTab === 'edit' ? (
                <textarea
                  id="content-body"
                  rows={6}
                  maxLength={50000}
                  value={form.body}
                  onChange={(e) => setForm((p) => ({ ...p, body: e.target.value }))}
                  placeholder={fieldGuide.bodyPlaceholder}
                  className="w-full rounded-xl border border-warm-border bg-warm-canvas px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-navy-primary"
                />
              ) : (
                <div
                  aria-label="Pratinjau Markdown"
                  className="w-full rounded-xl border border-warm-border bg-white px-4 py-4 min-h-[164px] text-sm"
                >
                  {form.body.trim() ? (
                    <MarkdownRenderer content={form.body} />
                  ) : (
                    <p className="text-xs text-slate-400 italic">
                      Belum ada isi konten untuk dipratinjau. Tulis teks Markdown pada tab Edit (Markdown).
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={saving || uploadingImage}
              className="bg-navy-primary hover:bg-navy-dark disabled:opacity-60 text-white text-sm font-semibold px-5 py-2.5 rounded-xl transition"
            >
              {saving
                ? 'Menyimpan...'
                : editingItem
                  ? 'Simpan Perubahan (Patch)'
                  : 'Simpan Draf Konten'}
            </button>
            {editingItem && (
              <button
                type="button"
                onClick={resetForm}
                disabled={saving}
                className="px-4 py-2.5 rounded-xl border border-warm-border bg-warm-canvas hover:bg-warm-alt text-sm font-semibold text-slate-700 transition"
              >
                Batal
              </button>
            )}
          </div>
        </form>

        {formNotice && (
          <div
            role="status"
            className={`mt-4 rounded-xl px-4 py-2.5 text-xs sm:text-sm border ${
              formNotice.type === 'success'
                ? 'bg-status-greenSoft text-status-green border-status-green/30'
                : 'bg-cta-terracottaSoft text-cta-terracottaDark border-cta-terracotta/30'
            }`}
          >
            {formNotice.text}
          </div>
        )}
      </section>

      {/* Daftar Konten Publik */}
      <section className="bg-white border border-warm-border rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h2 className="font-display font-bold text-navy-primary text-lg">
              Daftar Konten Publik
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Maksimal {PAGE_LIMIT} baris per halaman. Aksi simpan, ubah status, dan hapus tidak otomatis
              mempublikasikan ke website.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter kategori konten"
              value={typeFilter}
              onChange={(e) => {
                const nextType = e.target.value;
                setTypeFilter(nextType);
                loadContents({ type: nextType, status: statusFilter, targetPage: 1 });
              }}
              className="rounded-xl border border-warm-border bg-warm-canvas px-3 py-1.5 text-xs sm:text-sm font-medium text-navy-primary focus:outline-none focus:ring-2 focus:ring-navy-primary"
            >
              <option value="">Semua Kategori</option>
              {CONTENT_TYPES.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            <div className="flex items-center gap-1">
              {[
                { value: '', label: 'Semua' },
                { value: 'draf', label: 'Draf' },
                { value: 'terbit', label: 'Terbit' },
              ].map((opt) => (
                <button
                  key={opt.value || 'all'}
                  type="button"
                  onClick={() => {
                    setStatusFilter(opt.value);
                    loadContents({ type: typeFilter, status: opt.value, targetPage: 1 });
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                    statusFilter === opt.value
                      ? 'bg-navy-primary text-white'
                      : 'bg-warm-canvas border border-warm-border text-navy-primary hover:bg-warm-alt'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {listError && (
          <div
            role="alert"
            className="rounded-xl bg-cta-terracottaSoft border border-cta-terracotta/30 px-4 py-2.5 text-sm text-cta-terracottaDark"
          >
            {listError}
          </div>
        )}

        <div className="overflow-x-auto border border-warm-border rounded-xl">
          <table className="min-w-full divide-y divide-warm-border text-sm">
            <thead className="bg-warm-alt text-navy-primary">
              <tr>
                <th className="px-4 py-3 text-left font-semibold">Judul & Slug</th>
                <th className="px-4 py-3 text-left font-semibold">Kategori</th>
                <th className="px-4 py-3 text-left font-semibold">Status</th>
                <th className="px-4 py-3 text-left font-semibold">Diperbarui</th>
                <th className="px-4 py-3 text-right font-semibold">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-warm-border bg-white">
              {loadingList && contentsList.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                    Memuat daftar konten...
                  </td>
                </tr>
              ) : contentsList.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                    Belum ada konten pada filter ini.
                  </td>
                </tr>
              ) : (
                contentsList.map((item) => {
                  const isBusy = rowBusyId === item.id;
                  const itemPublicUrl = getPublicContentUrl(item);
                  return (
                    <tr key={item.id} className="hover:bg-warm-canvas/70">
                      <td className="px-4 py-3 max-w-xs">
                        <div className="font-semibold text-navy-primary truncate">
                          {item.title}
                        </div>
                        <div className="font-mono text-[11px] text-slate-500 truncate">
                          {item.slug}
                        </div>
                        <a
                          href={itemPublicUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={`inline-flex items-center gap-1 mt-0.5 text-[11px] font-mono truncate max-w-full hover:underline ${
                            item.status === 'terbit'
                              ? 'text-cta-terracotta font-semibold'
                              : 'text-slate-400'
                          }`}
                          title={
                            item.status === 'terbit'
                              ? `Buka halaman publikasi: ${itemPublicUrl}`
                              : `Tujuan publikasi setelah diterbitkan: ${itemPublicUrl}`
                          }
                        >
                          <span className="truncate">{itemPublicUrl}</span>
                          <span aria-hidden="true">↗</span>
                        </a>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className="px-2.5 py-0.5 rounded-full bg-navy-soft text-navy-primary text-xs font-semibold">
                          {CONTENT_TYPE_LABELS[item.content_type] || item.content_type}
                        </span>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-xs font-semibold capitalize ${
                            item.status === 'terbit'
                              ? 'bg-status-greenSoft text-status-green'
                              : 'bg-cta-honeySoft text-cta-terracottaDark border border-cta-honey/40'
                          }`}
                        >
                          {item.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">
                        {formatDateId(item.updated_at)}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleStartEdit(item)}
                            className="px-2.5 py-1 rounded-lg border border-warm-border bg-warm-canvas hover:bg-warm-alt text-navy-primary text-xs font-semibold transition disabled:opacity-50"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleToggleStatus(item)}
                            className="px-2.5 py-1 rounded-lg border border-warm-border bg-white hover:bg-warm-alt text-slate-700 text-xs font-semibold transition disabled:opacity-50"
                          >
                            {item.status === 'terbit' ? 'Jadikan Draf' : 'Tandai Terbit'}
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleDelete(item)}
                            className="px-2.5 py-1 rounded-lg border border-cta-terracotta/30 bg-cta-terracottaSoft hover:bg-cta-terracotta hover:text-white text-cta-terracottaDark text-xs font-semibold transition disabled:opacity-50"
                          >
                            Hapus
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between text-xs sm:text-sm text-slate-600">
          <span>
            Halaman <strong>{page}</strong> (maks. {PAGE_LIMIT} baris/halaman)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1 || loadingList}
              onClick={() =>
                loadContents({
                  type: typeFilter,
                  status: statusFilter,
                  targetPage: Math.max(1, page - 1),
                })
              }
              className="px-3.5 py-1.5 rounded-xl border border-warm-border bg-warm-canvas hover:bg-warm-alt disabled:opacity-50 font-semibold text-navy-primary transition"
            >
              Sebelumnya
            </button>
            <button
              type="button"
              disabled={contentsList.length < PAGE_LIMIT || loadingList}
              onClick={() =>
                loadContents({
                  type: typeFilter,
                  status: statusFilter,
                  targetPage: page + 1,
                })
              }
              className="px-3.5 py-1.5 rounded-xl border border-warm-border bg-warm-canvas hover:bg-warm-alt disabled:opacity-50 font-semibold text-navy-primary transition"
            >
              Berikutnya
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
