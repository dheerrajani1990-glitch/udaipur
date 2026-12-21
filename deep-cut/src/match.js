/**
 * Answer matching: normalisation, alias lookup and typo tolerance.
 *
 * Pure functions only (no DOM, no Vite APIs) so the same code runs in the
 * browser, in the Node data validator and in unit tests.
 *
 * Rules (from the spec):
 *  - case-insensitive, accents and punctuation ignored ("Modrić" == "modric")
 *  - spaces don't matter ("MS Dhoni" == "msdhoni")
 *  - aliases listed in the JSON are accepted
 *  - small typos are tolerated: Levenshtein distance <= 2, but only when both
 *    the typed text and the candidate are longer than 5 letters
 *  - an exact match always beats a fuzzy one
 */

/** Typo tolerance settings. */
export const FUZZY_MIN_LENGTH = 6; // "longer than 5 letters"
export const FUZZY_MAX_DISTANCE = 2;

/**
 * Lowercase, strip accents/diacritics and punctuation, collapse whitespace.
 * Optionally drops filler words (e.g. "biryani" in a biryani prompt) and a
 * leading "the".
 * @param {string} text
 * @param {string[]} [ignore] words to drop (already normalised)
 * @returns {string} space-separated words
 */
export function normalize(text, ignore = []) {
  let s = String(text ?? '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '') // combining accents
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/['’`]/g, '') // "Eto'o" -> "etoo", "Cazaly's" -> "cazalys"
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  let words = s ? s.split(' ') : [];
  if (words.length > 1 && words[0] === 'the') words = words.slice(1);
  if (ignore.length) {
    const kept = words.filter((w) => !ignore.includes(w));
    // Never strip a name down to nothing ("Biryani" in a biryani prompt).
    if (kept.length) words = kept;
  }
  return words.join(' ');
}

/** Matching key: normalised text with spaces removed. */
export function toKey(text, ignore = []) {
  return normalize(text, ignore).replace(/ /g, '');
}

/**
 * Levenshtein edit distance with an early exit once `max` is exceeded.
 * Returns `max + 1` when the distance is larger than `max`.
 */
export function levenshtein(a, b, max = Infinity) {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      if (cur[j] < rowMin) rowMin = cur[j];
    }
    if (rowMin > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}

/**
 * Pre-computes matching keys for a prompt. Call once per prompt.
 * @param {{answers: {name: string, aliases?: string[]}[], ignore?: string[]}} prompt
 * @returns {{ignore: string[], entries: {key: string, index: number}[]}}
 */
export function buildIndex(prompt) {
  const ignore = (prompt.ignore || []).map((w) => normalize(w)).filter(Boolean);
  const entries = [];
  prompt.answers.forEach((answer, index) => {
    const seen = new Set();
    for (const text of [answer.name, ...(answer.aliases || [])]) {
      const key = toKey(text, ignore);
      if (key && !seen.has(key)) {
        seen.add(key);
        entries.push({ key, index });
      }
    }
  });
  return { ignore, entries };
}

/**
 * Finds which answer (if any) the player's input refers to.
 * @param {string} input what the player typed
 * @param {ReturnType<typeof buildIndex>} index
 * @returns {{index: number, distance: number} | null}
 */
export function findAnswer(input, index) {
  const key = toKey(input, index.ignore);
  if (!key) return null;

  // 1) Exact key match (name or alias).
  for (const e of index.entries) {
    if (e.key === key) return { index: e.index, distance: 0 };
  }

  // 2) Typo tolerance for longer names only.
  if (key.length < FUZZY_MIN_LENGTH) return null;
  let best = null;
  let ambiguous = false;
  for (const e of index.entries) {
    if (e.key.length < FUZZY_MIN_LENGTH) continue;
    const d = levenshtein(key, e.key, FUZZY_MAX_DISTANCE);
    if (d > FUZZY_MAX_DISTANCE) continue;
    if (!best || d < best.distance) {
      best = { index: e.index, distance: d };
      ambiguous = false;
    } else if (d === best.distance && e.index !== best.index) {
      ambiguous = true; // e.g. "long of" is 1 away from both "long on" and "long off"
    }
  }
  // A typo equally close to two different answers is a guess: reject it
  // rather than award the wrong one.
  return ambiguous ? null : best;
}
