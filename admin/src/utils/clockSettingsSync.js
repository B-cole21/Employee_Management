/** Broadcast when admin saves clock windows so open employee sessions refresh immediately. */
export const CLOCK_SETTINGS_UPDATED = 'clock-settings-updated';

export function notifyClockSettingsUpdated(detail) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(CLOCK_SETTINGS_UPDATED, { detail }));
}

export function onClockSettingsUpdated(handler) {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener(CLOCK_SETTINGS_UPDATED, handler);
  return () => window.removeEventListener(CLOCK_SETTINGS_UPDATED, handler);
}
