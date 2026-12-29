import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import PortalLayout from '../../components/PortalLayout';
import ResponsiveImage from '../../components/ResponsiveImage';
import { isCloudinaryUploadUrl } from '../../lib/cloudinaryImage';
import { portalGet, portalPatch, portalPost } from '../../lib/portalApi';
import {
  clearAllPortalCaches,
  updatePortalSessionMeta,
} from '../../lib/portalStorage';
import { ROLE_HOME_MAP } from '../../lib/syncEngine';

const ALLOWED_AVATAR_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
]);
const MAX_AVATAR_BYTES = 2 * 1024 * 1024; // 2 MB

const SECRET_QUESTION_SUGGESTIONS = [
  'Apa nama sekolah dasar pertama Anda?',
  'Siapa nama panggilan masa kecil Anda?',
  'Apa makanan favorit keluarga Anda?',
  'Di kota mana orang tua Anda lahir?',
];

function BackIcon() {
  return (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={1.9} viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 19.5 3 12m0 0 7.5-7.5M3 12h18" />
    </svg>
  );
}

function ShieldUserIcon() {
  return (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={1.9} viewBox="0 0 24 24">
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M15.75 6a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0ZM4.501 20.118a7.5 7.5 0 0 1 14.998 0A17.933 17.933 0 0 1 12 21.75c-2.676 0-5.216-.584-7.499-1.632Z"
      />
    </svg>
  );
}

async function verifyDecodableAvatar(file) {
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
      // Fallback ke Image() bila createImageBitmap tidak mendukung format tertentu.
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
        reject(new Error('File gambar tidak valid atau gagal dibaca.'));
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(
        new Error(
          'File rusak atau bukan gambar yang valid. Gunakan JPG, PNG, WebP, atau AVIF.'
        )
      );
    };
    img.src = objectUrl;
  });
}

function uploadAvatarToCloudinary({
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

    if (xhr.upload && typeof onProgress === 'function') {
      xhr.upload.onprogress = (evt) => {
        if (evt.lengthComputable && evt.total > 0) {
          const pct = Math.min(99, Math.round((evt.loaded / evt.total) * 100));
          onProgress(pct);
        }
      };
    }

    xhr.onload = () => {
      let parsed = null;
      try {
        parsed = JSON.parse(xhr.responseText || '{}');
      } catch {
        parsed = null;
      }
      if (xhr.status >= 200 && xhr.status < 300 && parsed?.secure_url) {
        resolve(parsed);
      } else {
        reject(
          new Error(
            parsed?.error?.message ||
              `Unggah foto ke Cloudinary gagal (HTTP ${xhr.status}).`
          )
        );
      }
    };

    xhr.onerror = () => {
      reject(new Error('Koneksi ke Cloudinary terputus saat mengunggah foto.'));
    };

    xhr.send(formData);
  });
}

export default function ProfileSecurityPage({
  user,
  onUserUpdated,
  onLogoutComplete,
}) {
  const navigate = useNavigate();
  const mountedRef = useRef(true);
  const fileInputRef = useRef(null);
  const onUserUpdatedRef = useRef(onUserUpdated);
  const onLogoutCompleteRef = useRef(onLogoutComplete);
  const userRef = useRef(user);

  useEffect(() => {
    onUserUpdatedRef.current = onUserUpdated;
    onLogoutCompleteRef.current = onLogoutComplete;
    userRef.current = user;
  }, [onUserUpdated, onLogoutComplete, user]);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [d1Badge, setD1Badge] = useState('Memuat profil...');

  // Snapshot profil terakhir dari server (untuk client-side diff -> 0 Write bila tidak berubah)
  const [savedProfile, setSavedProfile] = useState(null);

  // Bagian 1: Data Profil & Foto
  const [displayName, setDisplayName] = useState(user?.display_name || '');
  const [whatsapp, setWhatsapp] = useState('');
  const [address, setAddress] = useState('');
  const [avatarUrl, setAvatarUrl] = useState(user?.avatar_url || '');
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [avatarNotice, setAvatarNotice] = useState(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileNotice, setProfileNotice] = useState(null);

  // Bagian 2: Ganti Password
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordNotice, setPasswordNotice] = useState(null);

  // Bagian 3: Pertanyaan Rahasia
  const [hasSecretQuestion, setHasSecretQuestion] = useState(false);
  const [secretQuestion, setSecretQuestion] = useState('');
  const [secretAnswer, setSecretAnswer] = useState('');
  const [secretCurrentPassword, setSecretCurrentPassword] = useState('');
  const [savingSecret, setSavingSecret] = useState(false);
  const [secretNotice, setSecretNotice] = useState(null);

  const homePath = ROLE_HOME_MAP[user?.role] || '/login';

  const handleUnauthorized = useCallback(() => {
    clearAllPortalCaches();
    if (typeof onLogoutCompleteRef.current === 'function') {
      onLogoutCompleteRef.current();
    }
    navigate('/login', { replace: true });
  }, [navigate]);

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    const res = await portalGet('/api/profile');
    if (!mountedRef.current) return;

    if (res.status === 401) {
      handleUnauthorized();
      return;
    }

    if (!res.ok || !res.data?.profile) {
      setLoadError(res.error || 'Gagal memuat data profil Anda.');
      setLoading(false);
      setD1Badge('Gagal memuat profil');
      return;
    }

    const p = res.data.profile;
    setSavedProfile(p);
    setDisplayName(p.display_name || '');
    setWhatsapp(p.whatsapp || '');
    setAddress(p.address || '');
    setAvatarUrl(p.avatar_url || '');
    setHasSecretQuestion(Boolean(p.has_secret_question));
    setSecretQuestion(p.secret_question || '');
    setD1Badge(`Profil termuat (${res.d1Reads} Read D1)`);
    setLoading(false);

    const syncedMeta = updatePortalSessionMeta({
      display_name: p.display_name,
      avatar_url: p.avatar_url || '',
    });
    const prevUser = userRef.current;
    const metaChanged =
      syncedMeta &&
      (syncedMeta.display_name !== (prevUser?.display_name || '') ||
        (syncedMeta.avatar_url || '') !== (prevUser?.avatar_url || ''));
    if (metaChanged && typeof onUserUpdatedRef.current === 'function') {
      onUserUpdatedRef.current(syncedMeta);
    }
  }, [handleUnauthorized]);

  useEffect(() => {
    mountedRef.current = true;
    loadProfile();
    return () => {
      mountedRef.current = false;
    };
  }, [loadProfile]);

  // Client-side diff ketat: tombol Simpan nonaktif & 0 Write bila tidak ada perubahan
  const isProfileDirty = Boolean(
    savedProfile &&
      (displayName.trim() !== (savedProfile.display_name || '') ||
        whatsapp.trim() !== (savedProfile.whatsapp || '') ||
        address.trim() !== (savedProfile.address || '') ||
        avatarUrl.trim() !== (savedProfile.avatar_url || ''))
  );

  async function handleAvatarFileChange(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || uploadingAvatar) return;

    setAvatarNotice(null);

    if (!ALLOWED_AVATAR_MIME_TYPES.has(file.type)) {
      setAvatarNotice({
        type: 'error',
        text: 'Format file ditolak. Gunakan gambar JPG, PNG, WebP, atau AVIF.',
      });
      return;
    }

    if (file.size > MAX_AVATAR_BYTES) {
      setAvatarNotice({
        type: 'error',
        text: 'Ukuran foto profil maksimal 2 MB. Pilih atau kompres gambar terlebih dahulu.',
      });
      return;
    }

    setUploadingAvatar(true);
    setUploadProgress(5);

    try {
      await verifyDecodableAvatar(file);
      if (!mountedRef.current) return;

      const sigRes = await portalPost('/api/profile/avatar-signature', {});
      if (!mountedRef.current) return;

      if (sigRes.status === 401) {
        handleUnauthorized();
        return;
      }

      if (
        !sigRes.ok ||
        !sigRes.data?.cloudName ||
        !sigRes.data?.apiKey ||
        !sigRes.data?.signature
      ) {
        setAvatarNotice({
          type: 'error',
          text:
            sigRes.error ||
            'Layanan unggah foto Cloudinary belum tersedia. Hubungi Admin.',
        });
        return;
      }

      const uploaded = await uploadAvatarToCloudinary({
        cloudName: sigRes.data.cloudName,
        apiKey: sigRes.data.apiKey,
        timestamp: sigRes.data.timestamp,
        folder: sigRes.data.folder,
        allowedFormats: sigRes.data.allowed_formats,
        transformation: sigRes.data.transformation,
        signature: sigRes.data.signature,
        file,
        onProgress: (pct) => {
          if (mountedRef.current) setUploadProgress(Math.max(10, pct));
        },
      });
      if (!mountedRef.current) return;

      const secureUrl = String(uploaded.secure_url || '').trim();
      if (!isCloudinaryUploadUrl(secureUrl) || !secureUrl.startsWith('https://')) {
        setAvatarNotice({
          type: 'error',
          text: 'URL foto dari Cloudinary tidak valid.',
        });
        return;
      }

      setAvatarUrl(secureUrl);
      setUploadProgress(100);
      setAvatarNotice({
        type: 'success',
        text: 'Foto berhasil diunggah ke Cloudinary. Klik "Simpan Perubahan Profil" untuk menerapkan.',
      });
    } catch (err) {
      if (mountedRef.current) {
        setAvatarNotice({
          type: 'error',
          text: err?.message || 'Gagal mengunggah foto profil.',
        });
      }
    } finally {
      if (mountedRef.current) {
        setUploadingAvatar(false);
      }
    }
  }

  async function handleSaveProfile(e) {
    e.preventDefault();
    if (savingProfile || !isProfileDirty) return;

    const cleanName = displayName.trim();
    if (cleanName.length < 2) {
      setProfileNotice({
        type: 'error',
        text: 'Nama tampilan minimal 2 karakter.',
      });
      return;
    }

    setSavingProfile(true);
    setProfileNotice(null);

    const payload = {
      display_name: cleanName,
      whatsapp: whatsapp.trim(),
      address: address.trim(),
      avatar_url: avatarUrl.trim(),
    };

    const res = await portalPatch('/api/profile', payload);
    if (!mountedRef.current) return;

    if (res.status === 401) {
      handleUnauthorized();
      return;
    }

    if (!res.ok || !res.data?.profile) {
      setProfileNotice({
        type: 'error',
        text: res.error || 'Gagal menyimpan perubahan profil.',
      });
      setSavingProfile(false);
      return;
    }

    const updated = res.data.profile;
    setSavedProfile(updated);
    setDisplayName(updated.display_name || '');
    setWhatsapp(updated.whatsapp || '');
    setAddress(updated.address || '');
    setAvatarUrl(updated.avatar_url || '');
    setAvatarNotice(null);

    const nextUser = updatePortalSessionMeta({
      display_name: updated.display_name,
      avatar_url: updated.avatar_url || '',
    });
    if (nextUser && typeof onUserUpdated === 'function') {
      onUserUpdated(nextUser);
    }

    setD1Badge(`Tersimpan (${res.d1Writes} Write D1)`);
    setProfileNotice({
      type: 'success',
      text: 'Data profil Anda berhasil diperbarui.',
    });
    setSavingProfile(false);
  }

  async function handleChangePassword(e) {
    e.preventDefault();
    if (savingPassword) return;

    setPasswordNotice(null);

    if (!currentPassword) {
      setPasswordNotice({ type: 'error', text: 'Kata sandi saat ini wajib diisi.' });
      return;
    }
    if (newPassword.length < 8) {
      setPasswordNotice({
        type: 'error',
        text: 'Kata sandi baru minimal 8 karakter.',
      });
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPasswordNotice({
        type: 'error',
        text: 'Konfirmasi kata sandi baru tidak cocok.',
      });
      return;
    }
    if (newPassword === currentPassword) {
      setPasswordNotice({
        type: 'error',
        text: 'Kata sandi baru harus berbeda dari kata sandi saat ini.',
      });
      return;
    }

    setSavingPassword(true);
    const res = await portalPost('/api/profile/change-password', {
      current_password: currentPassword,
      new_password: newPassword,
    });
    if (!mountedRef.current) return;

    if (res.status === 401) {
      handleUnauthorized();
      return;
    }

    if (!res.ok) {
      setPasswordNotice({
        type: 'error',
        text: res.error || 'Gagal mengganti kata sandi.',
      });
      setSavingPassword(false);
      return;
    }

    setCurrentPassword('');
    setNewPassword('');
    setConfirmNewPassword('');
    setD1Badge(`Sandi diperbarui (${res.d1Writes} Write D1)`);
    setPasswordNotice({
      type: 'success',
      text: res.data?.message || 'Kata sandi berhasil diperbarui.',
    });
    setSavingPassword(false);
  }

  async function handleSaveSecretQuestion(e) {
    e.preventDefault();
    if (savingSecret) return;

    setSecretNotice(null);

    const cleanQ = secretQuestion.trim().replace(/\s+/g, ' ');
    const cleanA = secretAnswer.trim().replace(/\s+/g, ' ');

    if (cleanQ.length < 10 || cleanQ.length > 160) {
      setSecretNotice({
        type: 'error',
        text: 'Pertanyaan rahasia wajib diisi antara 10 hingga 160 karakter.',
      });
      return;
    }
    if (cleanA.length < 2) {
      setSecretNotice({
        type: 'error',
        text: 'Jawaban rahasia minimal 2 karakter.',
      });
      return;
    }
    if (!secretCurrentPassword) {
      setSecretNotice({
        type: 'error',
        text: 'Masukkan kata sandi saat ini untuk mengonfirmasi perubahan pertanyaan rahasia.',
      });
      return;
    }

    setSavingSecret(true);
    const res = await portalPost('/api/profile/secret-question', {
      current_password: secretCurrentPassword,
      secret_question: cleanQ,
      secret_answer: cleanA,
    });
    if (!mountedRef.current) return;

    if (res.status === 401) {
      handleUnauthorized();
      return;
    }

    if (!res.ok) {
      setSecretNotice({
        type: 'error',
        text: res.error || 'Gagal menyimpan pertanyaan rahasia.',
      });
      setSavingSecret(false);
      return;
    }

    setHasSecretQuestion(true);
    setSecretQuestion(res.data?.secret_question || cleanQ);
    setSecretAnswer('');
    setSecretCurrentPassword('');
    setD1Badge(`Pemulihan disimpan (${res.d1Writes} Write D1)`);
    setSecretNotice({
      type: 'success',
      text:
        res.data?.message ||
        'Pertanyaan rahasia berhasil disimpan secara terenkripsi satu arah.',
    });
    setSavingSecret(false);
  }

  const navItems = [
    {
      id: 'back',
      label: 'Kembali ke Dasbor',
      shortLabel: 'Dasbor',
      icon: <BackIcon />,
      to: homePath,
    },
    {
      id: 'profile',
      label: 'Profil & Keamanan',
      shortLabel: 'Profil',
      icon: <ShieldUserIcon />,
    },
  ];

  const initialChar = (displayName || user?.display_name || user?.login_id || 'P')
    .trim()
    .charAt(0)
    .toUpperCase();

  return (
    <PortalLayout
      user={user}
      title="Profil & Keamanan Akun"
      subtitle="Kelola identitas profil, foto avatar, kata sandi, dan pertanyaan pemulihan akun secara mandiri."
      navItems={navItems}
      activeTab="profile"
      syncBadgeText={d1Badge}
      onSyncClick={loadProfile}
      syncLabel="Muat Ulang"
      syncing={loading}
      onLogoutComplete={onLogoutComplete}
    >
      {loadError && (
        <div
          role="alert"
          className="mb-6 bg-cta-terracottaSoft border border-cta-terracotta/30 rounded-2xl p-4 text-sm text-cta-terracottaDark"
        >
          {loadError}
        </div>
      )}

      {loading && !savedProfile ? (
        <div className="bg-white border border-warm-border rounded-2xl p-8 text-center shadow-sm">
          <div className="w-8 h-8 rounded-full border-2 border-navy-soft border-t-navy-primary animate-spin mx-auto mb-3" />
          <div className="text-sm font-semibold text-navy-primary">
            Memuat data profil Anda...
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {/* BAGIAN 1: DATA PROFIL & FOTO */}
          <section className="bg-white border border-warm-border rounded-2xl p-5 sm:p-6 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-warm-border">
              <div>
                <h2 className="font-display font-bold text-navy-primary text-lg">
                  1. Data Profil &amp; Foto
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                  Perbarui nama tampilan, nomor WhatsApp, alamat, serta foto profil Anda.
                </p>
              </div>
              <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-navy-soft text-navy-primary">
                ID Login: {savedProfile?.login_id || user?.login_id}
              </span>
            </div>

            <form onSubmit={handleSaveProfile} className="mt-5 space-y-5">
              {/* Baris Foto Profil */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-4 p-4 rounded-xl bg-warm-canvas border border-warm-border">
                <div className="w-20 h-20 rounded-full overflow-hidden shrink-0 border-2 border-navy-primary/20 bg-white flex items-center justify-center">
                  {avatarUrl && isCloudinaryUploadUrl(avatarUrl) ? (
                    <ResponsiveImage
                      src={avatarUrl}
                      alt={displayName || 'Foto profil'}
                      ratio="1:1"
                      defaultWidth={240}
                      className="w-20 h-20 rounded-full"
                      imgClassName="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="w-full h-full bg-cta-terracotta text-white font-display font-extrabold text-2xl flex items-center justify-center">
                      {initialChar}
                    </span>
                  )}
                </div>

                <div className="flex-1 min-w-0">
                  <div className="text-sm font-semibold text-navy-primary">
                    Foto Profil (Rasio Bulat 1:1)
                  </div>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Format JPG, PNG, WebP, atau AVIF (maks. 2 MB). Diunggah langsung ke Cloudinary dengan pemotongan wajah otomatis.
                  </p>
                  <div className="flex flex-wrap items-center gap-2 mt-3">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/avif"
                      onChange={handleAvatarFileChange}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={uploadingAvatar}
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-navy-primary hover:bg-navy-dark disabled:opacity-60 text-white text-xs font-semibold transition"
                    >
                      {uploadingAvatar
                        ? `Mengunggah (${uploadProgress}%)...`
                        : 'Unggah Foto Profil'}
                    </button>
                    {avatarUrl && (
                      <button
                        type="button"
                        disabled={uploadingAvatar}
                        onClick={() => {
                          setAvatarUrl('');
                          setAvatarNotice({
                            type: 'info',
                            text: 'Foto profil ditandai untuk dihapus. Klik "Simpan Perubahan Profil" untuk menerapkan.',
                          });
                        }}
                        className="inline-flex items-center px-3 py-2 rounded-xl border border-warm-border bg-white hover:bg-warm-alt text-slate-700 text-xs font-semibold transition"
                      >
                        Hapus Foto
                      </button>
                    )}
                  </div>

                  {avatarNotice && (
                    <div
                      className={`mt-2.5 text-xs rounded-lg px-3 py-2 ${
                        avatarNotice.type === 'error'
                          ? 'bg-cta-terracottaSoft text-cta-terracottaDark border border-cta-terracotta/30'
                          : avatarNotice.type === 'success'
                            ? 'bg-status-greenSoft text-status-green border border-status-green/30'
                            : 'bg-navy-soft text-navy-primary'
                      }`}
                    >
                      {avatarNotice.text}
                    </div>
                  )}
                </div>
              </div>

              {/* Input Nama, WA, Alamat */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="profile-display-name"
                    className="block text-xs font-semibold text-navy-primary mb-1.5"
                  >
                    Nama Tampilan *
                  </label>
                  <input
                    id="profile-display-name"
                    type="text"
                    value={displayName}
                    onChange={(e) => {
                      setDisplayName(e.target.value);
                      if (profileNotice) setProfileNotice(null);
                    }}
                    maxLength={120}
                    required
                    className="w-full rounded-xl border border-warm-border bg-warm-canvas px-3.5 py-2.5 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-navy-primary"
                  />
                </div>

                <div>
                  <label
                    htmlFor="profile-whatsapp"
                    className="block text-xs font-semibold text-navy-primary mb-1.5"
                  >
                    Nomor WhatsApp (Terenkripsi)
                  </label>
                  <input
                    id="profile-whatsapp"
                    type="text"
                    value={whatsapp}
                    onChange={(e) => {
                      setWhatsapp(e.target.value);
                      if (profileNotice) setProfileNotice(null);
                    }}
                    placeholder="Contoh: 081234567890"
                    maxLength={60}
                    className="w-full rounded-xl border border-warm-border bg-warm-canvas px-3.5 py-2.5 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-navy-primary"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="profile-address"
                  className="block text-xs font-semibold text-navy-primary mb-1.5"
                >
                  Alamat Domisili (Terenkripsi, opsional)
                </label>
                <textarea
                  id="profile-address"
                  rows={2}
                  value={address}
                  onChange={(e) => {
                    setAddress(e.target.value);
                    if (profileNotice) setProfileNotice(null);
                  }}
                  placeholder="Contoh: Jl. Ahmad Yani No. 12, Ngawi"
                  maxLength={250}
                  className="w-full rounded-xl border border-warm-border bg-warm-canvas px-3.5 py-2.5 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-navy-primary"
                />
              </div>

              {profileNotice && (
                <div
                  role={profileNotice.type === 'error' ? 'alert' : 'status'}
                  className={`rounded-xl px-4 py-3 text-xs sm:text-sm ${
                    profileNotice.type === 'error'
                      ? 'bg-cta-terracottaSoft text-cta-terracottaDark border border-cta-terracotta/30'
                      : 'bg-status-greenSoft text-status-green border border-status-green/30'
                  }`}
                >
                  {profileNotice.text}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <span className="text-xs text-slate-500">
                  {isProfileDirty
                    ? 'Ada perubahan yang belum disimpan.'
                    : 'Belum ada perubahan (0 Write D1).'}
                </span>
                <button
                  type="submit"
                  disabled={!isProfileDirty || savingProfile || uploadingAvatar}
                  className="inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-cta-terracotta hover:bg-cta-terracottaDark disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold transition"
                >
                  {savingProfile ? 'Menyimpan...' : 'Simpan Perubahan Profil'}
                </button>
              </div>
            </form>
          </section>

          {/* BAGIAN 2: GANTI PASSWORD */}
          <section className="bg-white border border-warm-border rounded-2xl p-5 sm:p-6 shadow-sm">
            <div className="pb-4 border-b border-warm-border">
              <h2 className="font-display font-bold text-navy-primary text-lg">
                2. Ganti Kata Sandi
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                Gunakan kata sandi minimal 8 karakter yang sulit ditebak dan berbeda dari sandi sebelumnya.
              </p>
            </div>

            <form onSubmit={handleChangePassword} className="mt-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label
                    htmlFor="current-password"
                    className="block text-xs font-semibold text-navy-primary mb-1.5"
                  >
                    Kata Sandi Saat Ini *
                  </label>
                  <input
                    id="current-password"
                    type="password"
                    autoComplete="current-password"
                    value={currentPassword}
                    onChange={(e) => {
                      setCurrentPassword(e.target.value);
                      if (passwordNotice) setPasswordNotice(null);
                    }}
                    required
                    className="w-full rounded-xl border border-warm-border bg-warm-canvas px-3.5 py-2.5 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-navy-primary"
                  />
                </div>

                <div>
                  <label
                    htmlFor="new-password"
                    className="block text-xs font-semibold text-navy-primary mb-1.5"
                  >
                    Kata Sandi Baru (min. 8 karakter) *
                  </label>
                  <input
                    id="new-password"
                    type="password"
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => {
                      setNewPassword(e.target.value);
                      if (passwordNotice) setPasswordNotice(null);
                    }}
                    minLength={8}
                    required
                    className="w-full rounded-xl border border-warm-border bg-warm-canvas px-3.5 py-2.5 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-navy-primary"
                  />
                </div>

                <div>
                  <label
                    htmlFor="confirm-new-password"
                    className="block text-xs font-semibold text-navy-primary mb-1.5"
                  >
                    Konfirmasi Kata Sandi Baru *
                  </label>
                  <input
                    id="confirm-new-password"
                    type="password"
                    autoComplete="new-password"
                    value={confirmNewPassword}
                    onChange={(e) => {
                      setConfirmNewPassword(e.target.value);
                      if (passwordNotice) setPasswordNotice(null);
                    }}
                    minLength={8}
                    required
                    className="w-full rounded-xl border border-warm-border bg-warm-canvas px-3.5 py-2.5 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-navy-primary"
                  />
                </div>
              </div>

              {passwordNotice && (
                <div
                  role={passwordNotice.type === 'error' ? 'alert' : 'status'}
                  className={`rounded-xl px-4 py-3 text-xs sm:text-sm ${
                    passwordNotice.type === 'error'
                      ? 'bg-cta-terracottaSoft text-cta-terracottaDark border border-cta-terracotta/30'
                      : 'bg-status-greenSoft text-status-green border border-status-green/30'
                  }`}
                >
                  {passwordNotice.text}
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={savingPassword}
                  className="inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-navy-primary hover:bg-navy-dark disabled:opacity-60 text-white text-sm font-semibold transition"
                >
                  {savingPassword ? 'Memproses...' : 'Perbarui Kata Sandi'}
                </button>
              </div>
            </form>
          </section>

          {/* BAGIAN 3: PERTANYAAN RAHASIA (PEMULIHAN AKUN) */}
          <section className="bg-white border border-warm-border rounded-2xl p-5 sm:p-6 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-warm-border">
              <div>
                <h2 className="font-display font-bold text-navy-primary text-lg">
                  3. Pertanyaan Rahasia (Pemulihan Akun)
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                  Digunakan untuk mereset kata sandi secara mandiri di halaman Login bila lupa. Jawaban disimpan sebagai hash PBKDF2-SHA256 satu arah.
                </p>
              </div>
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold ${
                  hasSecretQuestion
                    ? 'bg-status-greenSoft text-status-green border border-status-green/30'
                    : 'bg-amber-50 text-amber-800 border border-amber-200'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    hasSecretQuestion ? 'bg-status-green' : 'bg-amber-500'
                  }`}
                />
                {hasSecretQuestion ? 'Sudah Diatur' : 'Belum Diatur'}
              </span>
            </div>

            <form onSubmit={handleSaveSecretQuestion} className="mt-5 space-y-4">
              <div>
                <div className="text-xs font-semibold text-slate-600 mb-2">
                  Pilih saran cepat atau ketik pertanyaan rahasia Anda sendiri:
                </div>
                <div className="flex flex-wrap gap-2">
                  {SECRET_QUESTION_SUGGESTIONS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      disabled={savingSecret}
                      onClick={() => {
                        setSecretQuestion(q);
                        if (secretNotice) setSecretNotice(null);
                      }}
                      className="text-left text-xs px-3 py-1.5 rounded-full border border-warm-border bg-warm-canvas hover:bg-navy-soft hover:text-navy-primary hover:border-navy-primary/30 disabled:opacity-60 text-slate-700 transition"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label
                  htmlFor="secret-question-input"
                  className="block text-xs font-semibold text-navy-primary mb-1.5"
                >
                  Pertanyaan Rahasia (10–160 karakter) *
                </label>
                <input
                  id="secret-question-input"
                  type="text"
                  value={secretQuestion}
                  onChange={(e) => {
                    setSecretQuestion(e.target.value);
                    if (secretNotice) setSecretNotice(null);
                  }}
                  disabled={savingSecret}
                  placeholder="Contoh: Apa nama sekolah dasar pertama Anda?"
                  minLength={10}
                  maxLength={160}
                  required
                  className="w-full rounded-xl border border-warm-border bg-warm-canvas px-3.5 py-2.5 text-sm text-slate-800 disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-navy-primary"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="secret-answer-input"
                    className="block text-xs font-semibold text-navy-primary mb-1.5"
                  >
                    Jawaban Rahasia (min. 2 karakter) *
                  </label>
                  <input
                    id="secret-answer-input"
                    type="text"
                    value={secretAnswer}
                    onChange={(e) => {
                      setSecretAnswer(e.target.value);
                      if (secretNotice) setSecretNotice(null);
                    }}
                    disabled={savingSecret}
                    placeholder={
                      hasSecretQuestion
                        ? 'Masukkan jawaban baru untuk mengganti'
                        : 'Ketik jawaban yang mudah Anda ingat'
                    }
                    minLength={2}
                    maxLength={200}
                    required
                    className="w-full rounded-xl border border-warm-border bg-warm-canvas px-3.5 py-2.5 text-sm text-slate-800 disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-navy-primary"
                  />
                  <p className="text-[11px] text-slate-500 mt-1">
                    Tidak peka huruf besar/kecil maupun spasi berlebih.
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="secret-current-password"
                    className="block text-xs font-semibold text-navy-primary mb-1.5"
                  >
                    Konfirmasi Kata Sandi Saat Ini *
                  </label>
                  <input
                    id="secret-current-password"
                    type="password"
                    autoComplete="current-password"
                    value={secretCurrentPassword}
                    onChange={(e) => {
                      setSecretCurrentPassword(e.target.value);
                      if (secretNotice) setSecretNotice(null);
                    }}
                    disabled={savingSecret}
                    placeholder="Wajib demi keamanan komputer lab"
                    required
                    className="w-full rounded-xl border border-warm-border bg-warm-canvas px-3.5 py-2.5 text-sm text-slate-800 disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-navy-primary"
                  />
                </div>
              </div>

              {secretNotice && (
                <div
                  role={secretNotice.type === 'error' ? 'alert' : 'status'}
                  className={`rounded-xl px-4 py-3 text-xs sm:text-sm ${
                    secretNotice.type === 'error'
                      ? 'bg-cta-terracottaSoft text-cta-terracottaDark border border-cta-terracotta/30'
                      : 'bg-status-greenSoft text-status-green border border-status-green/30'
                  }`}
                >
                  {secretNotice.text}
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={savingSecret}
                  className="inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-navy-primary hover:bg-navy-dark disabled:opacity-60 text-white text-sm font-semibold transition"
                >
                  {savingSecret
                    ? 'Menyimpan...'
                    : hasSecretQuestion
                      ? 'Perbarui Pertanyaan Rahasia'
                      : 'Simpan Pertanyaan Rahasia'}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </PortalLayout>
  );
}
