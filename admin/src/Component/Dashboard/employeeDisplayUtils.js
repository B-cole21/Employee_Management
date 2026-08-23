/** Shared labels/formatters for employee fields (matches employees table). */

import { getSalaryPolicyLabel } from '../../utils/salaryPolicy';
import { formatEtb } from '../../utils/currency';
import { formatEthDate } from '../../utils/dateUtils';

export const fmt = (v) => (v != null && String(v).trim() !== '' ? String(v) : '—');

export const fmtGender = (g) =>
  g === 'male' ? 'Male' : g === 'female' ? 'Female' : fmt(g);

export const fmtSalaryPolicy = (p) => getSalaryPolicyLabel(p) || fmt(p);

export const fmtRole = (r) =>
  ({
    ADMIN: 'Admin',
    HR_MANAGER: 'HR Manager',
    PAYROLL_OFFICER: 'Payroll Officer',
    EMPLOYEE: 'Employee',
  }[r] || fmt(r));

export const fmtDate = (dateString) => formatEthDate(dateString);

export const fmtMoney = (n) =>
  n != null && !Number.isNaN(Number(n)) ? formatEtb(n) : '—';

export const fmtBool = (v) => (v === true || v === 1 ? 'Yes' : v === false || v === 0 ? 'No' : '—');
