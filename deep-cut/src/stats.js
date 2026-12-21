/**
 * Pure stats logic (streaks, bests). Kept free of localStorage so it can be
 * unit-tested; see storage.js for persistence.
 */
import { daysBetween } from './date.js';

/** Fresh per-category stats record. */
export function emptyStats() {
  return {
    played: 0,       // daily dives completed
    best: 0,         // best daily score
    streak: 0,       // consecutive days played (as of `last`)
    maxStreak: 0,
    last: null,      // date key of the last completed daily dive
    results: {},     // dateKey -> result summary (see game.js#summary)
  };
}

/**
 * Records a completed *daily* dive. Returns a new stats object.
 * Replaying the same date (shouldn't happen, but be safe) changes nothing.
 */
export function recordDaily(stats, dateKey, result) {
  const s = { ...emptyStats(), ...stats, results: { ...(stats?.results || {}) } };
  if (s.results[dateKey]) return s;
  const gap = s.last ? daysBetween(s.last, dateKey) : null;
  s.streak = gap === 1 ? s.streak + 1 : 1;
  s.maxStreak = Math.max(s.maxStreak, s.streak);
  s.played += 1;
  s.best = Math.max(s.best, result.score);
  s.last = dateKey;
  s.results[dateKey] = result;
  return s;
}

/**
 * Streak to *display* today: a streak is still alive if the last dive was
 * today or yesterday; otherwise it has lapsed to 0.
 */
export function currentStreak(stats, todayKey) {
  if (!stats?.last) return 0;
  const gap = daysBetween(stats.last, todayKey);
  return gap <= 1 ? stats.streak : 0;
}
