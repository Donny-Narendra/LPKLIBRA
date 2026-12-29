import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import PortalLayout from '../../components/PortalLayout';
import AdminCertIssuePanel from '../../components/admin/AdminCertIssuePanel';
import AdminPublicContentPanel from '../../components/admin/AdminPublicContentPanel';
import AdminQuotaAuditPanel from '../../components/admin/AdminQuotaAuditPanel';
import AdminBrandingPanel from '../../components/admin/AdminBrandingPanel';
import AdminStudentProgressModal from '../../components/progress/AdminStudentProgressModal';
import AdminResetPasswordModal from '../../components/admin/AdminResetPasswordModal';
import { clearD1AuditLog } from '../../lib/d1AuditLog';
import {
  detectLegacyLocalUsers,
  removeLegacyLocalUserKeys,
} from '../../lib/legacyMigration';
import { portalGet, portalPost } from '../../lib/portalApi';
import { clearAllPortalCaches } from '../../lib/portalStorage';

const PAGE_LIMIT = 20;
const MAX_BATCH_STUDENTS = 8;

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

function HomeIcon() {
  return (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={1.9} viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6A2.25 2.25 0 0 1 6 3.75h2.25A2.25 2.25 0 0 1 10.5 6v2.25a2.25 2.25 0 0 1-2.25 2.25H6a2.25 2.25 0 0 1-2.25-2.25V6ZM3.75 15.75A2.25 2.25 0 0 1 6 13.5h2.25a2.25 2.25 0 0 1 2.25 2.25V18a2.25 2.25 0 0 1-2.25 2.25H6A2.25 2.25 0 0 1 3.75 18v-2.25ZM13.5 6a2.25 2.25 0 0 1 2.25-2.25H18A2.25 2.25 0 0 1 20.25 6v2.25A2.25 2.25 0 0 1 18 10.5h-2.25a2.25 2.25 0 0 1-2.25-2.25V6ZM13.5 15.75a2.25 2.25 0 0 1 2.25-2.25H18a2.25 2.25 0 0 1 2.25 2.25V18A2.25 2.25 0 0 1 18 20.25h-2.25A2.25 2.25 0 0 1 13.5 18v-2.25Z" />
    </svg>
  );
}

function UsersIcon() {
  return (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={1.9} viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" d="M15 19.128a9.38 9.38 0 0 0 2.625.372 9.337 9.337 0 0 0 4.121-.952 4.125 4.125 0 0 0-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.106A12.318 12.318 0 0 1 8.624 21c-2.331 0-4.512-.645-6.374-1.766l-.001-.109a6.375 6.375 0 0 1 11.964-3.07M12 6.375a3.375 3.375 0 1 1-6.75 0 3.375 3.375 0 0 1 6.75 0Zm8.25 2.25a2.625 2.625 0 1 1-5.25 0 2.625 2.625 0 0 1 5.25 0Z" />
    </svg>
  );
}

function ClassIcon() {
  return (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={1.9} viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" d="M4.26 10.147a60.438 60.438 0 0 0-.491 6.347A48.62 48.62 0 0 1 12 20.904a48.62 48.62 0 0 1 8.232-4.41 60.46 60.46 0 0 0-.491-6.347m-15.482 0a50.636 50.636 0 0 0-2.658-.813A59.906 59.906 0 0 1 12 3.493a59.903 59.903 0 0 1 10.399 5.84c-.896.248-1.783.52-2.658.814m-15.482 0A50.717 50.717 0 0 1 12 13.489a50.702 50.702 0 0 1 7.74-3.342" />
    </svg>
  );
}

function CertIcon() {
  return (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={1.9} viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75 11.25 15 15 9.75M21 12c0 1.268-.63 2.39-1.593 3.068a3.745 3.745 0 0 1-1.043 3.296 3.745 3.745 0 0 1-3.296 1.043A3.745 3.745 0 0 1 12 21c-1.268 0-2.39-.63-3.068-1.593a3.746 3.746 0 0 1-3.296-1.043 3.745 3.745 0 0 1-1.043-3.296A3.745 3.745 0 0 1 3 12c0-1.268.63-2.39 1.593-3.068a3.745 3.745 0 0 1 1.043-3.296 3.746 3.746 0 0 1 3.296-1.043A3.746 3.746 0 0 1 12 3c1.268 0 2.39.63 3.068 1.593a3.746 3.746 0 0 1 3.296 1.043 3.746 3.746 0 0 1 1.043 3.296A3.745 3.745 0 0 1 21 12Z" />
    </svg>
  );
}

function ContentIcon() {
  return (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={1.9} viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 0 0-3.375-3.375h-1.5A1.125 1.125 0 0 1 13.5 7.125v-1.5a3.375 3.375 0 0 0-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 0 0-9-9Z" />
    </svg>
  );
}

function AuditIcon() {
  return (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={1.9} viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" d="M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 0 1 3 19.875v-6.75ZM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 0 1-1.125-1.125V8.625ZM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 0 1-1.125-1.125V4.125Z" />
    </svg>
  );
}

function SettingsIcon() {
  return (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={1.9} viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" d="M9.594 3.94c.09-.542.56-.94 1.11-.94h2.593c.55 0 1.02.398 1.11.94l.213 1.281c.063.374.313.686.645.87.074.04.147.083.22.127.325.196.72.257 1.075.124l1.217-.456a1.125 1.125 0 0 1 1.37.49l1.296 2.247a1.125 1.125 0 0 1-.26 1.431l-1.003.827c-.293.241-.438.613-.43.992a7.723 7.723 0 0 1 0 .255c-.008.378.137.75.43.991l1.004.827c.424.35.534.955.26 1.43l-1.298 2.247a1.125 1.125 0 0 1-1.369.491l-1.217-.456c-.355-.133-.75-.072-1.076.124a6.47 6.47 0 0 1-.22.128c-.331.183-.581.495-.644.869l-.213 1.281c-.09.543-.56.94-1.11.94h-2.594c-.55 0-1.019-.398-1.11-.94l-.213-1.281c-.062-.374-.312-.686-.644-.87a6.52 6.52 0 0 1-.22-.127c-.325-.196-.72-.257-1.076-.124l-1.217.456a1.125 1.125 0 0 1-1.369-.49l-1.297-2.247a1.125 1.125 0 0 1 .26-1.431l1.004-.827c.292-.24.437-.613.43-.991a6.932 6.932 0 0 1 0-.255c.007-.38-.138-.751-.43-.992l-1.004-.827a1.125 1.125 0 0 1-.26-1.43l1.297-2.247a1.125 1.125 0 0 1 1.37-.491l1.216.456c.356.133.751.072 1.076-.124.072-.044.146-.086.22-.128.332-.183.582-.495.644-.869l.214-1.28Z" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" />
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

export default function AdminDashboard({ user, onLogoutComplete }) {
  const navigate = useNavigate();
  const mountedRef = useRef(true);

  const [activeTab, setActiveTab] = useState('summary');
  const [lastD1Badge, setLastD1Badge] = useState('Memuat ringkasan...');

  // 1. State Beranda Ringkasan (1 Read D1)
  const [summary, setSummary] = useState(null);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [summaryError, setSummaryError] = useState('');

  // 2. State Tab Kelola Pengguna (lazy)
  const [usersLoaded, setUsersLoaded] = useState(false);
  const [usersLoading, setUsersLoading] = useState(false);
  const [usersList, setUsersList] = useState([]);
  const [usersError, setUsersError] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState('siswa');
  const [userSearchInput, setUserSearchInput] = useState('');
  const [userActiveQuery, setUserActiveQuery] = useState('');
  const [userPage, setUserPage] = useState(1);

  const [newUserForm, setNewUserForm] = useState({
    login_id: '',
    display_name: '',
    role: 'siswa',
    password: '',
    contact: '',
  });
  const [creatingUser, setCreatingUser] = useState(false);
  const [createUserNotice, setCreateUserNotice] = useState(null);
  const [progressModalStudent, setProgressModalStudent] = useState(null);
  const [resetPasswordUser, setResetPasswordUser] = useState(null);

  // 3. State Tab Kelas & Angkatan (lazy)
  const [classesLoaded, setClassesLoaded] = useState(false);
  const [classesLoading, setClassesLoading] = useState(false);
  const [classesList, setClassesList] = useState([]);
  const [programsCatalog, setProgramsCatalog] = useState([]);
  const [instructorsCatalog, setInstructorsCatalog] = useState([]);
  const [classesError, setClassesError] = useState('');
  const [classStatusFilter, setClassStatusFilter] = useState('');
  const [classPage, setClassPage] = useState(1);

  const [newClassForm, setNewClassForm] = useState({
    program_id: '',
    instructor_id: '',
    batch_code: '',
    schedule_text: '',
    classroom_url: '',
  });
  const [creatingClass, setCreatingClass] = useState(false);
  const [createClassNotice, setCreateClassNotice] = useState(null);

  // Batch enroll students (maks 8)
  const [enrollClassId, setEnrollClassId] = useState('');
  const [enrollSearchInput, setEnrollSearchInput] = useState('');
  const [enrollCandidates, setEnrollCandidates] = useState([]);
  const [enrollLoadingCandidates, setEnrollLoadingCandidates] = useState(false);
  const [enrollSelectedIds, setEnrollSelectedIds] = useState([]);
  const [enrollingBatch, setEnrollingBatch] = useState(false);
  const [enrollNotice, setEnrollNotice] = useState(null);

  // 4. State Tab Cari Sertifikat (lazy)
  const [certsLoaded, setCertsLoaded] = useState(false);
  const [certsLoading, setCertsLoading] = useState(false);
  const [certsList, setCertsList] = useState([]);
  const [certsError, setCertsError] = useState('');
  const [certSearchInput, setCertSearchInput] = useState('');
  const [certActiveQuery, setCertActiveQuery] = useState('');
  const [certPage, setCertPage] = useState(1);

  // 5. State Banner Satu Kali: Migrasi Data Lokal ke D1
  const [legacyLocalData, setLegacyLocalData] = useState(() => detectLegacyLocalUsers());
  const [legacyFallbackPassword, setLegacyFallbackPassword] = useState('');
  const [migratingLegacy, setMigratingLegacy] = useState(false);
  const [legacyMigrationNotice, setLegacyMigrationNotice] = useState(null);

  const handleUnauthorized = useCallback(() => {
    clearAllPortalCaches();
    clearD1AuditLog();
    if (typeof onLogoutComplete === 'function') onLogoutComplete();
    navigate('/login', { replace: true });
  }, [navigate, onLogoutComplete]);

  const handleMetricBadge = useCallback((badgeText) => {
    setLastD1Badge(badgeText);
  }, []);

  const handleIssuedCertificatesSuccess = useCallback(
    (issuedRows, count) => {
      const issuedCount = Number(count) || (Array.isArray(issuedRows) ? issuedRows.length : 0);
      if (Array.isArray(issuedRows) && issuedRows.length > 0 && !certActiveQuery) {
        setCertsList((prev) => {
          const seenIds = new Set(issuedRows.map((row) => row.id));
          const merged = [...issuedRows, ...prev.filter((row) => !seenIds.has(row.id))];
          return merged.slice(0, PAGE_LIMIT);
        });
      }
      if (issuedCount > 0) {
        setSummary((prev) =>
          prev
            ? {
                ...prev,
                issued_certs_count: (Number(prev.issued_certs_count) || 0) + issuedCount,
              }
            : prev
        );
      }
    },
    [certActiveQuery]
  );

  const handlePublishedSuccess = useCallback((nextVersion) => {
    setSummary((prev) =>
      prev
        ? {
            ...prev,
            public_publish_version: nextVersion,
            updated_at: new Date().toISOString(),
          }
        : prev
    );
  }, []);

  // Beranda: HANYA memanggil GET /api/admin/summary (1 Read D1)
  const loadSummary = useCallback(async () => {
    setSummaryLoading(true);
    setSummaryError('');
    const res = await portalGet('/api/admin/summary');
    if (!mountedRef.current) return;

    if (res.status === 401) {
      handleUnauthorized();
      return;
    }
    if (!res.ok) {
      setSummaryError(res.error || 'Gagal memuat ringkasan dasbor.');
      setSummaryLoading(false);
      return;
    }

    setSummary(res.data?.summary || null);
    setLastD1Badge(`Ringkasan (${res.d1Reads} Read D1)`);
    setSummaryLoading(false);
  }, [handleUnauthorized]);

  useEffect(() => {
    mountedRef.current = true;
    loadSummary();
    return () => {
      mountedRef.current = false;
    };
  }, [loadSummary]);

  const loadUsers = useCallback(
    async ({ role = 'siswa', q = '', page = 1 } = {}) => {
      setUsersLoading(true);
      setUsersError('');

      const params = new URLSearchParams();
      params.set('role', role);
      params.set('limit', String(PAGE_LIMIT));
      params.set('page', String(page));
      if (q.trim()) {
        params.set('q', q.trim());
      }

      const res = await portalGet(`/api/admin/users?${params.toString()}`);
      if (!mountedRef.current) return;

      if (res.status === 401) {
        handleUnauthorized();
        return;
      }
      if (!res.ok) {
        setUsersError(res.error || 'Gagal memuat daftar pengguna.');
        setUsersLoading(false);
        return;
      }

      setUsersList(Array.isArray(res.data?.users) ? res.data.users : []);
      setUserPage(Number(res.data?.page) || page);
      setUserActiveQuery(q.trim());
      setLastD1Badge(`Pengguna (${res.d1Reads} Read D1)`);
      setUsersLoaded(true);
      setUsersLoading(false);
    },
    [handleUnauthorized]
  );

  const loadClasses = useCallback(
    async ({ status = '', page = 1, includePrograms = false } = {}) => {
      setClassesLoading(true);
      setClassesError('');

      const params = new URLSearchParams();
      params.set('limit', String(PAGE_LIMIT));
      params.set('page', String(page));
      if (status) {
        params.set('status', status);
      }
      if (includePrograms) {
        params.set('include_programs', '1');
      }

      const res = await portalGet(`/api/admin/classes?${params.toString()}`);
      if (!mountedRef.current) return;

      if (res.status === 401) {
        handleUnauthorized();
        return;
      }
      if (!res.ok) {
        setClassesError(res.error || 'Gagal memuat daftar kelas.');
        setClassesLoading(false);
        return;
      }

      const fetchedClasses = Array.isArray(res.data?.classes) ? res.data.classes : [];
      setClassesList(fetchedClasses);
      setClassPage(Number(res.data?.page) || page);

      if (Array.isArray(res.data?.programs)) {
        setProgramsCatalog(res.data.programs);
        setNewClassForm((prev) => ({
          ...prev,
          program_id: prev.program_id || res.data.programs[0]?.id || '',
        }));
      }
      if (Array.isArray(res.data?.instructors)) {
        setInstructorsCatalog(res.data.instructors);
        setNewClassForm((prev) => ({
          ...prev,
          instructor_id: prev.instructor_id || res.data.instructors[0]?.id || '',
        }));
      }

      setEnrollClassId((prev) => {
        if (prev && fetchedClasses.some((c) => c.id === prev && c.status === 'aktif')) {
          return prev;
        }
        const firstActive = fetchedClasses.find((c) => c.status === 'aktif');
        return firstActive?.id || '';
      });

      setLastD1Badge(`Kelas (${res.d1Reads} Read D1)`);
      setClassesLoaded(true);
      setClassesLoading(false);
    },
    [handleUnauthorized]
  );

  const loadCertificates = useCallback(
    async ({ certNumber = '', page = 1 } = {}) => {
      setCertsLoading(true);
      setCertsError('');

      const params = new URLSearchParams();
      params.set('limit', String(PAGE_LIMIT));
      params.set('page', String(page));
      if (certNumber.trim()) {
        params.set('cert_number', certNumber.trim());
      }

      const res = await portalGet(`/api/admin/certificates?${params.toString()}`);
      if (!mountedRef.current) return;

      if (res.status === 401) {
        handleUnauthorized();
        return;
      }
      if (!res.ok) {
        setCertsError(res.error || 'Gagal memuat data sertifikat.');
        setCertsLoading(false);
        return;
      }

      setCertsList(Array.isArray(res.data?.certificates) ? res.data.certificates : []);
      setCertPage(Number(res.data?.page) || page);
      setCertActiveQuery(certNumber.trim());
      setLastD1Badge(`Sertifikat (${res.d1Reads} Read D1)`);
      setCertsLoaded(true);
      setCertsLoading(false);
    },
    [handleUnauthorized]
  );

  // Navigasi Menu Lazy: data tiap tab baru di-fetch saat diklik pertama kali.
  function handleTabChange(nextTab) {
    setActiveTab(nextTab);
    if (nextTab === 'users' && !usersLoaded && !usersLoading) {
      loadUsers({ role: userRoleFilter, q: '', page: 1 });
    } else if (nextTab === 'classes' && !classesLoaded && !classesLoading) {
      loadClasses({ status: classStatusFilter, page: 1, includePrograms: true });
    } else if (nextTab === 'certificates' && !certsLoaded && !certsLoading) {
      loadCertificates({ certNumber: '', page: 1 });
    }
  }

  // Pencarian eksplisit pengguna (hanya via onSubmit / tombol Cari / Enter).
  function handleUserSearchSubmit(e) {
    e.preventDefault();
    loadUsers({ role: userRoleFilter, q: userSearchInput, page: 1 });
  }

  function handleUserRoleChange(nextRole) {
    setUserRoleFilter(nextRole);
    setUserSearchInput('');
    loadUsers({ role: nextRole, q: '', page: 1 });
  }

  async function handleCreateUser(e) {
    e.preventDefault();
    if (creatingUser) return;
    setCreatingUser(true);
    setCreateUserNotice(null);

    const res = await portalPost('/api/admin/users', {
      login_id: newUserForm.login_id.trim(),
      display_name: newUserForm.display_name.trim(),
      role: newUserForm.role,
      password: newUserForm.password,
      contact: newUserForm.contact.trim(),
    });

    if (!mountedRef.current) return;

    if (res.status === 401) {
      handleUnauthorized();
      return;
    }

    if (!res.ok || !res.data?.user) {
      setCreateUserNotice({
        type: 'error',
        text: res.error || 'Gagal membuat akun baru.',
      });
      setCreatingUser(false);
      return;
    }

    const created = res.data.user;
    // Update daftar lokal & counter summary lokal tanpa refetch penuh.
    if (!userActiveQuery && created.role === userRoleFilter) {
      setUsersList((prev) => [created, ...prev].slice(0, PAGE_LIMIT));
    }
    if (created.role === 'siswa') {
      setSummary((prev) =>
        prev
          ? {
              ...prev,
              active_students_count: (Number(prev.active_students_count) || 0) + 1,
            }
          : prev
      );
    }
    if (created.role === 'instruktur' && classesLoaded) {
      setInstructorsCatalog((prev) => [...prev, created]);
    }

    setNewUserForm({
      login_id: '',
      display_name: '',
      role: newUserForm.role,
      password: '',
      contact: '',
    });
    setLastD1Badge(`Tambah akun (${res.d1Writes} Write D1)`);
    setCreateUserNotice({
      type: 'success',
      text: `Akun ${created.login_id} (${created.role}) berhasil dibuat (${res.d1Writes} Write D1).`,
    });
    setCreatingUser(false);
  }

  async function handleCreateClass(e) {
    e.preventDefault();
    if (creatingClass) return;
    setCreatingClass(true);
    setCreateClassNotice(null);

    const res = await portalPost('/api/admin/classes', {
      program_id: newClassForm.program_id,
      instructor_id: newClassForm.instructor_id,
      batch_code: newClassForm.batch_code.trim(),
      schedule_text: newClassForm.schedule_text.trim(),
      classroom_url: newClassForm.classroom_url.trim(),
    });

    if (!mountedRef.current) return;

    if (res.status === 401) {
      handleUnauthorized();
      return;
    }

    if (!res.ok || !res.data?.class) {
      setCreateClassNotice({
        type: 'error',
        text: res.error || 'Gagal membuat kelas baru.',
      });
      setCreatingClass(false);
      return;
    }

    const createdClass = res.data.class;
    // Update daftar lokal & counter lokal tanpa refetch penuh.
    if (!classStatusFilter || classStatusFilter === 'aktif') {
      setClassesList((prev) => [createdClass, ...prev].slice(0, PAGE_LIMIT));
    }
    setEnrollClassId((prev) => prev || createdClass.id);
    setSummary((prev) =>
      prev
        ? {
            ...prev,
            active_classes_count: (Number(prev.active_classes_count) || 0) + 1,
          }
        : prev
    );

    setNewClassForm((prev) => ({
      ...prev,
      batch_code: '',
      schedule_text: '',
      classroom_url: '',
    }));
    setLastD1Badge(`Buat kelas (${res.d1Writes} Write D1)`);
    setCreateClassNotice({
      type: 'success',
      text: `Kelas ${createdClass.batch_code} berhasil dibuat (${res.d1Writes} Write D1).`,
    });
    setCreatingClass(false);
  }

  // Pencarian eksplisit calon siswa untuk form Batch Enrollment (tanpa live search).
  async function handleSearchEnrollStudents(e) {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();
    setEnrollLoadingCandidates(true);
    setEnrollNotice(null);

    const params = new URLSearchParams();
    params.set('role', 'siswa');
    params.set('is_active', '1');
    params.set('limit', String(PAGE_LIMIT));
    if (enrollSearchInput.trim()) {
      params.set('q', enrollSearchInput.trim());
    }

    const res = await portalGet(`/api/admin/users?${params.toString()}`);
    if (!mountedRef.current) return;

    if (res.status === 401) {
      handleUnauthorized();
      return;
    }

    if (!res.ok) {
      setEnrollNotice({
        type: 'error',
        text: res.error || 'Gagal mencari data siswa.',
      });
      setEnrollLoadingCandidates(false);
      return;
    }

    const found = (Array.isArray(res.data?.users) ? res.data.users : []).filter(
      (u) => u.role === 'siswa' && Number(u.is_active) === 1
    );
    setEnrollCandidates(found);
    setLastD1Badge(`Cari siswa (${res.d1Reads} Read D1)`);
    setEnrollLoadingCandidates(false);
  }

  function toggleEnrollStudent(studentId) {
    setEnrollNotice(null);
    setEnrollSelectedIds((prev) => {
      if (prev.includes(studentId)) {
        return prev.filter((id) => id !== studentId);
      }
      if (prev.length >= MAX_BATCH_STUDENTS) {
        setEnrollNotice({
          type: 'error',
          text: `Maksimal ${MAX_BATCH_STUDENTS} siswa dapat dipilih dalam satu batch angkatan.`,
        });
        return prev;
      }
      return [...prev, studentId];
    });
  }

  async function handleSubmitEnrollBatch(e) {
    e.preventDefault();
    if (enrollingBatch) return;

    if (!enrollClassId) {
      setEnrollNotice({ type: 'error', text: 'Pilih kelas aktif terlebih dahulu.' });
      return;
    }
    if (enrollSelectedIds.length === 0) {
      setEnrollNotice({ type: 'error', text: 'Pilih minimal 1 siswa untuk didaftarkan.' });
      return;
    }

    setEnrollingBatch(true);
    setEnrollNotice(null);

    const res = await portalPost(
      `/api/admin/classes/${encodeURIComponent(enrollClassId)}/enrollments`,
      { student_ids: enrollSelectedIds }
    );

    if (!mountedRef.current) return;

    if (res.status === 401) {
      handleUnauthorized();
      return;
    }

    if (!res.ok) {
      setEnrollNotice({
        type: 'error',
        text: res.error || 'Gagal mendaftarkan siswa ke kelas.',
      });
      setEnrollingBatch(false);
      return;
    }

    const enrolledCount = Number(res.data?.count ?? 0);
    const skippedCount = Array.isArray(res.data?.skipped) ? res.data.skipped.length : 0;
    setEnrollSelectedIds([]);
    setLastD1Badge(`Batch siswa (${res.d1Writes} Write D1)`);
    setEnrollNotice({
      type: 'success',
      text: `${enrolledCount} siswa berhasil didaftarkan${
        skippedCount > 0 ? ` (${skippedCount} dilewati karena sudah terdaftar)` : ''
      }. Metrik: ${res.d1Writes} Write D1.`,
    });
    setEnrollingBatch(false);
  }

  // Pencarian eksplisit sertifikat (hanya via onSubmit / tombol Cari / Enter).
  function handleCertSearchSubmit(e) {
    e.preventDefault();
    loadCertificates({ certNumber: certSearchInput, page: 1 });
  }

  async function handleMigrateLegacyUsers() {
    if (migratingLegacy || !legacyLocalData?.users?.length) return;

    const preparedUsers = legacyLocalData.users.map((u) => ({
      ...u,
      password:
        typeof u.password === 'string' && u.password.length >= 8
          ? u.password
          : legacyFallbackPassword,
    }));

    const missingPasswordUser = preparedUsers.find(
      (u) => typeof u.password !== 'string' || u.password.length < 8
    );
    if (missingPasswordUser) {
      setLegacyMigrationNotice({
        type: 'error',
        text: `Akun ${missingPasswordUser.login_id} tidak memiliki kata sandi minimal 8 karakter. Isi kata sandi sementara sebelum migrasi.`,
      });
      return;
    }

    setMigratingLegacy(true);
    setLegacyMigrationNotice(null);

    const res = await portalPost('/api/admin/migrate-local-data', {
      users: preparedUsers,
    });

    if (!mountedRef.current) return;

    if (res.status === 401) {
      handleUnauthorized();
      return;
    }

    if (!res.ok) {
      setLegacyMigrationNotice({
        type: 'error',
        text: res.error || 'Gagal memigrasikan data lokal ke Cloudflare D1.',
      });
      setMigratingLegacy(false);
      return;
    }

    // Hapus kunci mock lama dari localStorage HANYA setelah D1 mengonfirmasi sukses.
    removeLegacyLocalUserKeys(legacyLocalData.keys);
    setLegacyLocalData({ keys: [], users: [] });
    setLegacyFallbackPassword('');

    const migratedRows = Array.isArray(res.data?.migrated) ? res.data.migrated : [];
    const migratedCount = Number(res.data?.migrated_count ?? migratedRows.length);
    const skippedCount = Number(res.data?.skipped_count ?? 0);
    const activeStudentsIncrement = Number(res.data?.active_students_increment ?? 0);

    if (activeStudentsIncrement > 0) {
      setSummary((prev) =>
        prev
          ? {
              ...prev,
              active_students_count:
                (Number(prev.active_students_count) || 0) + activeStudentsIncrement,
            }
          : prev
      );
    }

    if (usersLoaded && !userActiveQuery && migratedRows.length > 0) {
      const matchingRoleRows = migratedRows.filter((u) => u.role === userRoleFilter);
      if (matchingRoleRows.length > 0) {
        setUsersList((prev) => [...matchingRoleRows, ...prev].slice(0, PAGE_LIMIT));
      }
    }

    setLastD1Badge(`Migrasi lokal (${res.d1Writes} Write D1)`);
    setLegacyMigrationNotice({
      type: 'success',
      text: `Migrasi ke Cloudflare D1 selesai: ${migratedCount} akun dimigrasi${
        skippedCount > 0 ? `, ${skippedCount} dilewati (sudah ada di D1)` : ''
      }. Kunci lokal lama telah dibersihkan otomatis (${res.d1Writes} Write D1).`,
    });
    setMigratingLegacy(false);
  }

  function handleHeaderRefresh() {
    if (activeTab === 'summary') {
      loadSummary();
    } else if (activeTab === 'users') {
      loadUsers({ role: userRoleFilter, q: userActiveQuery, page: userPage });
    } else if (activeTab === 'classes') {
      loadClasses({ status: classStatusFilter, page: classPage, includePrograms: true });
    } else if (activeTab === 'certificates') {
      loadCertificates({ certNumber: certActiveQuery, page: certPage });
    }
  }

  const programNameMap = new Map(programsCatalog.map((p) => [p.id, p.name]));
  const instructorNameMap = new Map(instructorsCatalog.map((i) => [i.id, i.display_name]));
  const activeClassOptions = classesList.filter((c) => c.status === 'aktif');

  const navItems = [
    { id: 'summary', label: 'Ringkasan', shortLabel: 'Ringkas', icon: <HomeIcon /> },
    { id: 'users', label: 'Kelola Pengguna', shortLabel: 'Pengguna', icon: <UsersIcon /> },
    { id: 'classes', label: 'Kelas & Angkatan', shortLabel: 'Kelas', icon: <ClassIcon /> },
    { id: 'certificates', label: 'Cari Sertifikat', shortLabel: 'Sertifikat', icon: <CertIcon /> },
    { id: 'contents', label: 'Konten Publik', shortLabel: 'Konten', icon: <ContentIcon /> },
    { id: 'branding', label: 'Pengaturan Situs', shortLabel: 'Situs', icon: <SettingsIcon /> },
    { id: 'audit', label: 'Audit Kuota D1', shortLabel: 'Audit', icon: <AuditIcon /> },
    { id: 'profile', label: 'Profil & Keamanan', shortLabel: 'Profil', icon: <ProfileIcon />, to: '/admin/profil' },
  ];

  return (
    <PortalLayout
      user={user}
      title="Panel Admin LPK Libra"
      subtitle="Beranda 1-Read D1 dengan menu lazy, pencarian eksplisit, dan enkripsi kontak otomatis."
      navItems={navItems}
      activeTab={activeTab}
      onTabChange={handleTabChange}
      syncBadgeText={lastD1Badge}
      onSyncClick={
        activeTab === 'contents' || activeTab === 'audit' || activeTab === 'branding'
          ? undefined
          : handleHeaderRefresh
      }
      syncLabel="Muat Ulang Tab"
      syncing={summaryLoading || usersLoading || classesLoading || certsLoading}
      onLogoutComplete={onLogoutComplete}
    >
      {/* BANNER SATU KALI: MIGRASI DATA LOKAL KE D1 */}
      {legacyLocalData.users.length > 0 && (
        <section
          aria-label="Migrasi Data Lokal ke D1"
          className="mb-6 rounded-2xl border border-cta-honey bg-cta-honeySoft p-5 shadow-sm"
        >
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div className="space-y-1">
              <h2 className="font-display font-bold text-navy-primary text-base">
                Migrasi Data Lokal ke D1
              </h2>
              <p className="text-xs sm:text-sm text-slate-700">
                Terdeteksi <strong>{legacyLocalData.users.length}</strong> data akun lama di{' '}
                <span className="font-mono text-xs">localStorage</span> (kunci:{' '}
                <span className="font-mono text-xs">{legacyLocalData.keys.join(', ')}</span>).
                Klik tombol di samping untuk memindahkan seluruh akun ke Cloudflare D1 dengan
                enkripsi server (PBKDF2-SHA256 &amp; AES-GCM-256) lalu membersihkan kunci lokal lama.
              </p>
              {legacyLocalData.users.some(
                (u) => typeof u.password !== 'string' || u.password.length < 8
              ) && (
                <div className="pt-2 max-w-sm">
                  <label
                    htmlFor="legacy-fallback-password"
                    className="block text-xs font-semibold text-navy-primary mb-1"
                  >
                    Kata sandi sementara (untuk akun lokal tanpa sandi, min. 8 karakter)
                  </label>
                  <input
                    id="legacy-fallback-password"
                    type="password"
                    minLength={8}
                    value={legacyFallbackPassword}
                    onChange={(e) => setLegacyFallbackPassword(e.target.value)}
                    placeholder="Minimal 8 karakter"
                    className="w-full rounded-xl border border-warm-border bg-white px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-navy-primary"
                  />
                </div>
              )}
            </div>
            <div className="shrink-0">
              <button
                type="button"
                onClick={handleMigrateLegacyUsers}
                disabled={migratingLegacy}
                className="w-full lg:w-auto px-4 py-2.5 rounded-xl bg-cta-terracotta hover:bg-cta-terracottaDark text-white text-sm font-semibold transition disabled:opacity-60"
              >
                {migratingLegacy ? 'Memigrasikan ke D1...' : 'Migrasi Data Lokal ke D1'}
              </button>
            </div>
          </div>

          {legacyMigrationNotice && legacyMigrationNotice.type === 'error' && (
            <div
              role="alert"
              className="mt-3 rounded-xl bg-cta-terracottaSoft border border-cta-terracotta/30 px-3.5 py-2.5 text-xs sm:text-sm text-cta-terracottaDark"
            >
              {legacyMigrationNotice.text}
            </div>
          )}
        </section>
      )}

      {legacyMigrationNotice &&
        legacyMigrationNotice.type === 'success' &&
        legacyLocalData.users.length === 0 && (
          <div
            role="status"
            className="mb-6 rounded-2xl bg-status-greenSoft border border-status-green/30 px-4 py-3 text-sm text-status-green"
          >
            {legacyMigrationNotice.text}
          </div>
        )}

      {/* TAB 1: BERANDA RINGKASAN (1 READ D1) */}
      {activeTab === 'summary' && (
        <section className="space-y-6">
          {summaryError && (
            <div
              role="alert"
              className="rounded-2xl bg-cta-terracottaSoft border border-cta-terracotta/30 px-4 py-3 text-sm text-cta-terracottaDark"
            >
              {summaryError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white border border-warm-border rounded-2xl p-6 shadow-sm">
              <div className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
                Siswa Aktif
              </div>
              <div className="font-display font-extrabold text-4xl text-navy-primary mt-2">
                {summaryLoading && !summary ? '…' : summary?.active_students_count ?? 0}
              </div>
              <div className="text-xs text-slate-500 mt-1">
                Counter atomik <span className="font-mono">global_summary</span>
              </div>
            </div>

            <div className="bg-white border border-warm-border rounded-2xl p-6 shadow-sm">
              <div className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
                Kelas Aktif
              </div>
              <div className="font-display font-extrabold text-4xl text-cta-terracotta mt-2">
                {summaryLoading && !summary ? '…' : summary?.active_classes_count ?? 0}
              </div>
              <div className="text-xs text-slate-500 mt-1">
                Berjalan per angkatan (maks. 8 siswa)
              </div>
            </div>

            <div className="bg-white border border-warm-border rounded-2xl p-6 shadow-sm">
              <div className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
                Sertifikat Terbit
              </div>
              <div className="font-display font-extrabold text-4xl text-status-green mt-2">
                {summaryLoading && !summary ? '…' : summary?.issued_certs_count ?? 0}
              </div>
              <div className="text-xs text-slate-500 mt-1">
                Terdaftar resmi di sistem
              </div>
            </div>
          </div>

          <div className="bg-white border border-warm-border rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <div className="text-sm font-display font-bold text-navy-primary">
                Versi Publikasi Global: v{summary?.public_publish_version ?? 1}
              </div>
              <div className="text-xs text-slate-600 mt-0.5">
                Terakhir diperbarui: {formatDateId(summary?.updated_at)} · Beranda ini hanya
                membaca <strong>1 baris</strong> (<span className="font-mono">/api/admin/summary</span>).
              </div>
            </div>
            <button
              type="button"
              onClick={loadSummary}
              disabled={summaryLoading}
              className="shrink-0 px-4 py-2 rounded-xl bg-navy-primary hover:bg-navy-dark text-white text-sm font-semibold transition disabled:opacity-60"
            >
              {summaryLoading ? 'Memuat...' : 'Muat Ulang Ringkasan'}
            </button>
          </div>

          <div className="bg-warm-alt border border-warm-border rounded-2xl p-5 text-sm text-slate-700">
            <div className="font-display font-bold text-navy-primary mb-1">
              Menu Lazy & Hemat Kuota D1
            </div>
            Daftar pengguna, kelas, dan sertifikat <strong>tidak dimuat</strong> saat Beranda
            dibuka. Silakan klik menu di sebelah kiri (atau bilah bawah di ponsel) untuk
            memuat data per bagian secara eksplisit (maks. 20 baris per halaman).
          </div>
        </section>
      )}

      {/* TAB 2: KELOLA PENGGUNA (LAZY) */}
      {activeTab === 'users' && (
        <div className="space-y-6">
          {/* Form Tambah Akun Baru */}
          <section className="bg-white border border-warm-border rounded-2xl p-5 sm:p-6">
            <h2 className="font-display font-bold text-navy-primary text-lg mb-1">
              Tambah Akun Baru
            </h2>
            <p className="text-xs text-slate-600 mb-4">
              Kontak otomatis dienkripsi <strong>AES-GCM-256</strong> di server dengan blind index HMAC-SHA256.
            </p>

            <form onSubmit={handleCreateUser} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label htmlFor="new-user-login" className="block text-xs font-semibold text-navy-primary mb-1">
                  ID Login / Email *
                </label>
                <input
                  id="new-user-login"
                  type="text"
                  required
                  value={newUserForm.login_id}
                  onChange={(e) => setNewUserForm((p) => ({ ...p, login_id: e.target.value }))}
                  placeholder="siswa01@lpklibra.id"
                  className="w-full rounded-xl border border-warm-border bg-warm-canvas px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-navy-primary"
                />
              </div>

              <div>
                <label htmlFor="new-user-name" className="block text-xs font-semibold text-navy-primary mb-1">
                  Nama Tampilan *
                </label>
                <input
                  id="new-user-name"
                  type="text"
                  required
                  value={newUserForm.display_name}
                  onChange={(e) => setNewUserForm((p) => ({ ...p, display_name: e.target.value }))}
                  placeholder="Nama lengkap peserta"
                  className="w-full rounded-xl border border-warm-border bg-warm-canvas px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-navy-primary"
                />
              </div>

              <div>
                <label htmlFor="new-user-role" className="block text-xs font-semibold text-navy-primary mb-1">
                  Peran *
                </label>
                <select
                  id="new-user-role"
                  value={newUserForm.role}
                  onChange={(e) => setNewUserForm((p) => ({ ...p, role: e.target.value }))}
                  className="w-full rounded-xl border border-warm-border bg-warm-canvas px-3.5 py-2.5 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-navy-primary"
                >
                  <option value="siswa">Siswa</option>
                  <option value="instruktur">Instruktur</option>
                  <option value="admin">Admin</option>
                </select>
              </div>

              <div>
                <label htmlFor="new-user-password" className="block text-xs font-semibold text-navy-primary mb-1">
                  Kata Sandi (min. 8 karakter) *
                </label>
                <input
                  id="new-user-password"
                  type="password"
                  required
                  minLength={8}
                  value={newUserForm.password}
                  onChange={(e) => setNewUserForm((p) => ({ ...p, password: e.target.value }))}
                  placeholder="Minimal 8 karakter"
                  className="w-full rounded-xl border border-warm-border bg-warm-canvas px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-navy-primary"
                />
              </div>

              <div className="sm:col-span-2 lg:col-span-2">
                <label htmlFor="new-user-contact" className="block text-xs font-semibold text-navy-primary mb-1">
                  Kontak WA / Alamat (opsional)
                </label>
                <div className="flex flex-col sm:flex-row gap-3">
                  <input
                    id="new-user-contact"
                    type="text"
                    value={newUserForm.contact}
                    onChange={(e) => setNewUserForm((p) => ({ ...p, contact: e.target.value }))}
                    placeholder="0812xxxxxxxx atau alamat"
                    className="flex-1 rounded-xl border border-warm-border bg-warm-canvas px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-navy-primary"
                  />
                  <button
                    type="submit"
                    disabled={creatingUser}
                    className="shrink-0 bg-cta-terracotta hover:bg-cta-terracottaDark disabled:opacity-60 text-white text-sm font-semibold px-5 py-2.5 rounded-xl transition"
                  >
                    {creatingUser ? 'Menyimpan...' : 'Buat Akun'}
                  </button>
                </div>
                <p className="text-[11px] text-slate-500 mt-1">
                  Kontak otomatis dienkripsi AES-GCM-256 di server.
                </p>
              </div>
            </form>

            {createUserNotice && (
              <div
                role="status"
                className={`mt-4 rounded-xl px-4 py-2.5 text-xs sm:text-sm border ${
                  createUserNotice.type === 'success'
                    ? 'bg-status-greenSoft text-status-green border-status-green/30'
                    : 'bg-cta-terracottaSoft text-cta-terracottaDark border-cta-terracotta/30'
                }`}
              >
                {createUserNotice.text}
              </div>
            )}
          </section>

          {/* Daftar & Pencarian Eksplisit Pengguna */}
          <section className="bg-white border border-warm-border rounded-2xl p-5 sm:p-6">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 mb-4">
              <div className="flex flex-wrap items-center gap-2">
                {['siswa', 'instruktur', 'admin'].map((role) => (
                  <button
                    key={role}
                    type="button"
                    onClick={() => handleUserRoleChange(role)}
                    className={`px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-semibold capitalize transition ${
                      userRoleFilter === role && !userActiveQuery
                        ? 'bg-navy-primary text-white'
                        : 'bg-warm-canvas border border-warm-border text-navy-primary hover:bg-warm-alt'
                    }`}
                  >
                    {role}
                  </button>
                ))}
              </div>

              <form onSubmit={handleUserSearchSubmit} className="flex flex-wrap sm:flex-nowrap gap-2">
                <input
                  type="text"
                  value={userSearchInput}
                  onChange={(e) => setUserSearchInput(e.target.value)}
                  placeholder="Cari eksak login_id / kontak..."
                  className="flex-1 min-w-[210px] rounded-xl border border-warm-border bg-warm-canvas px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-navy-primary"
                />
                <button
                  type="submit"
                  disabled={usersLoading}
                  className="px-4 py-2 rounded-xl bg-navy-primary hover:bg-navy-dark text-white text-sm font-semibold transition"
                >
                  Cari
                </button>
                {userActiveQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setUserSearchInput('');
                      loadUsers({ role: userRoleFilter, q: '', page: 1 });
                    }}
                    className="px-3 py-2 rounded-xl border border-warm-border bg-warm-canvas hover:bg-warm-alt text-slate-700 text-sm font-semibold transition"
                  >
                    Reset
                  </button>
                )}
              </form>
            </div>

            {usersError && (
              <div
                role="alert"
                className="mb-4 rounded-xl bg-cta-terracottaSoft border border-cta-terracotta/30 px-4 py-2.5 text-sm text-cta-terracottaDark"
              >
                {usersError}
              </div>
            )}

            <div className="overflow-x-auto border border-warm-border rounded-xl">
              <table className="min-w-full divide-y divide-warm-border text-sm">
                <thead className="bg-warm-alt text-navy-primary">
                  <tr>
                    <th className="px-4 py-3 text-left font-semibold">Nama</th>
                    <th className="px-4 py-3 text-left font-semibold">ID Login</th>
                    <th className="px-4 py-3 text-left font-semibold">Peran</th>
                    <th className="px-4 py-3 text-left font-semibold">Kontak (Dekripsi Admin)</th>
                    <th className="px-4 py-3 text-left font-semibold">Status</th>
                    <th className="px-4 py-3 text-left font-semibold">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-warm-border bg-white">
                  {usersLoading && usersList.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                        Memuat daftar pengguna...
                      </td>
                    </tr>
                  ) : usersList.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                        Tidak ada pengguna ditemukan.
                      </td>
                    </tr>
                  ) : (
                    usersList.map((u) => (
                      <tr key={u.id} className="hover:bg-warm-canvas/70">
                        <td className="px-4 py-3 font-medium text-navy-primary">
                          {u.display_name}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-slate-700">
                          {u.login_id}
                        </td>
                        <td className="px-4 py-3 capitalize">
                          <span className="px-2.5 py-0.5 rounded-full bg-navy-soft text-navy-primary text-xs font-semibold">
                            {u.role}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-700">
                          {u.contact || <span className="text-slate-400">-</span>}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                              Number(u.is_active) === 1
                                ? 'bg-status-greenSoft text-status-green'
                                : 'bg-warm-alt text-slate-500'
                            }`}
                          >
                            {Number(u.is_active) === 1 ? 'Aktif' : 'Nonaktif'}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap items-center gap-2">
                            {u.role === 'siswa' && (
                              <button
                                type="button"
                                onClick={() => setProgressModalStudent(u)}
                                className="px-3 py-1.5 rounded-xl bg-navy-primary hover:bg-navy-dark text-white text-xs font-semibold whitespace-nowrap transition"
                              >
                                Progres &amp; Pembayaran
                              </button>
                            )}
                            {u.id !== user?.id ? (
                              <button
                                type="button"
                                onClick={() => setResetPasswordUser(u)}
                                className="px-3 py-1.5 rounded-xl border border-cta-terracotta/40 bg-cta-terracottaSoft hover:bg-cta-terracotta hover:text-white text-cta-terracottaDark text-xs font-semibold whitespace-nowrap transition"
                              >
                                Reset Password
                              </button>
                            ) : (
                              <span className="text-xs text-slate-400 italic">Akun Anda</span>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {!userActiveQuery && (
              <div className="mt-4 flex items-center justify-between text-xs sm:text-sm text-slate-600">
                <span>
                  Halaman <strong>{userPage}</strong> (maks. {PAGE_LIMIT} baris/halaman)
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={userPage <= 1 || usersLoading}
                    onClick={() =>
                      loadUsers({ role: userRoleFilter, q: '', page: Math.max(1, userPage - 1) })
                    }
                    className="px-3.5 py-1.5 rounded-xl border border-warm-border bg-warm-canvas hover:bg-warm-alt disabled:opacity-50 font-semibold text-navy-primary transition"
                  >
                    Sebelumnya
                  </button>
                  <button
                    type="button"
                    disabled={usersList.length < PAGE_LIMIT || usersLoading}
                    onClick={() => loadUsers({ role: userRoleFilter, q: '', page: userPage + 1 })}
                    className="px-3.5 py-1.5 rounded-xl border border-warm-border bg-warm-canvas hover:bg-warm-alt disabled:opacity-50 font-semibold text-navy-primary transition"
                  >
                    Berikutnya
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 3: KELAS & ANGKATAN (LAZY) */}
      {activeTab === 'classes' && (
        <div className="space-y-6">
          {/* Form Buat Kelas Baru */}
          <section className="bg-white border border-warm-border rounded-2xl p-5 sm:p-6">
            <h2 className="font-display font-bold text-navy-primary text-lg mb-4">
              Buat Kelas Baru
            </h2>

            <form onSubmit={handleCreateClass} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label htmlFor="cls-program" className="block text-xs font-semibold text-navy-primary mb-1">
                  Program Pelatihan *
                </label>
                <select
                  id="cls-program"
                  required
                  value={newClassForm.program_id}
                  onChange={(e) => setNewClassForm((p) => ({ ...p, program_id: e.target.value }))}
                  className="w-full rounded-xl border border-warm-border bg-warm-canvas px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-navy-primary"
                >
                  <option value="">-- Pilih Program --</option>
                  {programsCatalog.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="cls-instructor" className="block text-xs font-semibold text-navy-primary mb-1">
                  Instruktur Pengampu *
                </label>
                <select
                  id="cls-instructor"
                  required
                  value={newClassForm.instructor_id}
                  onChange={(e) =>
                    setNewClassForm((p) => ({ ...p, instructor_id: e.target.value }))
                  }
                  className="w-full rounded-xl border border-warm-border bg-warm-canvas px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-navy-primary"
                >
                  <option value="">-- Pilih Instruktur --</option>
                  {instructorsCatalog.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.display_name} ({i.login_id})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="cls-batch" className="block text-xs font-semibold text-navy-primary mb-1">
                  Kode Angkatan *
                </label>
                <input
                  id="cls-batch"
                  type="text"
                  required
                  value={newClassForm.batch_code}
                  onChange={(e) => setNewClassForm((p) => ({ ...p, batch_code: e.target.value }))}
                  placeholder="PK-2026-A1"
                  className="w-full rounded-xl border border-warm-border bg-warm-canvas px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-navy-primary"
                />
              </div>

              <div>
                <label htmlFor="cls-schedule" className="block text-xs font-semibold text-navy-primary mb-1">
                  Jadwal
                </label>
                <input
                  id="cls-schedule"
                  type="text"
                  value={newClassForm.schedule_text}
                  onChange={(e) =>
                    setNewClassForm((p) => ({ ...p, schedule_text: e.target.value }))
                  }
                  placeholder="Senin & Rabu, 15.00 WIB"
                  className="w-full rounded-xl border border-warm-border bg-warm-canvas px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-navy-primary"
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="cls-url" className="block text-xs font-semibold text-navy-primary mb-1">
                  Tautan Google Classroom (opsional)
                </label>
                <div className="flex flex-col sm:flex-row gap-3">
                  <input
                    id="cls-url"
                    type="text"
                    value={newClassForm.classroom_url}
                    onChange={(e) =>
                      setNewClassForm((p) => ({ ...p, classroom_url: e.target.value }))
                    }
                    placeholder="https://classroom.google.com/c/..."
                    className="flex-1 rounded-xl border border-warm-border bg-warm-canvas px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-navy-primary"
                  />
                  <button
                    type="submit"
                    disabled={creatingClass}
                    className="shrink-0 bg-navy-primary hover:bg-navy-dark disabled:opacity-60 text-white text-sm font-semibold px-5 py-2.5 rounded-xl transition"
                  >
                    {creatingClass ? 'Membuat...' : 'Buat Kelas'}
                  </button>
                </div>
              </div>
            </form>

            {createClassNotice && (
              <div
                role="status"
                className={`mt-4 rounded-xl px-4 py-2.5 text-xs sm:text-sm border ${
                  createClassNotice.type === 'success'
                    ? 'bg-status-greenSoft text-status-green border-status-green/30'
                    : 'bg-cta-terracottaSoft text-cta-terracottaDark border-cta-terracotta/30'
                }`}
              >
                {createClassNotice.text}
              </div>
            )}
          </section>

          {/* Form Tambah Siswa Angkatan (Batch maks. 8) */}
          <section className="bg-white border border-warm-border rounded-2xl p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="font-display font-bold text-navy-primary text-lg">
                  Tambah Siswa Angkatan (Batch)
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Pilih hingga <strong>8 siswa</strong> sekaligus lalu daftarkan dalam 1 transaksi batch.
                </p>
              </div>
              <span className="px-3 py-1 rounded-full bg-navy-soft text-navy-primary text-xs font-bold">
                {enrollSelectedIds.length} / {MAX_BATCH_STUDENTS} siswa dipilih
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
              <div>
                <label htmlFor="enroll-class" className="block text-xs font-semibold text-navy-primary mb-1">
                  Kelas Aktif Tujuan
                </label>
                <select
                  id="enroll-class"
                  value={enrollClassId}
                  onChange={(e) => {
                    setEnrollClassId(e.target.value);
                    setEnrollNotice(null);
                  }}
                  className="w-full rounded-xl border border-warm-border bg-warm-canvas px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-navy-primary"
                >
                  <option value="">-- Pilih Kelas Aktif --</option>
                  {activeClassOptions.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.batch_code} — {programNameMap.get(c.program_id) || c.program_id}
                    </option>
                  ))}
                </select>
              </div>

              <form onSubmit={handleSearchEnrollStudents}>
                <label htmlFor="enroll-search" className="block text-xs font-semibold text-navy-primary mb-1">
                  Cari Siswa (kosongkan untuk 20 siswa terbaru)
                </label>
                <div className="flex gap-2">
                  <input
                    id="enroll-search"
                    type="text"
                    value={enrollSearchInput}
                    onChange={(e) => setEnrollSearchInput(e.target.value)}
                    placeholder="login_id atau kontak eksak..."
                    className="flex-1 rounded-xl border border-warm-border bg-warm-canvas px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-navy-primary"
                  />
                  <button
                    type="submit"
                    disabled={enrollLoadingCandidates}
                    className="shrink-0 px-4 py-2 rounded-xl bg-navy-primary hover:bg-navy-dark text-white text-sm font-semibold transition disabled:opacity-60"
                  >
                    {enrollLoadingCandidates ? '...' : 'Cari'}
                  </button>
                </div>
              </form>
            </div>

            {enrollCandidates.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 mb-4">
                {enrollCandidates.map((stu) => {
                  const checked = enrollSelectedIds.includes(stu.id);
                  return (
                    <label
                      key={stu.id}
                      className={`flex items-start gap-2.5 rounded-xl border p-3 cursor-pointer transition text-sm ${
                        checked
                          ? 'border-cta-terracotta bg-cta-terracottaSoft/60'
                          : 'border-warm-border bg-warm-canvas hover:bg-warm-alt'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleEnrollStudent(stu.id)}
                        className="mt-0.5 rounded border-warm-border text-cta-terracotta focus:ring-cta-terracotta"
                      />
                      <div className="min-w-0">
                        <div className="font-semibold text-navy-primary truncate">
                          {stu.display_name}
                        </div>
                        <div className="text-[11px] font-mono text-slate-500 truncate">
                          {stu.login_id}
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>
            )}

            <form onSubmit={handleSubmitEnrollBatch} className="flex flex-wrap items-center gap-3">
              <button
                type="submit"
                disabled={enrollingBatch || enrollSelectedIds.length === 0 || !enrollClassId}
                className="bg-cta-terracotta hover:bg-cta-terracottaDark disabled:opacity-50 text-white text-sm font-semibold px-5 py-2.5 rounded-xl transition"
              >
                {enrollingBatch
                  ? 'Mendaftarkan...'
                  : `Daftarkan ${enrollSelectedIds.length} Siswa ke Kelas`}
              </button>
              {enrollSelectedIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setEnrollSelectedIds([])}
                  className="px-3.5 py-2 rounded-xl border border-warm-border bg-warm-canvas hover:bg-warm-alt text-sm font-semibold text-slate-700"
                >
                  Kosongkan Pilihan
                </button>
              )}
            </form>

            {enrollNotice && (
              <div
                role="status"
                className={`mt-4 rounded-xl px-4 py-2.5 text-xs sm:text-sm border ${
                  enrollNotice.type === 'success'
                    ? 'bg-status-greenSoft text-status-green border-status-green/30'
                    : 'bg-cta-terracottaSoft text-cta-terracottaDark border-cta-terracotta/30'
                }`}
              >
                {enrollNotice.text}
              </div>
            )}
          </section>

          {/* Daftar Kelas */}
          <section className="bg-white border border-warm-border rounded-2xl p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <h2 className="font-display font-bold text-navy-primary text-lg">
                Daftar Kelas
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                {[
                  { value: '', label: 'Semua' },
                  { value: 'aktif', label: 'Aktif' },
                  { value: 'selesai', label: 'Selesai' },
                  { value: 'arsip', label: 'Arsip' },
                ].map((opt) => (
                  <button
                    key={opt.value || 'all'}
                    type="button"
                    onClick={() => {
                      setClassStatusFilter(opt.value);
                      loadClasses({ status: opt.value, page: 1, includePrograms: false });
                    }}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                      classStatusFilter === opt.value
                        ? 'bg-navy-primary text-white'
                        : 'bg-warm-canvas border border-warm-border text-navy-primary hover:bg-warm-alt'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {classesError && (
              <div
                role="alert"
                className="mb-4 rounded-xl bg-cta-terracottaSoft border border-cta-terracotta/30 px-4 py-2.5 text-sm text-cta-terracottaDark"
              >
                {classesError}
              </div>
            )}

            <div className="overflow-x-auto border border-warm-border rounded-xl">
              <table className="min-w-full divide-y divide-warm-border text-sm">
                <thead className="bg-warm-alt text-navy-primary">
                  <tr>
                    <th className="px-4 py-3 text-left font-semibold">Angkatan</th>
                    <th className="px-4 py-3 text-left font-semibold">Program</th>
                    <th className="px-4 py-3 text-left font-semibold">Instruktur</th>
                    <th className="px-4 py-3 text-left font-semibold">Jadwal</th>
                    <th className="px-4 py-3 text-left font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-warm-border bg-white">
                  {classesLoading && classesList.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                        Memuat daftar kelas...
                      </td>
                    </tr>
                  ) : classesList.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                        Belum ada kelas pada filter ini.
                      </td>
                    </tr>
                  ) : (
                    classesList.map((cls) => (
                      <tr key={cls.id} className="hover:bg-warm-canvas/70">
                        <td className="px-4 py-3 font-mono text-xs font-semibold text-navy-primary">
                          {cls.batch_code}
                        </td>
                        <td className="px-4 py-3 text-slate-800">
                          {programNameMap.get(cls.program_id) || cls.program_id}
                        </td>
                        <td className="px-4 py-3 text-slate-700">
                          {instructorNameMap.get(cls.instructor_id) || cls.instructor_id}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600">
                          {cls.schedule_text || '-'}
                        </td>
                        <td className="px-4 py-3 capitalize">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                              cls.status === 'aktif'
                                ? 'bg-status-greenSoft text-status-green'
                                : 'bg-warm-alt text-slate-600'
                            }`}
                          >
                            {cls.status}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="mt-4 flex items-center justify-between text-xs sm:text-sm text-slate-600">
              <span>
                Halaman <strong>{classPage}</strong> (maks. {PAGE_LIMIT} baris/halaman)
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={classPage <= 1 || classesLoading}
                  onClick={() =>
                    loadClasses({
                      status: classStatusFilter,
                      page: Math.max(1, classPage - 1),
                      includePrograms: false,
                    })
                  }
                  className="px-3.5 py-1.5 rounded-xl border border-warm-border bg-warm-canvas hover:bg-warm-alt disabled:opacity-50 font-semibold text-navy-primary transition"
                >
                  Sebelumnya
                </button>
                <button
                  type="button"
                  disabled={classesList.length < PAGE_LIMIT || classesLoading}
                  onClick={() =>
                    loadClasses({
                      status: classStatusFilter,
                      page: classPage + 1,
                      includePrograms: false,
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
      )}

      {/* TAB 4: PENERBITAN & CARI SERTIFIKAT (LAZY) */}
      {activeTab === 'certificates' && (
        <div className="space-y-6">
          <AdminCertIssuePanel
            onIssuedSuccess={handleIssuedCertificatesSuccess}
            onUnauthorized={handleUnauthorized}
            onMetricBadge={handleMetricBadge}
          />

          <section className="bg-white border border-warm-border rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="font-display font-bold text-navy-primary text-lg">
                Cari & Daftar Sertifikat
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Pencarian eksak nomor sertifikat via indeks unik (1 Read D1) atau pagination maks. 20 baris.
              </p>
            </div>

            <form onSubmit={handleCertSearchSubmit} className="flex flex-wrap sm:flex-nowrap gap-2">
              <input
                type="text"
                value={certSearchInput}
                onChange={(e) => setCertSearchInput(e.target.value)}
                placeholder="Nomor sertifikat eksak..."
                className="flex-1 min-w-[220px] rounded-xl border border-warm-border bg-warm-canvas px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-navy-primary"
              />
              <button
                type="submit"
                disabled={certsLoading}
                className="px-4 py-2 rounded-xl bg-navy-primary hover:bg-navy-dark text-white text-sm font-semibold transition"
              >
                Cari
              </button>
              {certActiveQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setCertSearchInput('');
                    loadCertificates({ certNumber: '', page: 1 });
                  }}
                  className="px-3 py-2 rounded-xl border border-warm-border bg-warm-canvas hover:bg-warm-alt text-slate-700 text-sm font-semibold transition"
                >
                  Reset
                </button>
              )}
            </form>
          </div>

          {certsError && (
            <div
              role="alert"
              className="rounded-xl bg-cta-terracottaSoft border border-cta-terracotta/30 px-4 py-2.5 text-sm text-cta-terracottaDark"
            >
              {certsError}
            </div>
          )}

          <div className="overflow-x-auto border border-warm-border rounded-xl">
            <table className="min-w-full divide-y divide-warm-border text-sm">
              <thead className="bg-warm-alt text-navy-primary">
                <tr>
                  <th className="px-4 py-3 text-left font-semibold">Nomor Sertifikat</th>
                  <th className="px-4 py-3 text-left font-semibold">Nama Lulusan</th>
                  <th className="px-4 py-3 text-left font-semibold">Program</th>
                  <th className="px-4 py-3 text-left font-semibold">Tanggal Terbit</th>
                  <th className="px-4 py-3 text-left font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-warm-border bg-white">
                {certsLoading && certsList.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                      Memuat daftar sertifikat...
                    </td>
                  </tr>
                ) : certsList.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                      {certActiveQuery
                        ? `Sertifikat "${certActiveQuery}" tidak ditemukan.`
                        : 'Belum ada sertifikat yang diterbitkan.'}
                    </td>
                  </tr>
                ) : (
                  certsList.map((cert) => {
                    const snapshot = parseJsonSafe(cert.program_snapshot_json, {});
                    return (
                      <tr key={cert.id} className="hover:bg-warm-canvas/70">
                        <td className="px-4 py-3 font-mono text-xs font-semibold text-navy-primary">
                          {cert.cert_number}
                        </td>
                        <td className="px-4 py-3 font-medium text-slate-800">
                          {cert.graduate_name}
                        </td>
                        <td className="px-4 py-3 text-slate-700 text-xs">
                          {snapshot?.program_name || snapshot?.name || '-'}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600">
                          {formatDateId(cert.issued_at)}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                              cert.status === 'valid'
                                ? 'bg-status-greenSoft text-status-green'
                                : 'bg-cta-terracottaSoft text-cta-terracottaDark'
                            }`}
                          >
                            {cert.status === 'valid' ? 'Valid' : 'Dicabut'}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {!certActiveQuery && (
            <div className="flex items-center justify-between text-xs sm:text-sm text-slate-600">
              <span>
                Halaman <strong>{certPage}</strong> (maks. {PAGE_LIMIT} baris/halaman)
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={certPage <= 1 || certsLoading}
                  onClick={() => loadCertificates({ certNumber: '', page: Math.max(1, certPage - 1) })}
                  className="px-3.5 py-1.5 rounded-xl border border-warm-border bg-warm-canvas hover:bg-warm-alt disabled:opacity-50 font-semibold text-navy-primary transition"
                >
                  Sebelumnya
                </button>
                <button
                  type="button"
                  disabled={certsList.length < PAGE_LIMIT || certsLoading}
                  onClick={() => loadCertificates({ certNumber: '', page: certPage + 1 })}
                  className="px-3.5 py-1.5 rounded-xl border border-warm-border bg-warm-canvas hover:bg-warm-alt disabled:opacity-50 font-semibold text-navy-primary transition"
                >
                  Berikutnya
                </button>
              </div>
            </div>
          )}
          </section>
        </div>
      )}

      {/* TAB 5: KONTEN PUBLIK & PUBLIKASI EDGE (LAZY) */}
      {activeTab === 'contents' && (
        <AdminPublicContentPanel
          publishVersion={summary?.public_publish_version ?? 1}
          onPublishedSuccess={handlePublishedSuccess}
          onUnauthorized={handleUnauthorized}
          onMetricBadge={handleMetricBadge}
        />
      )}

      {/* TAB 6: PENGATURAN SITUS (IDENTITAS LEMBAGA, LOGO & FAVICON) */}
      {activeTab === 'branding' && (
        <AdminBrandingPanel
          onPublishedSuccess={handlePublishedSuccess}
          onUnauthorized={handleUnauthorized}
          onMetricBadge={handleMetricBadge}
        />
      )}

      {/* TAB 7: AUDIT KUOTA D1 IN-MEMORY (0 READ D1) */}
      {activeTab === 'audit' && <AdminQuotaAuditPanel />}

      {progressModalStudent && (
        <AdminStudentProgressModal
          student={progressModalStudent}
          onClose={() => setProgressModalStudent(null)}
        />
      )}

      {resetPasswordUser && (
        <AdminResetPasswordModal
          targetUser={resetPasswordUser}
          onClose={() => setResetPasswordUser(null)}
          onResetSuccess={(resetData) => {
            if (!resetData?.user_id) return;
            setUsersList((prev) =>
              prev.map((row) =>
                row.id === resetData.user_id
                  ? {
                      ...row,
                      row_version: resetData.row_version ?? Number(row.row_version || 1) + 1,
                    }
                  : row
              )
            );
          }}
          onUnauthorized={handleUnauthorized}
          onMetricBadge={handleMetricBadge}
        />
      )}
    </PortalLayout>
  );
}
