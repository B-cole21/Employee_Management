'use strict';

const ETHIOPIAN_MONTH_NAMES = [
  'Meskerem', 'Tikimt', 'Hidar', 'Tahsas', 'Tir',
  'Yakatit', 'Magabit', 'Miazia', 'Ginbot', 'Sene',
  'Hamle', 'Nehase', 'Pagume',
];

const GREGORIAN_MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

/** Normalize a Gregorian YYYY-MM string */
function normalizeYearMonth(input) {
  if (input == null || input === '') return '';
  const m = String(input).trim().match(/^(\d{4})-(0[1-9]|1[0-2])$/);
  return m ? `${m[1]}-${m[2]}` : '';
}

/** Gregorian year + month → { start, end } YYYY-MM-DD */
function gregorianMonthRange(gregYear, gregMonth) {
  const y = Number(gregYear);
  const m = Number(gregMonth);
  if (!Number.isFinite(y) || !Number.isFinite(m) || m < 1 || m > 12) {
    return { start: null, end: null };
  }
  const start = `${y}-${String(m).padStart(2, '0')}-01`;
  const next = new Date(y, m, 1);
  const end = new Date(next - 1).toISOString().slice(0, 10);
  return { start, end };
}

/** Payroll period key "YYYY-MM" → Gregorian month label (e.g. "January 2026") */
function formatYearMonthEthiopic(yearMonth) {
  const ym = normalizeYearMonth(yearMonth);
  if (!ym) return yearMonth == null || yearMonth === '' ? '\u2014' : String(yearMonth);
  const [y, m] = ym.split('-').map(Number);
  const monthName = GREGORIAN_MONTHS[m - 1] || '';
  return monthName ? `${monthName} ${y}` : ym;
}

/** Replace Gregorian YYYY-MM tokens in API error/notification text */
function formatMessageYearMonths(text) {
  if (text == null || text === '') return text;
  return String(text).replace(/\b(20\d{2})-(0[1-9]|1[0-2])\b/g, (match) => formatYearMonthEthiopic(match));
}

/** Ethiopian month label — identity passthrough (Gregorian, kept for API compat) */
function formatEthiopianYearMonthLabel(ethYear, ethMonth) {
  const m = Number(ethMonth);
  const name = GREGORIAN_MONTHS[m >= 1 && m <= 12 ? m - 1 : 0] || '';
  return name ? `${name} ${ethYear}` : String(ethYear);
}

/** Ethiopian YYYY-MM → Gregorian YYYY-MM — identity passthrough */
function ethiopianMonthToGregorianYearMonthStr(ethYear, ethMonth) {
  return `${Number(ethYear)}-${String(Number(ethMonth)).padStart(2, '0')}`;
}

/** Gregorian ISO date (YYYY-MM-DD) → { year, month } Gregorian parts */
function gregorianIsoToEthiopianYearMonth(isoDate) {
  if (!isoDate) return null;
  const parts = String(isoDate).match(/^(\d{4})-(\d{2})-\d{2}/);
  if (!parts) return null;
  return { year: Number(parts[1]), month: Number(parts[2]) };
}

module.exports = {
  gregorianMonthRange,
  ethiopianMonthToGregorianYearMonthStr,
  gregorianIsoToEthiopianYearMonth,
  formatYearMonthEthiopic,
  formatMessageYearMonths,
  formatEthiopianYearMonthLabel,
  normalizeYearMonth,
  ETHIOPIAN_MONTH_NAMES,
};
