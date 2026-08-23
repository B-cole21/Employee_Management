const TIME_ZONE = 'Africa/Addis_Ababa';
const LOCALE_DATE = 'en-US';
const LOCALE_WEEKDAY = 'en-US';
const LOCALE_TIME_DISPLAY = 'en-US';

const TIME_FORMAT_12H = {
  timeZone: TIME_ZONE,
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
};

const TIME_FORMAT_12H_SECONDS = {
  ...TIME_FORMAT_12H,
  second: '2-digit',
};

const GREGORIAN_MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

/** Format a Date (or parseable input) as 12-hour time in Ethiopia */
export function formatTime12(input, { seconds = false } = {}) {
  const d = parseToDate(input);
  if (!d) return '\u2014';
  try {
    return new Intl.DateTimeFormat(LOCALE_TIME_DISPLAY, seconds ? TIME_FORMAT_12H_SECONDS : TIME_FORMAT_12H).format(d);
  } catch {
    return d.toLocaleTimeString(LOCALE_TIME_DISPLAY, {
      timeZone: TIME_ZONE,
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
      ...(seconds ? { second: '2-digit' } : {}),
    });
  }
}

/** Alias — formats a Date as 12-hour EAT time. */
export function formatEthTimeFromDate(input) {
  return formatTime12(input);
}

/** @returns {Date|null} */
export function parseToDate(input) {
  if (input == null || input === '') return null;
  if (input instanceof Date) {
    return Number.isNaN(input.getTime()) ? null : input;
  }
  const s = String(input).trim();
  if (!s) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const dt = new Date(`${s}T12:00:00+03:00`);
    return Number.isNaN(dt.getTime()) ? null : dt;
  }
  const dt = new Date(s);
  return Number.isNaN(dt.getTime()) ? null : dt;
}

export function parseGregorianIso(iso) {
  const d = parseToDate(iso);
  if (!d) return null;
  return {
    year: d.getFullYear(),
    month: d.getMonth() + 1,
    day: d.getDate(),
  };
}

export function toGregorianIso(year, month, day) {
  const mm = String(month).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  return `${year}-${mm}-${dd}`;
}

/** Normalize Gregorian YYYY-MM */
export function normalizeEthiopianYearMonth(input) {
  if (input == null || input === '') return '';
  const m = String(input).trim().match(/^(\d{4})-(0[1-9]|1[0-2])$/);
  return m ? `${m[1]}-${m[2]}` : '';
}

/** Gregorian YYYY-MM → readable label, e.g. "January 2026" */
export function formatYearMonthEthiopic(yearMonth) {
  const ym = normalizeEthiopianYearMonth(yearMonth);
  if (!ym) return yearMonth == null || yearMonth === '' ? '\u2014' : String(yearMonth);
  const [y, m] = ym.split('-').map(Number);
  const name = GREGORIAN_MONTH_NAMES[m - 1] || '';
  return name ? `${name} ${y}` : ym;
}

/** Identity — Gregorian year/month passthrough */
export function gregorianYearMonthToEthiopian(yearMonth) {
  const ym = normalizeEthiopianYearMonth(yearMonth);
  return ym ? (() => { const [y, m] = ym.split('-').map(Number); return { year: y, month: m }; })() : null;
}

/** Identity — Gregorian year/month passthrough */
export function gregorianDateToEthiopian(date) {
  const d = parseToDate(date);
  if (!d) return null;
  return { year: d.getFullYear(), month: d.getMonth() + 1, day: d.getDate() };
}

export function gregorianIsoToEthiopian(iso) {
  return gregorianDateToEthiopian(iso);
}

/** Current Gregorian year/month for payroll period pickers */
export function getInitialEthiopianPayrollPeriod() {
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() + 1 };
}

/** Parse API error/message text: replace embedded YYYY-MM with labels */
export function formatMessageYearMonths(text) {
  if (text == null || text === '') return text;
  return String(text).replace(/\b(\d{4})-(0[1-9]|1[0-2])\b/g, (match) => formatYearMonthEthiopic(match));
}

export function todayGregorianIso() {
  const n = new Date();
  return toGregorianIso(n.getFullYear(), n.getMonth() + 1, n.getDate());
}

/** Compare two YYYY-MM-DD ISO strings. Returns -1, 0, or 1. */
export function compareGregorianIso(a, b) {
  if (!a && !b) return 0;
  if (!a) return -1;
  if (!b) return 1;
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

export function todayEthiopian() {
  const d = new Date();
  return { year: d.getFullYear(), month: d.getMonth() + 1, day: d.getDate() };
}

/** Format a Gregorian date as a readable string. */
export function formatEthDate(input, opts = {}) {
  const { style = 'long' } = opts;
  const d = parseToDate(input);
  if (!d) return '\u2014';
  try {
    const iso = new Intl.DateTimeFormat('en-CA', {
      timeZone: TIME_ZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(d);
    if (!iso) return '\u2014';
    const [y, m, day] = iso.split('-').map(Number);
    const monthName = GREGORIAN_MONTH_NAMES[m - 1] || '';
    if (style === 'long') {
      return `${monthName} ${day}, ${y}`;
    }
    if (style === 'short') {
      return `${monthName.slice(0, 3)} ${day}, ${y}`;
    }
    return `${y}-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  } catch {
    return d.toLocaleDateString(LOCALE_DATE, {
      timeZone: TIME_ZONE,
      year: 'numeric',
      month: style === 'short' ? 'short' : 'long',
      day: 'numeric',
    });
  }
}

/** Date and time in Ethiopia (Addis Ababa) */
export function formatEthDateTime(input, opts = {}) {
  const d = parseToDate(input);
  if (!d) return '\u2014';
  const datePart = formatEthDate(d, { style: 'long' });
  const timePart = formatTime12(d);
  return `${datePart}, ${timePart}`;
}

/** Gregorian YYYY-MM-DD + HH:mm in Ethiopia (EAT) → ISO-8601 UTC */
export function gregorianDateTimeToIso(dateIso, timeHHmm) {
  if (!dateIso || !timeHHmm) return '';
  const parts = String(timeHHmm).trim().split(':');
  const h = Number(parts[0]);
  const m = Number(parts[1] ?? 0);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return '';
  const pad = (n) => String(n).padStart(2, '0');
  const d = new Date(`${String(dateIso).slice(0, 10)}T${pad(h)}:${pad(m)}:00+03:00`);
  return Number.isNaN(d.getTime()) ? '' : d.toISOString();
}

/** English weekday in Ethiopia timezone */
export function formatWeekdayEn(input, style = 'long') {
  const d = parseToDate(input);
  if (!d) return '';
  try {
    return new Intl.DateTimeFormat(LOCALE_WEEKDAY, {
      weekday: style,
      timeZone: TIME_ZONE,
    }).format(d);
  } catch {
    return d.toLocaleDateString(LOCALE_WEEKDAY, { weekday: style });
  }
}

/** e.g. "Monday, January 14, 2026" */
export function formatEthDateWithWeekday(input) {
  const d = parseToDate(input);
  if (!d) return '\u2014';
  const weekday = formatWeekdayEn(d, 'long');
  return weekday ? `${weekday}, ${formatEthDate(d)}` : formatEthDate(d);
}

/** ISO instant → date in EAT, clock time, and Gregorian parts */
export function isoToEthiopianDateTimeParts(iso) {
  if (!iso) return { dateIso: '', time: '', eth: null };
  const d = parseToDate(iso);
  if (!d) return { dateIso: '', time: '', eth: null };

  let dateIso = '';
  let time = '';
  try {
    dateIso = new Intl.DateTimeFormat('en-CA', {
      timeZone: TIME_ZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(d);
    const raw = new Intl.DateTimeFormat('en-GB', {
      timeZone: TIME_ZONE,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(d);
    time = raw.replace('.', ':').slice(0, 5);
  } catch {
    dateIso = toGregorianIso(d.getFullYear(), d.getMonth() + 1, d.getDate());
    time = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }

  const eth = dateIso
    ? { year: Number(dateIso.slice(0, 4)), month: Number(dateIso.slice(5, 7)), day: Number(dateIso.slice(8, 10)) }
    : null;
  return { dateIso, time, eth };
}

/** Format HH:mm (24h storage) as 12-hour label (EAT) */
export function formatEthTime(timeHHmm) {
  if (!timeHHmm) return '\u2014';
  const iso = gregorianDateTimeToIso(todayGregorianIso(), timeHHmm);
  if (!iso) return timeHHmm;
  return formatTime12(iso);
}

/** Clock-in/out time from API (HH:mm) → readable EAT label */
export function formatEthClockTime(hhmm) {
  if (hhmm == null || hhmm === '' || hhmm === '\u2014') return '\u2014';
  const raw = String(hhmm).trim();
  if (!/^\d{1,2}:\d{2}/.test(raw)) return raw;
  return formatEthTime(raw.slice(0, 5));
}

/** Allowed window e.g. 08:00\u201310:00 */
export function formatEthClockWindow(start, end) {
  if (!start && !end) return '\u2014';
  if (start && end) return `${formatEthClockTime(start)} \u2013 ${formatEthClockTime(end)} (EAT)`;
  return formatEthClockTime(start || end);
}

/** Like formatEthClockWindow but without the "(EAT)" suffix */
export function formatClockWindowPlain(start, end) {
  if (!start && !end) return '\u2014';
  if (start && end) return `${formatEthClockTime(start)} \u2013 ${formatEthClockTime(end)}`;
  return formatEthClockTime(start || end);
}

/** Live clock snapshot — Ethiopia (EAT + Gregorian date) */
export function formatEthNow() {
  const now = new Date();
  return {
    time: formatTime12(now, { seconds: true }),
    date: formatEthDate(now),
    dateWithWeekday: formatEthDateWithWeekday(now),
  };
}

/** Minimum age for employees (HR forms). */
export const MIN_EMPLOYEE_AGE_YEARS = 18;

/** Gregorian ISO bounds for date of birth */
export function getEmployeeDobGregorianBounds() {
  let todayIso;
  try {
    todayIso = new Intl.DateTimeFormat('en-CA', {
      timeZone: TIME_ZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  } catch {
    todayIso = todayGregorianIso();
  }
  const [y, m, d] = todayIso.split('-').map(Number);
  return {
    max: toGregorianIso(y - MIN_EMPLOYEE_AGE_YEARS, m, d),
    min: toGregorianIso(y - 100, m, d),
  };
}

/** Year range for date pickers (Gregorian years) */
export function ethiopianYearOptions(aroundYear = null, opts = {}) {
  const now = new Date();
  const currentYear = now.getFullYear();
  const maxY = opts.maxYear ?? currentYear;
  const minY = opts.minYear ?? Math.max(1, maxY - 80);
  const center = aroundYear != null ? Number(aroundYear) : maxY;
  const start = Math.min(Math.max(center, minY), maxY);
  const years = [];
  for (let y = start; y >= minY; y -= 1) {
    years.push(y);
  }
  return years;
}

export function gregorianIsoToEthiopianYearMonth(isoDate) {
  const parts = String(isoDate).match(/^(\d{4})-(\d{2})-\d{2}/);
  if (!parts) return null;
  return `${parts[1]}-${parts[2]}`;
}

// ── Gregorian stubs for former Ethiopian calendar exports ──────────────

/** Gregorian month names array (0-indexed) */
export const ETHIOPIAN_MONTHS = GREGORIAN_MONTH_NAMES.map((name, i) => ({
  num: i + 1,
  name,
}));

/** Identity — Gregorian YYYY-MM from (year, month) */
export function ethiopianMonthToGregorianYearMonth(year, month) {
  return `${String(year)}-${String(month).padStart(2, '0')}`;
}

/** Gregorian month label e.g. "January 2026" */
export function formatEthiopianMonthLabel(year, month) {
  const m = Number(month);
  if (m >= 1 && m <= 12) {
    return `${GREGORIAN_MONTH_NAMES[m - 1]} ${year}`;
  }
  return String(year);
}
