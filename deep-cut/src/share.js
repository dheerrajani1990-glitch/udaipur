/**
 * Spoiler-free share card, e.g.
 *   Deep Cut Cricket #3 — 512 pts 🟩🟨🟪🟩⬛🟧🟩
 *   https://example.com/
 */
import { GAME_NAME, TIERS, MISS_EMOJI } from './config.js';

export function shareText({ category, number, score, tiers, practice }) {
  const squares = tiers.map((t) => (t ? TIERS[t].emoji : MISS_EMOJI)).join('');
  const url = location.origin + location.pathname;
  const tag = practice ? ' (practice)' : '';
  return `${GAME_NAME} ${category.name} #${number}${tag} — ${score} pts ${squares}\n${url}`;
}

/** Copies text to the clipboard, with a fallback for older/insecure contexts. */
export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    ta.remove();
    return ok;
  }
}
