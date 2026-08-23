'use strict';

/**
 * Descriptive leave types for employees/HR.
 * Payroll still uses PAID | UNPAID | SICK via approved_leave_type.
 */
const LEAVE_TYPES = [
  {
    code: 'ANNUAL',
    label: 'Annual Leave (Vacation)',
    shortLabel: 'Annual',
    description: 'Planned time off using your annual leave balance. Salary is not deducted.',
    payrollCategory: 'PAID',
    group: 'Paid & protected',
  },
  {
    code: 'SICK',
    label: 'Sick / Medical Leave',
    shortLabel: 'Sick',
    description: 'Illness, injury, or medical appointments. Attach a doctor’s note when you can.',
    payrollCategory: 'SICK',
    group: 'Paid & protected',
  },
  {
    code: 'PERSONAL',
    label: 'Personal / Emergency Leave',
    shortLabel: 'Personal',
    description: 'Urgent personal matters (family emergency, official errand). Usually counts as paid leave.',
    payrollCategory: 'PAID',
    group: 'Paid & protected',
  },
  {
    code: 'MATERNITY',
    label: 'Maternity Leave',
    shortLabel: 'Maternity',
    description: 'Leave before and after childbirth, per company policy and applicable law.',
    payrollCategory: 'PAID',
    group: 'Family & life events',
  },
  {
    code: 'PATERNITY',
    label: 'Paternity Leave',
    shortLabel: 'Paternity',
    description: 'Leave for new fathers or partners after birth or adoption.',
    payrollCategory: 'PAID',
    group: 'Family & life events',
  },
  {
    code: 'BEREAVEMENT',
    label: 'Bereavement / Compassionate Leave',
    shortLabel: 'Bereavement',
    description: 'Death or serious illness of a close family member. Explain relationship in the reason.',
    payrollCategory: 'PAID',
    group: 'Family & life events',
  },
  {
    code: 'STUDY',
    label: 'Study / Training Leave',
    shortLabel: 'Study',
    description: 'Exams, courses, or professional training. HR may approve as unpaid if not covered by policy.',
    payrollCategory: 'UNPAID',
    group: 'Unpaid time off',
  },
  {
    code: 'UNPAID',
    label: 'Leave Without Pay',
    shortLabel: 'Unpaid',
    description: 'Time off without salary. These days are deducted from your payslip.',
    payrollCategory: 'UNPAID',
    group: 'Unpaid time off',
  },
  {
    code: 'OTHER',
    label: 'Other (describe below)',
    shortLabel: 'Other',
    description: 'Any leave not listed above. Give full details in the reason field.',
    payrollCategory: 'PAID',
    group: 'Other',
  },
  {
    code: 'PERMANENT',
    label: 'Permanent Leave / Separation',
    shortLabel: 'Permanent',
    description: 'Leaving the organization or long-term leave with no return date. Only a start date is required.',
    payrollCategory: 'UNPAID',
    group: 'Separation',
    permanent: true,
  },
];

const LEGACY_TO_CODE = {
  PAID: 'ANNUAL',
  UNPAID: 'UNPAID',
  SICK: 'SICK',
  sick: 'SICK',
  casual: 'PERSONAL',
  annual: 'ANNUAL',
  maternity: 'MATERNITY',
  paternity: 'PATERNITY',
  other: 'OTHER',
};

const BY_CODE = Object.fromEntries(LEAVE_TYPES.map((t) => [t.code, t]));

const VALID_LEAVE_TYPE_CODES = LEAVE_TYPES.map((t) => t.code);

const PAYROLL_CATEGORIES = ['PAID', 'UNPAID', 'SICK'];

const PAYROLL_LABELS = {
  PAID: 'Paid leave (no salary deduction)',
  UNPAID: 'Unpaid leave (salary deducted)',
  SICK: 'Sick / medical leave (no salary deduction)',
};

function normalizeLeaveTypeCode(raw) {
  const key = String(raw || '').trim();
  if (!key) return null;
  const upper = key.toUpperCase();
  if (BY_CODE[upper]) return upper;
  if (LEGACY_TO_CODE[key]) return LEGACY_TO_CODE[key];
  if (LEGACY_TO_CODE[upper]) return LEGACY_TO_CODE[upper];
  return null;
}

function getLeaveTypeMeta(code) {
  const normalized = normalizeLeaveTypeCode(code);
  return normalized ? BY_CODE[normalized] : null;
}

function getLeaveTypeLabel(code) {
  const meta = getLeaveTypeMeta(code);
  if (meta) return meta.label;
  const upper = String(code || '').toUpperCase();
  if (PAYROLL_LABELS[upper]) return PAYROLL_LABELS[upper];
  return String(code || '—');
}

/** Payroll bucket for entitlements and payslip (PAID | UNPAID | SICK). */
function getPayrollCategory(code) {
  const normalized = normalizeLeaveTypeCode(code);
  if (normalized && BY_CODE[normalized]) {
    return BY_CODE[normalized].payrollCategory;
  }
  const upper = String(code || '').toUpperCase();
  if (PAYROLL_CATEGORIES.includes(upper)) return upper;
  return 'PAID';
}

function resolvePayrollCategory(approvedLeaveType, requestedLeaveType) {
  const appr = String(approvedLeaveType || '').toUpperCase();
  if (PAYROLL_CATEGORIES.includes(appr)) return appr;
  return getPayrollCategory(requestedLeaveType || approvedLeaveType);
}

function isPermanentLeaveType(code) {
  const meta = getLeaveTypeMeta(code);
  return !!(meta && meta.permanent);
}

function formatLeavePeriod(startDate, endDate, leaveType) {
  const start = startDate || '—';
  if (isPermanentLeaveType(leaveType) || endDate == null || endDate === '') {
    return `${start} → Ongoing (permanent)`;
  }
  return `${start} → ${endDate}`;
}

/** Approved leave days counted within a calendar year (handles NULL total_days / permanent). */
function leaveDaysUsedInYear(row, year) {
  const yearNum = Number(year) || new Date().getFullYear();
  const yearStart = `${yearNum}-01-01`;
  const yearEnd = `${yearNum}-12-31`;
  const startStr = row.start_date;
  if (!startStr || startStr > yearEnd) return 0;

  if (row.total_days != null && row.total_days !== '' && row.end_date) {
    const td = Number(row.total_days);
    if (Number.isFinite(td) && td > 0) {
      const start = startStr > yearStart ? startStr : yearStart;
      const end = row.end_date < yearEnd ? row.end_date : yearEnd;
      const s = new Date(start);
      const e = new Date(end);
      if (e < s) return 0;
      return Math.min(td, Math.ceil((e - s) / 86400000) + 1);
    }
  }

  const start = startStr > yearStart ? startStr : yearStart;
  const end = row.end_date
    ? (row.end_date < yearEnd ? row.end_date : yearEnd)
    : yearEnd;
  const s = new Date(start);
  const e = new Date(end);
  if (e < s) return 0;
  return Math.ceil((e - s) / 86400000) + 1;
}

function formatLeaveDays(totalDays, leaveType, endDate) {
  if (isPermanentLeaveType(leaveType) || endDate == null || endDate === '') {
    return 'Permanent';
  }
  if (totalDays == null) return '—';
  const n = Number(totalDays);
  return n === 1 ? '1 day' : `${n} days`;
}

module.exports = {
  LEAVE_TYPES,
  VALID_LEAVE_TYPE_CODES,
  PAYROLL_CATEGORIES,
  PAYROLL_LABELS,
  normalizeLeaveTypeCode,
  getLeaveTypeMeta,
  getLeaveTypeLabel,
  getPayrollCategory,
  resolvePayrollCategory,
  isPermanentLeaveType,
  formatLeavePeriod,
  formatLeaveDays,
  leaveDaysUsedInYear,
};
