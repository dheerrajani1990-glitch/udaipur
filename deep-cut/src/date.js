/**
 * Date helpers. Puzzles are keyed by the player's *local* calendar date
 * ("YYYY-MM-DD"), so everyone gets a new dive at their own midnight.
 */

const pad = (n) => String(n).padStart(2, '0');

/** Date -> "YYYY-MM-DD" using local time. */
export function toDateKey(d = new Date()) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** "YYYY-MM-DD" -> Date at local midnight. */
export function fromDateKey(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function isDateKey(s) {
  return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(fromDateKey(s));
}

/** Whole days from a to b (b - a). Uses UTC to dodge DST shifts. */
export function daysBetween(a, b) {
  const ua = Date.UTC(...a.split('-').map((n, i) => (i === 1 ? n - 1 : +n)));
  const ub = Date.UTC(...b.split('-').map((n, i) => (i === 1 ? n - 1 : +n)));
  return Math.round((ub - ua) / 86400000);
}

export function addDays(key, n) {
  const d = fromDateKey(key);
  d.setDate(d.getDate() + n);
  return toDateKey(d);
}

/** Milliseconds until the next local midnight. */
export function msUntilMidnight(now = new Date()) {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return next - now;
}

/** 3_723_000 -> "01:02:03" */
export function formatCountdown(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
}

/** "2026-12-21" -> "Mon, 21 Dec" */
export function prettyDate(key) {
  return fromDateKey(key).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
}
