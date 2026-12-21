/**
 * Small feedback effects: haptics, confetti bursts, screen shake helpers.
 * All of them respect prefers-reduced-motion.
 */

const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Vibrate on devices that support it (mostly Android). Silently no-ops elsewhere. */
export function haptic(pattern) {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* ignored */
  }
}

/** Restarts a CSS animation class on an element (e.g. "shake", "pop"). */
export function replayClass(el, cls) {
  if (!el) return;
  el.classList.remove(cls);
  void el.offsetWidth; // force reflow so the animation restarts
  el.classList.add(cls);
  el.addEventListener('animationend', () => el.classList.remove(cls), { once: true });
}

/**
 * Bursts little shapes out of an element. Used for Deep Cut / Legendary hits.
 * @param {HTMLElement} origin
 * @param {{count?: number, colors?: string[]}} opts
 */
export function burst(origin, { count = 24, colors = ['#FFB224', '#FF4F8B', '#3DDCFF', '#B98CFF', '#7CFF6B'] } = {}) {
  if (!origin || reducedMotion()) return;
  const rect = origin.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  const layer = document.createElement('div');
  layer.className = 'fx-layer';
  document.body.appendChild(layer);
  for (let i = 0; i < count; i++) {
    const p = document.createElement('i');
    p.className = 'fx-bit';
    p.style.background = colors[i % colors.length];
    p.style.left = `${cx}px`;
    p.style.top = `${cy}px`;
    if (i % 3 === 0) p.style.borderRadius = '50%';
    layer.appendChild(p);
    const angle = (Math.PI * 2 * i) / count + Math.random() * 0.5;
    const dist = 60 + Math.random() * 110;
    p.animate(
      [
        { transform: 'translate(-50%, -50%) scale(1) rotate(0deg)', opacity: 1 },
        {
          transform: `translate(calc(-50% + ${Math.cos(angle) * dist}px), calc(-50% + ${Math.sin(angle) * dist + 40}px)) scale(0.4) rotate(${Math.random() * 540}deg)`,
          opacity: 0,
        },
      ],
      { duration: 700 + Math.random() * 400, easing: 'cubic-bezier(.15,.7,.3,1)', fill: 'forwards' },
    );
  }
  setTimeout(() => layer.remove(), 1300);
}

/** Animates a number counting up inside an element. */
export function countUp(el, to, ms = 900) {
  if (!el) return;
  if (reducedMotion()) {
    el.textContent = to;
    return;
  }
  const from = Number(el.dataset.value || 0);
  el.dataset.value = to;
  const start = performance.now();
  const tick = (now) => {
    const t = Math.min(1, (now - start) / ms);
    const eased = 1 - Math.pow(1 - t, 3);
    el.textContent = Math.round(from + (to - from) * eased);
    if (t < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
