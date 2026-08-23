'use strict';

const TIME_ZONE = 'Africa/Addis_Ababa';

function localTodayEAT(d = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
}

function eatMinutesNow(d = new Date()) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: TIME_ZONE,
      hour: 'numeric',
      minute: 'numeric',
      hour12: false,
    })
      .formatToParts(d)
      .filter((p) => p.type !== 'literal')
      .map((p) => [p.type, Number(p.value)])
  );
  return (parts.hour || 0) * 60 + (parts.minute || 0);
}

function normalizeDateInput(dateInput) {
  if (!dateInput) return localTodayEAT();
  if (typeof dateInput === 'string') return String(dateInput).slice(0, 10);
  if (dateInput instanceof Date) return localTodayEAT(dateInput);
  return localTodayEAT();
}

async function isEmployeeOnApprovedLeave(pool, employeeId, dateInput) {
  const dateStr = normalizeDateInput(dateInput);
  const [rows] = await pool.execute(
    `SELECT id, leave_type, start_date, end_date FROM leave_requests
     WHERE employee_id = ? AND status = 'approved'
       AND start_date <= ? AND (end_date IS NULL OR end_date >= ?)
     LIMIT 1`,
    [Number(employeeId), dateStr, dateStr]
  );
  if (!rows[0]) return { onLeave: false };
  return {
    onLeave: true,
    leaveType: rows[0].leave_type,
    startDate: rows[0].start_date,
    endDate: rows[0].end_date,
  };
}

const CLOCK_DISABLED_FLAGS = { canClockIn: false, canClockOut: false };

const ON_LEAVE_CLOCK_FLAGS = {
  ...CLOCK_DISABLED_FLAGS,
  onApprovedLeave: true,
};

/** Weekly rest day: Sunday (0 = Sunday in JavaScript Date). */
const SATURDAY_BREAK_WEEKDAY = 0;

const SATURDAY_BREAK_FLAGS = {
  ...CLOCK_DISABLED_FLAGS,
  isSaturdayBreak: true,
};

function isSaturdayBreakDay(dateInput) {
  const d =
    typeof dateInput === 'string'
      ? new Date(`${String(dateInput).slice(0, 10)}T12:00:00`)
      : dateInput instanceof Date
        ? dateInput
        : new Date();
  return d.getDay() === SATURDAY_BREAK_WEEKDAY;
}

/** SQL DATE / DATETIME → YYYY-MM-DD in Ethiopia (avoids UTC day shift from toISOString). */
function sqlDateToEatIso(val) {
  if (val == null || val === '') return '';
  if (val instanceof Date) {
    if (Number.isNaN(val.getTime())) return '';
    try {
      return new Intl.DateTimeFormat('en-CA', {
        timeZone: TIME_ZONE,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(val);
    } catch {
      return val.toISOString().slice(0, 10);
    }
  }
  return String(val).slice(0, 10);
}

function normalizeAttendanceDate(row) {
  return sqlDateToEatIso(row?.date);
}

function listAllDaysInMonth(yearMonth) {
  const [y, m] = yearMonth.split('-').map(Number);
  const days = [];
  const cursor = new Date(y, m - 1, 1);
  while (cursor.getMonth() === m - 1) {
    days.push(localToday(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }
  return days;
}

function inferYearMonthFromRows(rows) {
  if (!rows?.length) return null;
  const d = normalizeAttendanceDate(rows[0]);
  return d.length >= 7 ? d.slice(0, 7) : null;
}

/**
 * Ensures each Sunday in the month counts as present for attendance-based payroll.
 * Preserves leave_approved / leave on Sunday; overrides absent, late, half_day, or missing rows.
 * Respects auto_mark_saturdays flag — if false, skips Sunday expansion entirely.
 */
function _markPresent(byDate, date, notes) {
  const existing = byDate.get(date);
  const st = (existing?.status || '').toLowerCase();
  if (st === 'leave_approved' || st === 'leave') return;
  if (existing) {
    byDate.set(date, { ...existing, status: 'present', notes: existing.notes || notes });
  } else {
    byDate.set(date, { date, status: 'present', check_in: null, check_out: null, notes });
  }
}

function expandAttendanceWithSaturdayBreaks(rows, yearMonth, config = null, closedDays = []) {
  if (!yearMonth) return rows || [];
  const autoMarkSaturdays = config?.auto_mark_saturdays !== false;
  if (!autoMarkSaturdays) return rows || [];
  const byDate = new Map();
  for (const r of rows || []) {
    byDate.set(normalizeAttendanceDate(r), r);
  }
  const closedSet = new Set(closedDays.map(cd => typeof cd === 'string' ? cd : cd.date));
  for (const date of listAllDaysInMonth(yearMonth)) {
    if (!byDate.has(date) && !closedSet.has(date)) {
      byDate.set(date, { date, status: 'absent', check_in: null, check_out: null, notes: 'Auto-marked absent' });
    }
  }

  for (const cd of closedDays) {
    _markPresent(byDate, typeof cd === 'string' ? cd : cd.date, 'Company closed day');
  }
  return [...byDate.values()].sort((a, b) =>
    normalizeAttendanceDate(a).localeCompare(normalizeAttendanceDate(b))
  );
}

const normIn = (s) => {
  if (!s) return 'present';
  const v = String(s).toLowerCase();
  if (v.includes('half')) return 'half_day';
  return ['present', 'absent', 'late', 'leave'].includes(v) ? v : 'present';
};

const normOut = (s) => {
  const key = (s || '').toLowerCase();
  return (
    {
      present: 'Present',
      absent: 'Absent',
      late: 'Late',
      half_day: 'Half Day',
      leave: 'Leave',
      leave_approved: 'Leave',
    }[key] || 'Present'
  );
};

const toMinutes = (t) => {
  if (!t) return null;
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
};

const computeClockFlags = (s, now, row, options = {}) => {
  if (options.blockClock) {
    return { ...CLOCK_DISABLED_FLAGS, ...options.flags };
  }

  const hasIn = !!row?.check_in;
  const hasOut = !!row?.check_out;
  if (hasOut) {
    return { canClockIn: false, canClockOut: false };
  }

  const restrictionsEnabled = s.enable_time_restrictions !== 'false';
  if (!restrictionsEnabled) {
    return {
      canClockIn: !hasIn,
      canClockOut: hasIn && !hasOut,
    };
  }

  const currentMinutes = eatMinutesNow(now);
  const inStart = toMinutes(s.clock_in_start || '08:00');
  const inEnd = toMinutes(s.clock_in_end || '10:00');
  const outStart = toMinutes(s.clock_out_start || '17:00');
  const outEnd = toMinutes(s.clock_out_end || '19:00');

  const inWindow = currentMinutes >= inStart && currentMinutes <= inEnd;
  const outWindow = currentMinutes >= outStart && currentMinutes <= outEnd;

  const canClockIn = !hasIn && inWindow;
  const canClockOut = hasIn && !hasOut && outWindow;

  return { canClockIn, canClockOut };
};

/** Today in Ethiopia (Africa/Addis_Ababa) as YYYY-MM-DD */
const localToday = localTodayEAT;

function expandAttendanceForPayrollSync(rows, yearMonth, config = null, closedDays = []) {
  if (!yearMonth) return rows || [];
  return expandAttendanceWithSaturdayBreaks(rows, yearMonth, config, closedDays);
}

async function expandAttendanceForPayroll(pool, rows, yearMonth, config = null, closedDays = []) {
  return expandAttendanceForPayrollSync(rows, yearMonth, config, closedDays);
}

async function getSettings(pool) {
  const [rows] = await pool.execute('SELECT setting_key, setting_value FROM admin_settings');
  return Object.fromEntries(
    rows.map((r) => [String(r.setting_key).trim(), r.setting_value])
  );
}

/** Format a DB timestamp or Date as HH:mm in Ethiopia (EAT). */
function formatTimeEAT(input) {
  if (input == null || input === '') return null;
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) return null;
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: TIME_ZONE,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    })
      .format(d)
      .replace('.', ':')
      .slice(0, 5);
  } catch {
    return null;
  }
}

function normClockTime(value, fallback) {
  if (value == null || value === '') return fallback;
  const t = String(value).trim();
  const match = t.match(/^(\d{1,2}):(\d{2})/);
  if (!match) return fallback;
  return `${match[1].padStart(2, '0')}:${match[2]}`;
}

/**
 * Present vs late on clock-in (EAT minutes).
 * Example: window 3:00–5:00, late from 4:00 → 3:30 Present, 4:30 Late.
 */
function resolveClockInStatus(settings, currentMinutes, restrictionsEnabled = true) {
  if (!restrictionsEnabled) return 'present';
  const inStart = toMinutes(settings.clock_in_start || '08:00');
  const inEnd = toMinutes(settings.clock_in_end || '10:00');
  const lateStart = toMinutes(settings.late_threshold || '09:00');

  if (currentMinutes >= inStart && currentMinutes <= inEnd) {
    if (lateStart <= inEnd && currentMinutes >= lateStart) return 'late';
    return 'present';
  }
  return 'present';
}

/** Clock windows for employee UI — always read fresh from admin_settings */
function publicClockSettings(s) {
  const raw = s || {};
  return {
    clock_in_start: normClockTime(raw.clock_in_start, '08:00'),
    clock_in_end: normClockTime(raw.clock_in_end, '10:00'),
    clock_out_start: normClockTime(raw.clock_out_start, '17:00'),
    clock_out_end: normClockTime(raw.clock_out_end, '19:00'),
    late_threshold: normClockTime(raw.late_threshold, '09:00'),
    early_leave_threshold: normClockTime(raw.early_leave_threshold, '17:00'),
    enable_time_restrictions: raw.enable_time_restrictions ?? 'true',
  };
}

async function getEmployeeSalaryPolicy(pool, employeeId) {
  const [rows] = await pool.execute(
    'SELECT salary_policy FROM employees WHERE emp_id = ? LIMIT 1',
    [employeeId]
  );
  return rows[0]?.salary_policy || 'ATTENDANCE_BASED';
}

async function isAttendanceMonthLocked(pool, employeeId, date) {
  const yearMonth = String(date).slice(0, 7);
  const [rows] = await pool.execute(
    `SELECT status FROM attendance_monthly_approval
     WHERE employee_id = ? AND \`year_month\` = ? LIMIT 1`,
    [Number(employeeId), yearMonth]
  );
  return rows[0]?.status === 'approved';
}

module.exports = {
  CLOCK_DISABLED_FLAGS,
  ON_LEAVE_CLOCK_FLAGS,
  SATURDAY_BREAK_FLAGS,
  SATURDAY_BREAK_WEEKDAY,
  isSaturdayBreakDay,
  listAllDaysInMonth,
  normalizeAttendanceDate,
  inferYearMonthFromRows,
  expandAttendanceWithSaturdayBreaks,
  expandAttendanceForPayroll,
  expandAttendanceForPayrollSync,
  normIn,
  normOut,
  toMinutes,
  computeClockFlags,
  localToday,
  eatMinutesNow,
  formatTimeEAT,
  sqlDateToEatIso,
  getSettings,
  normClockTime,
  resolveClockInStatus,
  publicClockSettings,
  getEmployeeSalaryPolicy,
  isAttendanceMonthLocked,
  isEmployeeOnApprovedLeave,
};
