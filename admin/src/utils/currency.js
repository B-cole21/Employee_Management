/** Monthly salary buckets for dashboard charts (ETB). */
export const SALARY_DISTRIBUTION_RANGES = [
  { range: 'Under 10,000 ETB', min: 0, max: 10000, color: '#ef4444' },
  { range: '10,000 – 25,000 ETB', min: 10000, max: 25000, color: '#f59e0b' },
  { range: '25,000 – 50,000 ETB', min: 25000, max: 50000, color: '#10b981' },
  { range: 'Over 50,000 ETB', min: 50000, max: Infinity, color: '#3b82f6' },
];

export function formatEtb(amount, fractionDigits = 0) {
  const n = Number(amount);
  if (amount == null || Number.isNaN(n)) return '—';
  return `${n.toLocaleString(undefined, {
    maximumFractionDigits: fractionDigits,
    minimumFractionDigits: fractionDigits,
  })} ETB`;
}
