/**
 * Puzzle preparation and validation. Pure (no Vite/DOM) so the Node data
 * validator (scripts/validate-data.mjs) uses exactly the same rules.
 */
import { TIERS, tierId, PROMPTS_PER_DAY } from './config.js';
import { buildIndex, levenshtein, FUZZY_MAX_DISTANCE, FUZZY_MIN_LENGTH } from './match.js';

/**
 * Turns raw JSON into a ready-to-play puzzle:
 *  - tiers normalised to TIERS keys, points attached
 *  - matching index pre-built for every prompt
 *  - `rarest` = the highest-tier answer (the one revealed when time runs out)
 */
export function preparePuzzle(raw) {
  return {
    category: raw.category,
    date: raw.date,
    prompts: raw.prompts.map((p) => {
      const answers = p.answers.map((a) => {
        const tier = TIERS[tierId(a.tier)] || TIERS.common;
        return { name: a.name, aliases: a.aliases || [], tier: tier.id, points: tier.points };
      });
      let rarest = answers[0];
      for (const a of answers) if (TIERS[a.tier].rank > TIERS[rarest.tier].rank) rarest = a;
      const prompt = { text: p.text, ignore: p.ignore || [], answers, rarest };
      prompt.index = buildIndex(prompt);
      return prompt;
    }),
  };
}

/**
 * Checks a raw puzzle file. Returns { errors: string[], warnings: string[] }.
 * Errors break the game; warnings are authoring smells worth a look.
 */
export function validatePuzzle(raw, { category, date } = {}) {
  const errors = [];
  const warnings = [];
  if (!raw || typeof raw !== 'object') return { errors: ['file is not a JSON object'], warnings };
  if (category && raw.category !== category) errors.push(`"category" is "${raw.category}" but the folder is "${category}"`);
  if (date && raw.date !== date) errors.push(`"date" is "${raw.date}" but the file name is "${date}"`);
  if (!Array.isArray(raw.prompts)) {
    errors.push('"prompts" must be an array');
    return { errors, warnings };
  }
  if (raw.prompts.length !== PROMPTS_PER_DAY) {
    errors.push(`expected ${PROMPTS_PER_DAY} prompts, found ${raw.prompts.length}`);
  }

  raw.prompts.forEach((p, i) => {
    const where = `prompt ${i + 1} ("${p?.text ?? '?'}")`;
    if (!p?.text) errors.push(`prompt ${i + 1}: missing "text"`);
    if (!Array.isArray(p?.answers) || p.answers.length === 0) {
      errors.push(`${where}: needs at least one answer`);
      return;
    }
    let legendaries = 0;
    p.answers.forEach((a, j) => {
      if (!a?.name) errors.push(`${where}: answer ${j + 1} has no "name"`);
      if (!tierId(a?.tier)) errors.push(`${where}: "${a?.name}" has unknown tier "${a?.tier}" (use ${Object.keys(TIERS).join(', ')})`);
      if (a?.aliases && !Array.isArray(a.aliases)) errors.push(`${where}: "${a.name}" aliases must be an array`);
      if (tierId(a?.tier) === 'legendary') legendaries++;
    });
    if (legendaries === 0) warnings.push(`${where}: no legendary answer`);
    if (legendaries > 1) warnings.push(`${where}: ${legendaries} legendary answers (usually 1)`);
    if (errors.length) return;

    // Two answers sharing a key means one of them can never be scored.
    const { entries } = buildIndex(p);
    const owner = new Map();
    for (const e of entries) {
      if (owner.has(e.key) && owner.get(e.key) !== e.index) {
        errors.push(`${where}: "${e.key}" matches both "${p.answers[owner.get(e.key)].name}" and "${p.answers[e.index].name}"`);
      } else owner.set(e.key, e.index);
    }
    // Keys within typo range of another answer's key: typing one with a typo
    // might score the other. Usually harmless, but worth knowing.
    for (let x = 0; x < entries.length; x++) {
      for (let y = x + 1; y < entries.length; y++) {
        const a = entries[x], b = entries[y];
        if (a.index === b.index || a.key.length < FUZZY_MIN_LENGTH || b.key.length < FUZZY_MIN_LENGTH) continue;
        if (levenshtein(a.key, b.key, FUZZY_MAX_DISTANCE) <= FUZZY_MAX_DISTANCE) {
          warnings.push(`${where}: "${a.key}" and "${b.key}" are within typo distance`);
        }
      }
    }
  });
  return { errors, warnings };
}
