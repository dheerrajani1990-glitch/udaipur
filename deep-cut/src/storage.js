/**
 * localStorage persistence. Everything lives under one versioned key so a
 * future format change can migrate cleanly.
 *
 * Shape:
 * {
 *   stats:    { [categoryId]: Stats }                  // see stats.js
 *   practice: { [categoryId]: { [dateKey]: bestScore } }
 *   progress: { [categoryId]: InProgressDaily }        // resume after reload
 *   seenHelp: boolean
 * }
 */
import { emptyStats, recordDaily } from './stats.js';

const KEY = 'deepcut:v1';

function read() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || {};
  } catch {
    return {};
  }
}

function write(data) {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    /* storage full or disabled (private mode): play on without saving */
  }
}

function update(fn) {
  const data = read();
  fn(data);
  write(data);
}

export function getStats(cat) {
  return { ...emptyStats(), ...(read().stats?.[cat] || {}) };
}

export function getDailyResult(cat, dateKey) {
  return read().stats?.[cat]?.results?.[dateKey] || null;
}

/** Saves a finished daily dive and returns the updated stats. */
export function saveDaily(cat, dateKey, result) {
  let next;
  update((d) => {
    d.stats ??= {};
    next = recordDaily(d.stats[cat], dateKey, result);
    d.stats[cat] = next;
    if (d.progress?.[cat]?.date === dateKey) delete d.progress[cat];
  });
  return next;
}

export function getPracticeBest(cat, dateKey) {
  return read().practice?.[cat]?.[dateKey] ?? null;
}

export function savePractice(cat, dateKey, score) {
  update((d) => {
    d.practice ??= {};
    d.practice[cat] ??= {};
    d.practice[cat][dateKey] = Math.max(score, d.practice[cat][dateKey] ?? 0);
  });
}

/** In-progress daily dive, so a reload can't be used to retry a prompt. */
export function getProgress(cat, dateKey) {
  const p = read().progress?.[cat];
  return p && p.date === dateKey ? p : null;
}

export function saveProgress(cat, progress) {
  update((d) => {
    d.progress ??= {};
    d.progress[cat] = progress;
  });
}

export function hasSeenHelp() {
  return !!read().seenHelp;
}

export function markHelpSeen() {
  update((d) => {
    d.seenHelp = true;
  });
}
