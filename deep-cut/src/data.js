/**
 * Loads categories and picks each day's puzzle.
 *
 * Puzzles live in data/<categoryId>/<YYYY-MM-DD>.json. Vite discovers them at
 * build time via import.meta.glob, so adding a day = dropping in a file and
 * rebuilding. Each file is its own lazy chunk, so the bundle stays small as
 * the archive grows.
 */
import categoriesFile from '../data/categories.json';
import { preparePuzzle, validatePuzzle } from './puzzle.js';
import { daysBetween, isDateKey, toDateKey } from './date.js';

const loaders = import.meta.glob('../data/*/*.json', { import: 'default' });

/** { [categoryId]: { [dateKey]: () => Promise<rawJson> } } */
const byCategory = {};
for (const [path, load] of Object.entries(loaders)) {
  const m = path.match(/data\/([^/]+)\/(\d{4}-\d{2}-\d{2})\.json$/);
  if (!m) continue;
  (byCategory[m[1]] ??= {})[m[2]] = load;
}

/** Categories that have at least one puzzle, in categories.json order. */
export const categories = categoriesFile.categories.filter((c) => byCategory[c.id]);

export function getCategory(id) {
  return categories.find((c) => c.id === id) || null;
}

/** Sorted list of dates that have a puzzle file for this category. */
export function availableDates(catId) {
  return Object.keys(byCategory[catId] || {}).sort();
}

/**
 * "Today" for the game. `?date=YYYY-MM-DD` in the URL overrides it, which is
 * handy for testing upcoming content (see README).
 */
export function todayKey() {
  const override = new URLSearchParams(location.search).get('date');
  return isDateKey(override) ? override : toDateKey();
}

/** Dive number shown in the UI and share card: day 1 = first puzzle date. */
export function diveNumber(catId, dateKey) {
  const first = availableDates(catId)[0];
  return first ? Math.max(1, daysBetween(first, dateKey) + 1) : 1;
}

/**
 * Which file to play for a date. Exact date wins; if the archive has run
 * out, it rotates through existing puzzles so the game never goes dark.
 */
export function sourceDateFor(catId, dateKey) {
  const dates = availableDates(catId);
  if (!dates.length) return null;
  if (dates.includes(dateKey)) return dateKey;
  const n = daysBetween(dates[0], dateKey);
  return dates[((n % dates.length) + dates.length) % dates.length];
}

const cache = new Map();

/** Loads, validates and prepares the puzzle for (category, date). */
export async function loadPuzzle(catId, dateKey) {
  const source = sourceDateFor(catId, dateKey);
  if (!source) throw new Error(`No puzzles for "${catId}" yet.`);
  const cacheKey = `${catId}/${source}`;
  if (!cache.has(cacheKey)) {
    const raw = await byCategory[catId][source]();
    const { errors } = validatePuzzle(raw, { category: catId, date: source });
    if (errors.length) console.warn(`Puzzle ${cacheKey} has problems:\n` + errors.join('\n'));
    cache.set(cacheKey, preparePuzzle(raw));
  }
  return { puzzle: cache.get(cacheKey), date: dateKey, number: diveNumber(catId, dateKey) };
}

/** Past dates a player can replay in practice mode (newest first). */
export function practiceDates(catId, today) {
  return availableDates(catId).filter((d) => d < today).reverse();
}
