/** Tiny DOM helpers: no framework, just template strings + escaping. */

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/** Escapes text for safe interpolation into HTML. */
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);

/** Builds a single element from an HTML string. */
export function el(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}

/** querySelector shorthand scoped to a root. */
export const $ = (root, sel) => root.querySelector(sel);

/** Tier badge markup. */
export function tierBadge(tier, label) {
  return `<span class="badge t-${esc(tier)}">${esc(label)}</span>`;
}
