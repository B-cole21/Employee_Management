/** Descriptive leave types — keep in sync with server/modules/core/leaveTypes.js */

import { formatEthDate } from '../utils/dateUtils';

export const LEAVE_TYPES = [
  {
    code: 'ANNUAL',
    label: 'Annual Leave (Vacation)',
    description: 'Planned time off using your annual leave balance. Salary is not deducted.',
    payrollCategory: 'PAID',
    group: 'Paid & protected',
    color: { bg: '#dcfce7', color: '#16a34a' },
  },
  {
    code: 'SICK',
    label: 'Sick / Medical Leave',
    description: 'Illness, injury, or medical appointments. Attach a doctor’s note when you can.',
    payrollCategory: 'SICK',
    group: 'Paid & protected',
    color: { bg: '#dbeafe', color: '#2563eb' },
  },
  {
    code: 'PERSONAL',
    label: 'Personal / Emergency Leave',
    description: 'Urgent personal matters (family emergency, official errand). Usually counts as paid leave.',
    payrollCategory: 'PAID',
    group: 'Paid & protected',
    color: { bg: '#e0e7ff', color: '#4f46e5' },
  },
  {
    code: 'MATERNITY',
    label: 'Maternity Leave',
    description: 'Leave before and after childbirth, per company policy.',
    payrollCategory: 'PAID',
    group: 'Family & life events',
    color: { bg: '#fce7f3', color: '#be185d' },
  },
  {
    code: 'PATERNITY',
    label: 'Paternity Leave',
    description: 'Leave for new fathers or partners after birth or adoption.',
    payrollCategory: 'PAID',
    group: 'Family & life events',
    color: { bg: '#ede9fe', color: '#7c3aed' },
  },
  {
    code: 'BEREAVEMENT',
    label: 'Bereavement / Compassionate Leave',
    description: 'Death or serious illness of a close family member.',
    payrollCategory: 'PAID',
    group: 'Family & life events',
    color: { bg: '#f3f4f6', color: '#374151' },
  },
  {
    code: 'STUDY',
    label: 'Study / Training Leave',
    description: 'Exams, courses, or training. HR may approve as unpaid if not covered by policy.',
    payrollCategory: 'UNPAID',
    group: 'Unpaid time off',
    color: { bg: '#ffedd5', color: '#c2410c' },
  },
  {
    code: 'UNPAID',
    label: 'Leave Without Pay',
    description: 'Time off without salary. These days are deducted from your payslip.',
    payrollCategory: 'UNPAID',
    group: 'Unpaid time off',
    color: { bg: '#fee2e2', color: '#dc2626' },
  },
  {
    code: 'OTHER',
    label: 'Other (describe below)',
    description: 'Any leave not listed. Give full details in the reason field.',
    payrollCategory: 'PAID',
    group: 'Other',
    color: { bg: '#f1f5f9', color: '#64748b' },
  },
  {
    code: 'PERMANENT',
    label: 'Permanent Leave / Separation',
    description: 'Leaving the organization or long-term leave with no return date. Only a start date is required.',
    payrollCategory: 'UNPAID',
    group: 'Separation',
    permanent: true,
    color: { bg: '#1e293b', color: '#f8fafc' },
  },
];

export const LEAVE_TYPE_GROUPS = [
  { id: 'Paid & protected', label: 'Paid & protected leave' },
  { id: 'Family & life events', label: 'Family & life events' },
  { id: 'Unpaid time off', label: 'Unpaid time off' },
  { id: 'Separation', label: 'Separation' },
  { id: 'Other', label: 'Other' },
];

const BY_CODE = Object.fromEntries(LEAVE_TYPES.map((t) => [t.code, t]));

const LEGACY = {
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

export function normalizeLeaveTypeCode(raw) {
  const key = String(raw || '').trim();
  if (!key) return null;
  const upper = key.toUpperCase();
  if (BY_CODE[upper]) return upper;
  if (LEGACY[key]) return LEGACY[key];
  if (LEGACY[upper]) return LEGACY[upper];
  return null;
}

export function getLeaveTypeLabel(code) {
  const norm = normalizeLeaveTypeCode(code);
  if (norm && BY_CODE[norm]) return BY_CODE[norm].label;
  const u = String(code || '').toUpperCase();
  if (u === 'PAID') return 'Paid leave';
  if (u === 'UNPAID') return 'Unpaid leave';
  if (u === 'SICK') return 'Sick leave';
  return String(code || '—');
}

export function getLeaveTypeDescription(code) {
  const norm = normalizeLeaveTypeCode(code);
  return norm && BY_CODE[norm] ? BY_CODE[norm].description : '';
}

export function getLeaveTypeColor(code) {
  const norm = normalizeLeaveTypeCode(code);
  if (norm && BY_CODE[norm]) return BY_CODE[norm].color;
  const u = String(code || '').toUpperCase();
  if (u === 'PAID') return { bg: '#dcfce7', color: '#16a34a' };
  if (u === 'UNPAID') return { bg: '#fee2e2', color: '#dc2626' };
  if (u === 'SICK') return { bg: '#dbeafe', color: '#2563eb' };
  return { bg: '#f1f5f9', color: '#64748b' };
}

export function getPayrollCategoryLabel(code) {
  const norm = normalizeLeaveTypeCode(code);
  const cat = norm && BY_CODE[norm] ? BY_CODE[norm].payrollCategory : String(code || '').toUpperCase();
  if (cat === 'PAID') return 'Paid (no deduction)';
  if (cat === 'SICK') return 'Sick / medical (no deduction)';
  if (cat === 'UNPAID') return 'Unpaid (salary deducted)';
  return cat;
}

export const DEFAULT_LEAVE_TYPE = 'ANNUAL';

export function isPermanentLeaveType(code) {
  const norm = normalizeLeaveTypeCode(code);
  return norm === 'PERMANENT';
}

export function formatLeavePeriod(startDate, endDate, leaveType) {
  const start = startDate ? formatEthDate(startDate) : '—';
  if (isPermanentLeaveType(leaveType) || !endDate) {
    return `${start} → Ongoing (permanent)`;
  }
  return `${start} → ${formatEthDate(endDate)}`;
}

export function formatLeaveDays(totalDays, leaveType, endDate) {
  if (isPermanentLeaveType(leaveType) || !endDate) return 'Permanent';
  if (totalDays == null || totalDays === '') return '—';
  const n = Number(totalDays);
  return n === 1 ? '1 day' : `${n} days`;
}
