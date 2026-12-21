/**
 * Game-wide constants. Tweak timings and tier values here.
 */

export const GAME_NAME = 'Deep Cut';

/** Prompts in one daily dive. */
export const PROMPTS_PER_DAY = 7;

/** Countdown shown before each prompt opens for answers (ms). */
export const PREVIEW_MS = 3000;

/** Answer window per prompt (ms). */
export const ROUND_MS = 25000;

/**
 * Rarity tiers, ordered from most to least common.
 * `emoji` is used in the spoiler-free share card, `color` in the UI.
 */
export const TIERS = {
  common:    { id: 'common',    label: 'Common',    points: 10,  emoji: '🟩', rank: 1 },
  uncommon:  { id: 'uncommon',  label: 'Uncommon',  points: 30,  emoji: '🟨', rank: 2 },
  rare:      { id: 'rare',      label: 'Rare',      points: 60,  emoji: '🟦', rank: 3 },
  deepcut:   { id: 'deepcut',   label: 'Deep Cut',  points: 85,  emoji: '🟪', rank: 4 },
  legendary: { id: 'legendary', label: 'Legendary', points: 100, emoji: '🟧', rank: 5 },
};

/** Emoji for a prompt where the player found nothing. */
export const MISS_EMOJI = '⬛';

/** Best possible score for one prompt / one full dive. */
export const MAX_PER_PROMPT = TIERS.legendary.points;
export const MAX_SCORE = MAX_PER_PROMPT * PROMPTS_PER_DAY;

/**
 * Accepts the spellings a content author is likely to type in JSON
 * ("Deep Cut", "deep-cut", "deepcut", "DEEP_CUT") and returns a TIERS key.
 */
export function tierId(raw) {
  const key = String(raw || '').toLowerCase().replace(/[^a-z]/g, '');
  return TIERS[key] ? key : null;
}

/**
 * "Crowd Roar" meter: the stadium gets louder as your score climbs.
 * `at` is the fraction of the daily max needed to reach that level.
 */
export const CROWD_LEVELS = [
  { at: 0,    emoji: '🤫', label: 'Pin drop' },
  { at: 0.1,  emoji: '👏', label: 'Polite clapping' },
  { at: 0.25, emoji: '🙌', label: 'Warming up' },
  { at: 0.4,  emoji: '📣', label: 'Chanting' },
  { at: 0.55, emoji: '🔊', label: 'Roaring' },
  { at: 0.7,  emoji: '🎆', label: 'Deafening' },
  { at: 0.85, emoji: '🏟️', label: 'Pitch invasion' },
];

/** Returns the crowd level object for a score. */
export function crowdLevel(score, max = MAX_SCORE) {
  const f = max > 0 ? score / max : 0;
  let level = CROWD_LEVELS[0];
  for (const l of CROWD_LEVELS) if (f >= l.at) level = l;
  return level;
}

/** Fake-but-fun decibel reading for the meter: 40 dB (silence) to 130 dB (jet engine). */
export function decibels(score, max = MAX_SCORE) {
  const f = Math.max(0, Math.min(1, max > 0 ? score / max : 0));
  return Math.round(40 + f * 90);
}
