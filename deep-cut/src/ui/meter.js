/**
 * "Crowd Roar" meter: a row of equaliser bars that light up and bounce
 * harder as your score climbs, with a crowd-noise label and fake decibels.
 */
import { MAX_SCORE, crowdLevel, decibels, CROWD_LEVELS } from '../config.js';
import { el } from './dom.js';

/**
 * @param {{bars?: number, size?: 'compact'|'large'}} opts
 * @returns {{node: HTMLElement, set: (score: number) => void}}
 */
export function createMeter({ bars = 22, size = 'compact' } = {}) {
  const node = el(`
    <div class="meter meter-${size}" role="meter" aria-valuemin="0" aria-valuemax="${MAX_SCORE}" aria-label="Crowd roar">
      <div class="meter-bars"></div>
      <div class="meter-label"><span class="meter-emoji"></span><span class="meter-text"></span><span class="meter-db"></span></div>
    </div>`);
  const barWrap = node.querySelector('.meter-bars');
  const barEls = [];
  for (let i = 0; i < bars; i++) {
    const t = i / (bars - 1);
    const b = document.createElement('i');
    b.style.setProperty('--h', `${22 + t * 78}%`);
    // green -> yellow -> orange -> hot pink as the crowd gets louder
    b.style.setProperty('--c', `hsl(${140 - t * 175} 95% 58%)`);
    b.style.setProperty('--d', `${(Math.random() * 0.6).toFixed(2)}s`);
    barWrap.appendChild(b);
    barEls.push(b);
  }
  const emoji = node.querySelector('.meter-emoji');
  const text = node.querySelector('.meter-text');
  const db = node.querySelector('.meter-db');
  let lastLevel = null;

  function set(score) {
    const f = Math.max(0, Math.min(1, score / MAX_SCORE));
    const lit = Math.round(f * bars);
    barEls.forEach((b, i) => b.classList.toggle('lit', i < lit));
    const level = crowdLevel(score);
    const energy = CROWD_LEVELS.indexOf(level) / (CROWD_LEVELS.length - 1);
    node.style.setProperty('--energy', energy.toFixed(2));
    emoji.textContent = level.emoji;
    text.textContent = level.label;
    db.textContent = `${decibels(score)} dB`;
    node.setAttribute('aria-valuenow', String(score));
    node.setAttribute('aria-valuetext', `${score} points: ${level.label}`);
    if (lastLevel && lastLevel !== level) {
      node.classList.remove('level-up');
      void node.offsetWidth;
      node.classList.add('level-up');
    }
    lastLevel = level;
  }
  set(0);
  return { node, set };
}
