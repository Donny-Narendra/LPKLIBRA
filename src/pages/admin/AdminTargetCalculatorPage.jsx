import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import PortalLayout from '../../components/PortalLayout';
import TargetForwardPanel from '../../components/admin/TargetForwardPanel';
import TargetReversePanel from '../../components/admin/TargetReversePanel';
import TargetD1RealizationPanel from '../../components/admin/TargetD1RealizationPanel';
import { portalGet } from '../../lib/portalApi';
import {
  PORTAL_STORAGE_PREFIX,
  clearAllPortalCaches,
} from '../../lib/portalStorage';
import {
  DEFAULT_SIMULATION_STATE,
  MAX_DAILY_SESSIONS,
  calculateForwardSimulation,
  calculateReverseTarget,
  mapActiveClassesToSimulator,
  sanitizeSimulationState,
} from '../../lib/targetCalculator';

const SIM_STORAGE_KEY = `${PORTAL_STORAGE_PREFIX}admin_target_sim`;
const D1_SESSION_KEY = `${PORTAL_STORAGE_PREFIX}admin_target_d1_classes`;

function BackDashboardIcon() {
  return (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={1.9} viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6A2.25 2.25 0 0 1 6 3.75h2.25A2.25 2.25 0 0 1 10.5 6v2.25a2.25 2.25 0 0 1-2.25 2.25H6a2.25 2.25 0 0 1-2.25-2.25V6ZM3.75 15.75A2.25 2.25 0 0 1 6 13.5h2.25a2.25 2.25 0 0 1 2.25 2.25V18a2.25 2.25 0 0 1-2.25 2.25H6A2.25 2.25 0 0 1 3.75 18v-2.25ZM13.5 6a2.25 2.25 0 0 1 2.25-2.25H18A2.25 2.25 0 0 1 20.25 6v2.25A2.25 2.25 0 0 1 18 10.5h-2.25a2.25 2.25 0 0 1-2.25-2.25V6ZM13.5 15.75a2.25 2.25 0 0 1 2.25-2.25H18a2.25 2.25 0 0 1 2.25 2.25V18A2.25 2.25 0 0 1 18 20.25h-2.25A2.25 2.25 0 0 1 13.5 18v-2.25Z" />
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

function readStoredSimulation() {
  if (typeof window === 'undefined') return DEFAULT_SIMULATION_STATE;
  try {
    const raw = window.localStorage.getItem(SIM_STORAGE_KEY);
    if (!raw) return DEFAULT_SIMULATION_STATE;
    return sanitizeSimulationState(JSON.parse(raw));
  } catch {
    return DEFAULT_SIMULATION_STATE;
  }
}

function readStoredD1Snapshot() {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(D1_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && parsed.summary ? parsed : null;
  } catch {
    return null;
  }
}

export default function AdminTargetCalculatorPage({ user, onLogoutComplete }) {
  const navigate = useNavigate();

  const [sim, setSim] = useState(() => readStoredSimulation());
  const [d1Data, setD1Data] = useState(() => readStoredD1Snapshot());
  const [d1Loading, setD1Loading] = useState(false);
  const [d1Error, setD1Error] = useState('');
  const [appliedNotice, setAppliedNotice] = useState('');

  // Simpan pengaturan simulasi ke localStorage secara lokal (0 network, 0 Read/Write D1).
  useEffect(() => {
    try {
      window.localStorage.setItem(SIM_STORAGE_KEY, JSON.stringify(sim));
    } catch {
      // Abaikan error kuota storage browser
    }
  }, [sim]);

  const forward = useMemo(() => calculateForwardSimulation(sim), [sim]);
  const reverse = useMemo(() => calculateReverseTarget(sim, forward), [sim, forward]);

  function handleApplyPreset(sessions) {
    setAppliedNotice('');
    setSim((prev) =>
      sanitizeSimulationState({
        ...prev,
        sessions: { ...sessions },
      })
    );
  }

  function handleStepSession(programKey, delta) {
    setAppliedNotice('');
    setSim((prev) => {
      const currentTotal =
        prev.sessions.perkantoran + prev.sessions.robotika + prev.sessions.bisnis_erp;
      const currentVal = prev.sessions[programKey] || 0;
      const nextVal = currentVal + delta;
      if (nextVal < 0) return prev;
      if (delta > 0 && currentTotal >= MAX_DAILY_SESSIONS) return prev;
      return sanitizeSimulationState({
        ...prev,
        sessions: {
          ...prev.sessions,
          [programKey]: nextVal,
        },
      });
    });
  }

  function handleTargetChange(nextTarget) {
    setSim((prev) =>
      sanitizeSimulationState({
        ...prev,
        targetNetProfit: nextTarget,
      })
    );
  }

  function handleResetDefault() {
    setAppliedNotice('');
    setSim(DEFAULT_SIMULATION_STATE);
    try {
      window.localStorage.removeItem(SIM_STORAGE_KEY);
    } catch {
      // Abaikan error storage
    }
  }

  async function handleFetchActiveClasses() {
    if (d1Loading) return;
    setD1Loading(true);
    setD1Error('');
    setAppliedNotice('');

    const res = await portalGet('/api/admin/target-calculator/active-classes');
    if (res.status === 401) {
      clearAllPortalCaches();
      if (typeof onLogoutComplete === 'function') {
        onLogoutComplete();
      }
      navigate('/login', { replace: true });
      return;
    }

    if (!res.ok || !res.data?.summary) {
      setD1Error(
        res.error || 'Gagal menarik realisasi kelas aktif dari Cloudflare D1.'
      );
      setD1Loading(false);
      return;
    }

    const payload = {
      active_classes: Array.isArray(res.data.active_classes)
        ? res.data.active_classes
        : [],
      summary: res.data.summary,
      meta: {
        rows_read: Number(res.data.meta?.rows_read ?? res.d1Reads ?? 0),
        rows_written: 0,
      },
    };

    setD1Data(payload);
    try {
      window.sessionStorage.setItem(D1_SESSION_KEY, JSON.stringify(payload));
    } catch {
      // Abaikan error sessionStorage
    }
    setD1Loading(false);
  }

  function handleApplyD1ToSimulator() {
    if (!d1Data) return;
    const mapped = mapActiveClassesToSimulator(d1Data);
    setSim((prev) =>
      sanitizeSimulationState({
        ...prev,
        sessions: mapped.sessions,
        avgStudentsPerSession: mapped.avgStudentsPerSession,
      })
    );
    const totalMapped =
      mapped.sessions.perkantoran + mapped.sessions.robotika + mapped.sessions.bisnis_erp;
    setAppliedNotice(
      `Simulator diperbarui mengikuti realisasi D1: ${totalMapped} sesi/hari (${mapped.sessions.perkantoran} Office, ${mapped.sessions.robotika} Robotika, ${mapped.sessions.bisnis_erp} ERP) dengan rata-rata ${mapped.avgStudentsPerSession} siswa/sesi.`
    );
  }

  const navItems = [
    {
      id: 'dashboard',
      label: 'Beranda Admin',
      shortLabel: 'Admin',
      icon: <BackDashboardIcon />,
      to: '/portal/admin',
    },
    {
      id: 'profile',
      label: 'Profil & Keamanan',
      shortLabel: 'Profil',
      icon: <ProfileIcon />,
      to: '/admin/profil',
    },
  ];

  const syncBadgeText = d1Data
    ? `D1: ${d1Data.meta?.rows_read ?? 0} Read • 0 Write`
    : '0 Read D1 • Client-Side';

  return (
    <PortalLayout
      user={user}
      title="Kalkulator Target & Simulasi Omzet"
      subtitle="Simulasi kapasitas kelas, hitung mundur target laba bersih, dan perbandingan opsional kelas aktif D1."
      navItems={navItems}
      activeTab="simulasi-target"
      syncBadgeText={syncBadgeText}
      onLogoutComplete={onLogoutComplete}
    >
      <div className="space-y-6">
        {/* Bar Aksi Ringkas */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-warm-border rounded-2xl px-4 py-3 shadow-sm">
          <div className="text-xs text-slate-600">
            Pengaturan simulasi tersimpan otomatis di browser Anda (<strong>0 Read / 0 Write D1</strong>).
          </div>
          <button
            type="button"
            onClick={handleResetDefault}
            className="inline-flex items-center px-3 py-1.5 rounded-xl border border-warm-border bg-warm-canvas hover:bg-warm-alt text-navy-primary text-xs font-bold transition"
          >
            Reset ke Bawaan
          </button>
        </div>

        {/* Bagian A: Simulasi Maju */}
        <TargetForwardPanel
          sim={sim}
          forward={forward}
          onUpdateSim={(updater) =>
            setSim((prev) => sanitizeSimulationState(updater(prev)))
          }
          onApplyPreset={handleApplyPreset}
          onStepSession={handleStepSession}
        />

        {/* Bagian B: Reverse Calculator */}
        <TargetReversePanel
          sim={sim}
          forward={forward}
          reverse={reverse}
          onTargetChange={handleTargetChange}
        />

        {/* Bagian C: Realisasi Kelas Aktif D1 (Opsional On-Demand) */}
        <TargetD1RealizationPanel
          d1Data={d1Data}
          loading={d1Loading}
          error={d1Error}
          requiredStudents={reverse.chosen.requiredStudents}
          onFetch={handleFetchActiveClasses}
          onApplyToSimulator={handleApplyD1ToSimulator}
          appliedNotice={appliedNotice}
        />
      </div>
    </PortalLayout>
  );
}
