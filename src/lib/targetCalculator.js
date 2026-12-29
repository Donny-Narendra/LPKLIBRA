/**
 * Mesin kalkulasi murni (100% Client-Side, 0 Read/Write D1) untuk
 * halaman Admin "Kalkulator Target & Simulasi Omzet" LPK Libra.
 */

export const MAX_DAILY_SESSIONS = 4;
export const MAX_STUDENTS_PER_SESSION = 8;
export const HOURS_PER_MEETING = 2;
export const MEETINGS_PER_BATCH = 12;

export const DEFAULT_SIMULATION_STATE = {
  workingDays: 21,
  instructorFeePerHour: 10000,
  fixedCosts: {
    electricity: 400000,
    internet: 160000,
    aiSubscription: 200000,
  },
  sessions: {
    perkantoran: 2,
    robotika: 0,
    bisnis_erp: 0,
  },
  fees: {
    perkantoran: 500000,
    robotika: 300000,
    bisnis_erp: 750000,
  },
  avgStudentsPerSession: 6,
  targetNetProfit: 15000000,
};

export const SCENARIO_PRESETS = [
  {
    id: 'morning-office',
    label: '2 Sesi Pagi Rutin (Office)',
    description: '2 Office, 0 Robotika, 0 ERP',
    sessions: { perkantoran: 2, robotika: 0, bisnis_erp: 0 },
  },
  {
    id: 'dominant-office',
    label: '4 Sesi Dominan Office',
    description: '3 Office, 1 Robotika, 0 ERP',
    sessions: { perkantoran: 3, robotika: 1, bisnis_erp: 0 },
  },
  {
    id: 'balanced-four',
    label: '4 Sesi Seimbang',
    description: '2 Office, 1 Robotika, 1 ERP',
    sessions: { perkantoran: 2, robotika: 1, bisnis_erp: 1 },
  },
  {
    id: 'business-focus',
    label: '4 Sesi Fokus Bisnis',
    description: '1 Office, 1 Robotika, 2 ERP',
    sessions: { perkantoran: 1, robotika: 1, bisnis_erp: 2 },
  },
];

export const TARGET_PROFIT_PRESETS = [8000000, 12000000, 15000000, 20000000];

export const PROGRAM_META = [
  {
    key: 'perkantoran',
    label: 'Perkantoran (Office)',
    shortLabel: 'Office',
    colorClass: 'bg-navy-primary',
    badgeClass: 'bg-navy-soft text-navy-primary',
  },
  {
    key: 'robotika',
    label: 'Robotika',
    shortLabel: 'Robotika',
    colorClass: 'bg-cta-honey',
    badgeClass: 'bg-cta-honeySoft text-cta-terracottaDark',
  },
  {
    key: 'bisnis_erp',
    label: 'Aplikasi Bisnis / ERP',
    shortLabel: 'Bisnis/ERP',
    colorClass: 'bg-cta-terracotta',
    badgeClass: 'bg-cta-terracottaSoft text-cta-terracottaDark',
  },
];

export function formatRupiah(value) {
  const num = Number.isFinite(Number(value)) ? Math.round(Number(value)) : 0;
  const sign = num < 0 ? '-' : '';
  return `${sign}Rp ${Math.abs(num).toLocaleString('id-ID')}`;
}

export function formatDecimalId(value, maxFractionDigits = 2) {
  const num = Number.isFinite(Number(value)) ? Number(value) : 0;
  return num.toLocaleString('id-ID', {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxFractionDigits,
  });
}

export function sanitizeSimulationState(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const workingDays = Math.min(23, Math.max(20, Math.round(Number(src.workingDays) || 21)));
  const instructorFeePerHour = Math.max(0, Math.round(Number(src.instructorFeePerHour ?? 10000) || 0));

  const fixedCosts = {
    electricity: Math.max(0, Math.round(Number(src.fixedCosts?.electricity ?? 400000) || 0)),
    internet: Math.max(0, Math.round(Number(src.fixedCosts?.internet ?? 160000) || 0)),
    aiSubscription: Math.max(0, Math.round(Number(src.fixedCosts?.aiSubscription ?? 200000) || 0)),
  };

  let pOffice = Math.min(MAX_DAILY_SESSIONS, Math.max(0, Math.round(Number(src.sessions?.perkantoran ?? 2) || 0)));
  let pRobot = Math.min(MAX_DAILY_SESSIONS, Math.max(0, Math.round(Number(src.sessions?.robotika ?? 0) || 0)));
  let pErp = Math.min(MAX_DAILY_SESSIONS, Math.max(0, Math.round(Number(src.sessions?.bisnis_erp ?? 0) || 0)));

  // Pastikan total sesi tidak melebihi MAX_DAILY_SESSIONS
  let overflow = pOffice + pRobot + pErp - MAX_DAILY_SESSIONS;
  if (overflow > 0) {
    const cutErp = Math.min(pErp, overflow);
    pErp -= cutErp;
    overflow -= cutErp;
    const cutRobot = Math.min(pRobot, overflow);
    pRobot -= cutRobot;
    overflow -= cutRobot;
    pOffice = Math.max(0, pOffice - overflow);
  }

  const fees = {
    perkantoran: Math.max(0, Math.round(Number(src.fees?.perkantoran ?? 500000) || 0)),
    robotika: Math.max(0, Math.round(Number(src.fees?.robotika ?? 300000) || 0)),
    bisnis_erp: Math.max(0, Math.round(Number(src.fees?.bisnis_erp ?? 750000) || 0)),
  };

  const avgStudentsPerSession = Math.min(
    MAX_STUDENTS_PER_SESSION,
    Math.max(1, Number(src.avgStudentsPerSession ?? 6) || 6)
  );
  const targetNetProfit = Math.max(0, Math.round(Number(src.targetNetProfit ?? 15000000) || 0));

  return {
    workingDays,
    instructorFeePerHour,
    fixedCosts,
    sessions: {
      perkantoran: pOffice,
      robotika: pRobot,
      bisnis_erp: pErp,
    },
    fees,
    avgStudentsPerSession,
    targetNetProfit,
  };
}

/**
 * Hitung simulasi maju (forward simulation) berdasarkan parameter aktif.
 */
export function calculateForwardSimulation(state) {
  const { workingDays, instructorFeePerHour, fixedCosts, sessions, fees, avgStudentsPerSession } =
    state;

  const batchesPerSlot = workingDays / MEETINGS_PER_BATCH;
  const totalSessions = sessions.perkantoran + sessions.robotika + sessions.bisnis_erp;

  const programBreakdown = PROGRAM_META.map((prog) => {
    const slotCount = sessions[prog.key] || 0;
    const fee = fees[prog.key] || 0;
    const students = slotCount * batchesPerSlot * avgStudentsPerSession;
    const revenue = students * fee;
    return {
      ...prog,
      sessions: slotCount,
      fee,
      students,
      revenue,
    };
  });

  const totalStudents = programBreakdown.reduce((sum, item) => sum + item.students, 0);
  const totalRevenue = programBreakdown.reduce((sum, item) => sum + item.revenue, 0);

  const weightedAvgFee =
    totalSessions > 0
      ? (sessions.perkantoran * fees.perkantoran +
          sessions.robotika * fees.robotika +
          sessions.bisnis_erp * fees.bisnis_erp) /
        totalSessions
      : (fees.perkantoran + fees.robotika + fees.bisnis_erp) / 3;

  const fixedCostTotal =
    fixedCosts.electricity + fixedCosts.internet + fixedCosts.aiSubscription;
  const instructorCostPerMeeting = HOURS_PER_MEETING * instructorFeePerHour;
  const instructorCostTotal = totalSessions * workingDays * instructorCostPerMeeting;
  const totalCost = fixedCostTotal + instructorCostTotal;

  const netProfit = totalRevenue - totalCost;
  const netMarginPct = totalRevenue > 0 ? (netProfit / totalRevenue) * 100 : 0;
  const bepStudents = weightedAvgFee > 0 ? Math.ceil(totalCost / weightedAvgFee) : 0;
  const maxMonthlyStudentsCurrentSlots = totalSessions * batchesPerSlot * MAX_STUDENTS_PER_SESSION;

  const occupancyTable = [
    { key: 'conservative', label: 'Konservatif (50%)', rate: 0.5, studentsPerSession: 4 },
    { key: 'healthy', label: 'Target Sehat (75%)', rate: 0.75, studentsPerSession: 6 },
    { key: 'full', label: 'Kapasitas Penuh (100%)', rate: 1.0, studentsPerSession: 8 },
  ].map((tier) => {
    const tierStudents = totalSessions * batchesPerSlot * tier.studentsPerSession;
    const tierRevenue = tierStudents * weightedAvgFee;
    const tierNetProfit = tierRevenue - totalCost;
    const tierMarginPct = tierRevenue > 0 ? (tierNetProfit / tierRevenue) * 100 : 0;
    return {
      ...tier,
      students: tierStudents,
      revenue: tierRevenue,
      totalCost,
      netProfit: tierNetProfit,
      marginPct: tierMarginPct,
    };
  });

  return {
    batchesPerSlot,
    totalSessions,
    programBreakdown,
    totalStudents,
    totalRevenue,
    weightedAvgFee,
    fixedCostTotal,
    instructorCostPerMeeting,
    instructorCostTotal,
    totalCost,
    netProfit,
    netMarginPct,
    bepStudents,
    maxMonthlyStudentsCurrentSlots,
    occupancyTable,
  };
}

/**
 * Hitung mundur (reverse calculator) dari target laba bersih bulanan.
 */
export function calculateReverseTarget(state, forward) {
  const { workingDays, instructorFeePerHour, targetNetProfit } = state;
  const { fixedCostTotal, weightedAvgFee, batchesPerSlot, totalStudents } = forward;

  const sessionEvaluations = [];
  for (let s = 1; s <= MAX_DAILY_SESSIONS; s += 1) {
    const totalCost = fixedCostTotal + s * workingDays * HOURS_PER_MEETING * instructorFeePerHour;
    const requiredRevenue = targetNetProfit + totalCost;
    const requiredStudents =
      weightedAvgFee > 0 ? Math.ceil(requiredRevenue / weightedAvgFee) : 0;
    const maxCapacityStudents = s * batchesPerSlot * MAX_STUDENTS_PER_SESSION;
    const feasible = weightedAvgFee > 0 && requiredStudents <= maxCapacityStudents;
    const exactAvgPerSession =
      s * batchesPerSlot > 0 ? requiredStudents / (s * batchesPerSlot) : 0;
    const ceilAvgPerSession = Math.ceil(exactAvgPerSession);

    sessionEvaluations.push({
      sessions: s,
      totalCost,
      requiredRevenue,
      requiredStudents,
      maxCapacityStudents,
      feasible,
      exactAvgPerSession,
      ceilAvgPerSession,
    });
  }

  const chosen =
    sessionEvaluations.find((item) => item.feasible) ||
    sessionEvaluations[sessionEvaluations.length - 1];

  const maxSingleRoomCapacity =
    MAX_DAILY_SESSIONS * batchesPerSlot * MAX_STUDENTS_PER_SESSION;
  const overCapacity = !chosen.feasible;
  const currentDiffStudents = Math.round(totalStudents) - chosen.requiredStudents;

  return {
    chosen,
    evaluations: sessionEvaluations,
    overCapacity,
    maxSingleRoomCapacity,
    currentDiffStudents,
    weightedAvgFee,
  };
}

/**
 * Memetakan daftar kelas aktif D1 menjadi alokasi sesi (maks. 4) & rata-rata siswa/sesi
 * untuk tombol "Terapkan ke Simulator".
 */
export function mapActiveClassesToSimulator(d1Payload) {
  const classes = Array.isArray(d1Payload?.active_classes) ? d1Payload.active_classes : [];
  const counts = { perkantoran: 0, robotika: 0, bisnis_erp: 0 };

  let totalAssigned = 0;
  for (const cls of classes) {
    if (totalAssigned >= MAX_DAILY_SESSIONS) break;
    const track = cls?.track_code;
    if (track === 'perkantoran' || track === 'robotika' || track === 'bisnis_erp') {
      counts[track] += 1;
      totalAssigned += 1;
    } else {
      counts.perkantoran += 1;
      totalAssigned += 1;
    }
  }

  const rawAvg = Number(d1Payload?.summary?.avg_students_per_class);
  const clampedAvg = Number.isFinite(rawAvg) && rawAvg > 0
    ? Math.min(MAX_STUDENTS_PER_SESSION, Math.max(1, Math.round(rawAvg)))
    : 6;

  return {
    sessions: counts,
    avgStudentsPerSession: clampedAvg,
  };
}
