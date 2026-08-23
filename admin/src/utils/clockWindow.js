/** Client-side EAT clock windows (matches server attendanceHelpers.computeClockFlags). */

const TIME_ZONE = 'Africa/Addis_Ababa';

const DEFAULT_CLOCK_SETTINGS = {
  clock_in_start: '08:00',
  clock_in_end: '10:00',
  clock_out_start: '17:00',
  clock_out_end: '19:00',
  enable_time_restrictions: 'true',
};

/** Match server attendanceHelpers.normClockTime (HH:mm). */
export function normClockTime(value, fallback) {
  if (value == null || value === '') return fallback;
  const t = String(value).trim();
  const match = t.match(/^(\d{1,2}):(\d{2})/);
  if (!match) return fallback;
  return `${match[1].padStart(2, '0')}:${match[2]}`;
}

function toMinutes(t) {
  if (!t) return null;
  const [h, m] = String(t).trim().slice(0, 5).split(':').map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
  return h * 60 + m;
}

/** Current minutes since midnight in Ethiopia (EAT). */
export function eatMinutesNow(date = new Date()) {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: TIME_ZONE,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(date);
    const h = Number(parts.find((p) => p.type === 'hour')?.value ?? 0);
    const m = Number(parts.find((p) => p.type === 'minute')?.value ?? 0);
    return h * 60 + m;
  } catch {
    return date.getHours() * 60 + date.getMinutes();
  }
}

export function normalizeClockSettings(settings) {
  const s = settings || {};
  return {
    clock_in_start: normClockTime(s.clock_in_start, DEFAULT_CLOCK_SETTINGS.clock_in_start),
    clock_in_end: normClockTime(s.clock_in_end, DEFAULT_CLOCK_SETTINGS.clock_in_end),
    clock_out_start: normClockTime(s.clock_out_start, DEFAULT_CLOCK_SETTINGS.clock_out_start),
    clock_out_end: normClockTime(s.clock_out_end, DEFAULT_CLOCK_SETTINGS.clock_out_end),
    enable_time_restrictions: s.enable_time_restrictions ?? DEFAULT_CLOCK_SETTINGS.enable_time_restrictions,
  };
}

export function computeClockWindowFlags(settings, att, now = new Date()) {
  const s = normalizeClockSettings(settings);
  const hasIn = !!att?.clockIn;
  const hasOut = !!att?.clockOut;

  const currentMinutes = eatMinutesNow(now);
  const inStart = toMinutes(s.clock_in_start);
  const inEnd = toMinutes(s.clock_in_end);
  const outStart = toMinutes(s.clock_out_start);
  const outEnd = toMinutes(s.clock_out_end);
  const inWindow = currentMinutes >= inStart && currentMinutes <= inEnd;
  const outWindow = currentMinutes >= outStart && currentMinutes <= outEnd;

  if (hasOut) {
    return { canClockIn: false, canClockOut: false, inWindow, outWindow };
  }

  if (s.enable_time_restrictions === 'false') {
    return {
      canClockIn: !hasIn,
      canClockOut: hasIn && !hasOut,
      inWindow,
      outWindow,
    };
  }

  const canClockIn = !hasIn && inWindow;
  const canClockOut = hasIn && !hasOut && outWindow;

  return { canClockIn, canClockOut, inWindow, outWindow };
}

/**
 * UI state for clock buttons — only show actions during the matching allowed window (EAT).
 */
export function getClockWindowUiState(settings, att, now = new Date()) {
  const s = normalizeClockSettings(settings);
  const hasIn = !!att?.clockIn;
  const hasOut = !!att?.clockOut;
  const restrictionsOn = s.enable_time_restrictions !== 'false';
  const flags = computeClockWindowFlags(s, att, now);
  const { inWindow, outWindow } = flags;
  const currentMinutes = eatMinutesNow(now);
  const inStart = toMinutes(s.clock_in_start);
  const inEnd = toMinutes(s.clock_in_end);
  const outStart = toMinutes(s.clock_out_start);
  const outEnd = toMinutes(s.clock_out_end);

  let statusMessage = '';
  let statusVariant = 'info';

  if (restrictionsOn && !hasOut) {
    if (!hasIn && !inWindow && currentMinutes < inStart) {
      statusMessage = 'waiting-clock-in';
      statusVariant = 'waiting-in';
    } else if (!hasIn && !inWindow && currentMinutes > inEnd && currentMinutes < outStart) {
      statusMessage = 'between-windows';
      statusVariant = 'between';
    } else if (!hasIn && !inWindow && currentMinutes > outEnd) {
      statusMessage = 'windows-ended';
      statusVariant = 'closed';
    } else if (hasIn && !hasOut && !outWindow && currentMinutes < outStart) {
      statusMessage = 'waiting-clock-out';
      statusVariant = 'waiting-out';
    } else if (hasIn && !hasOut && !outWindow && currentMinutes > outEnd) {
      statusMessage = 'clock-out-ended';
      statusVariant = 'closed';
    }
  }

  const showClockInButton =
    !hasOut && !hasIn && (restrictionsOn ? flags.canClockIn : true);
  const showClockOutButton =
    !hasOut && hasIn && (restrictionsOn ? flags.canClockOut : true);

  return {
    ...flags,
    inWindow,
    outWindow,
    restrictionsOn,
    statusMessage,
    statusVariant,
    showClockInButton,
    showClockOutButton,
    settings: s,
  };
}
