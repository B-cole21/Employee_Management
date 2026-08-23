/**
 * Payroll period helpers:
 * - All values are Gregorian YYYY-MM.
 * - Pickers show Gregorian months/years.
 * - APIs expect Gregorian YYYY-MM (backend uses DATE_FORMAT(date, '%Y-%m') queries).
 */

import {
  formatYearMonthEthiopic,
  gregorianYearMonthToEthiopian,
  getInitialEthiopianPayrollPeriod,
  gregorianDateToEthiopian,
} from './dateUtils';

export {
  formatYearMonthEthiopic,
  gregorianYearMonthToEthiopian,
  getInitialEthiopianPayrollPeriod,
};

/** Convert Gregorian picker (gcYear, gcMonth) → API params */
export function payrollApiParams(gcYear, gcMonth) {
  const y = Number(gcYear);
  const m = Number(gcMonth);
  if (!y || m < 1 || m > 12) return { month: '', year: '', yearMonth: '', label: '' };
  const yearMonth = `${y}-${String(m).padStart(2, '0')}`;
  return {
    month: String(m).padStart(2, '0'),
    year: String(y),
    yearMonth,
    label: formatYearMonthEthiopic(yearMonth),
  };
}

/** Gregorian YYYY-MM → { year, month } */
export const ethiopianFromPayrollYearMonth = (gcYearMonth) => {
  const p = String(gcYearMonth).match(/^(\d{4})-(0[1-9]|1[0-2])$/);
  if (!p) return null;
  return { year: Number(p[1]), month: Number(p[2]) };
};

export { formatMessageYearMonths } from './dateUtils';
