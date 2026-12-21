/**
 * The play screen: preview → answer window → reveal, seven times.
 *
 * The DOM is built once and then updated in place. That matters on phones:
 * the <input> never gets re-created, so it keeps focus and the on-screen
 * keyboard stays open from the first prompt to the last.
 */
import { PREVIEW_MS, ROUND_MS, TIERS, MAX_SCORE } from '../config.js';
import { findAnswer } from '../match.js';
import { saveProgress } from '../storage.js';
import { haptic, replayClass, burst, countUp } from '../fx.js';
import { createMeter } from './meter.js';
import { el, esc, $, tierBadge } from './dom.js';

/** Feedback copy per tier when an answer lands. */
const HIT_COPY = {
  common: ['Solid.', 'On the board.', 'Safe pick.'],
  uncommon: ['Nice one!', 'Getting warmer.', 'Ooh, decent.'],
  rare: ['Rare find!', 'Now we’re talking!', 'Crowd’s on its feet!'],
  deepcut: ['Crate-digger!', 'Who even knows that?!', 'Deep, deep stuff.'],
  legendary: ['Nobody saw that coming!', 'Frame it!', 'Absolute scenes!'],
};
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

/**
 * In-page yes/no dialog (window.confirm is blocked in sandboxed embeds and
 * looks out of place anyway). Resolves true when the player confirms.
 */
function confirmDialog(message, yes = 'Leave', no = 'Keep playing') {
  return new Promise((resolve) => {
    const dlg = el(`<dialog class="help confirm"><form method="dialog">
        <p class="confirm-text"></p>
        <div class="share-row"><button class="btn ghost" value="no">${esc(no)}</button><button class="btn primary" value="yes">${esc(yes)}</button></div>
      </form></dialog>`);
    dlg.querySelector('.confirm-text').textContent = message;
    document.body.appendChild(dlg);
    dlg.addEventListener('close', () => {
      resolve(dlg.returnValue === 'yes');
      dlg.remove();
    });
    dlg.showModal();
  });
}

/**
 * Speed multiplier for testing (`?speed=10` makes rounds 10× shorter).
 * Only speeds up, so it can't be used to buy extra time.
 */
function speed() {
  const s = Number(new URLSearchParams(location.search).get('speed'));
  return Number.isFinite(s) && s > 1 ? Math.min(s, 50) : 1;
}

/**
 * @param {HTMLElement} root
 * @param {object} opts
 * @param {object} opts.category  category from categories.json
 * @param {object} opts.puzzle    prepared puzzle (puzzle.js)
 * @param {string} opts.date      date key being played
 * @param {number} opts.number    dive number
 * @param {boolean} opts.practice practice mode (no stats / progress saving)
 * @param {object|null} opts.resume saved progress to continue from
 * @param {(summary: object) => void} opts.onFinish
 * @param {() => void} opts.onQuit
 * @returns {{destroy: () => void}}
 */
export function mountPlay(root, { category, puzzle, date, number, practice, resume, onFinish, onQuit }) {
  const prompts = puzzle.prompts;
  const k = speed();
  const previewMs = PREVIEW_MS / k;
  const roundMs = ROUND_MS / k;

  /** Per-prompt results: indices into prompt.answers. */
  const results = (resume?.results || []).map((r) => ({ found: [...r.found] }));
  let idx = results.length;
  let phase = 'idle'; // 'preview' | 'play' | 'reveal' | 'done'
  let phaseStart = 0;
  let raf = 0;
  let timeouts = [];
  let destroyed = false;

  const node = el(`
    <section class="play" style="--accent:${esc(category.accent)}">
      <header class="play-top">
        <button class="icon-btn quit" type="button" aria-label="Leave dive">✕</button>
        <div class="play-title">
          <span class="chip">${esc(category.emoji)} ${esc(category.name)} #${number}</span>
          ${practice ? '<span class="chip chip-ghost">Practice</span>' : ''}
        </div>
        <div class="play-score" aria-live="polite"><b class="score-num">0</b><small>/${MAX_SCORE}</small></div>
      </header>
      <div class="meter-slot"></div>
      <ol class="steps" aria-label="Progress"></ol>
      <main class="play-main">
        <article class="prompt-card">
          <div class="prompt-kicker"><span class="prompt-count"></span><span class="prompt-best"></span></div>
          <h2 class="prompt-text"></h2>
          <div class="timer" aria-hidden="true"><div class="timer-fill"></div></div>
          <div class="timer-row"><span class="timer-label"></span><span class="timer-num"></span></div>
          <div class="preview-count" aria-live="assertive"></div>
        </article>
        <ul class="found" aria-label="Your answers"></ul>
        <div class="reveal" hidden></div>
      </main>
      <div class="toast" role="status" aria-live="polite"></div>
      <form class="answer-bar" autocomplete="off">
        <input class="answer-input" name="answer" type="text" inputmode="text" enterkeyhint="send"
          autocapitalize="off" autocorrect="off" spellcheck="false" maxlength="60"
          placeholder="Get ready…" aria-label="Your answer" />
        <button class="send" type="submit" aria-label="Submit answer">↑</button>
      </form>
    </section>`);
  root.replaceChildren(node);

  const meter = createMeter({ bars: 26, size: 'compact' });
  $(node, '.meter-slot').appendChild(meter.node);

  const q = (s) => $(node, s);
  const input = q('.answer-input');
  const form = q('.answer-bar');
  const card = q('.prompt-card');
  const foundList = q('.found');
  const reveal = q('.reveal');
  const toast = q('.toast');
  const timerFill = q('.timer-fill');
  const timerNum = q('.timer-num');
  const timerLabel = q('.timer-label');
  const previewCount = q('.preview-count');
  const scoreNum = q('.score-num');
  const steps = q('.steps');

  steps.innerHTML = prompts.map(() => '<li></li>').join('');

  // ---------- scoring helpers ----------

  /** Best answer object for a result, or null. */
  function bestOf(i) {
    const r = results[i];
    if (!r || !r.found.length) return null;
    return r.found
      .map((a) => prompts[i].answers[a])
      .reduce((best, a) => (!best || a.points > best.points ? a : best), null);
  }

  const totalScore = () => results.reduce((sum, _, i) => sum + (bestOf(i)?.points || 0), 0);

  function renderScore(animate = true) {
    const s = totalScore();
    if (animate) countUp(scoreNum, s, 600);
    else {
      scoreNum.textContent = s;
      scoreNum.dataset.value = s;
    }
    meter.set(s);
  }

  function renderSteps() {
    [...steps.children].forEach((li, i) => {
      const best = bestOf(i);
      li.className = i === idx && phase !== 'done' ? 'current' : i < results.length ? (best ? `t-${best.tier}` : 'miss') : '';
    });
  }

  function persist() {
    if (practice) return;
    saveProgress(category.id, { date, results });
  }

  // ---------- toast ----------

  let toastTimer = 0;
  function showToast(text, kind = '') {
    toast.textContent = text;
    toast.className = `toast show ${kind}`;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (toast.className = 'toast'), 1400);
  }

  // ---------- round flow ----------

  function later(fn, ms) {
    timeouts.push(setTimeout(fn, ms));
  }

  function clearTimers() {
    cancelAnimationFrame(raf);
    timeouts.forEach(clearTimeout);
    timeouts = [];
  }

  function startPrompt() {
    if (idx >= prompts.length) return finish();
    clearTimers();
    const p = prompts[idx];
    results[idx] = { found: [] };
    persist(); // a reload from here on counts this prompt as played

    phase = 'preview';
    phaseStart = performance.now();
    node.dataset.phase = 'preview';
    q('.prompt-count').textContent = `Prompt ${idx + 1} of ${prompts.length}`;
    q('.prompt-best').innerHTML = '';
    q('.prompt-text').textContent = p.text;
    foundList.innerHTML = '';
    reveal.hidden = true;
    reveal.innerHTML = '';
    card.classList.remove('glow', 'glow-legendary', 'time-up');
    timerFill.style.transform = 'scaleX(1)';
    timerNum.textContent = `${Math.round(ROUND_MS / 1000)}s`;
    timerLabel.textContent = 'Read the prompt…';
    input.value = '';
    input.placeholder = 'Get ready…';
    q('.send').textContent = '↑';
    q('.send').setAttribute('aria-label', 'Submit answer');
    replayClass(card, 'enter');
    renderSteps();
    tick();
  }

  function startAnswering() {
    phase = 'play';
    phaseStart = performance.now();
    node.dataset.phase = 'play';
    previewCount.textContent = '';
    timerLabel.textContent = 'Time left';
    input.placeholder = 'Type an answer…';
    showToast('Go!', 'go');
    haptic(15);
  }

  function tick() {
    if (destroyed) return;
    const elapsed = performance.now() - phaseStart;
    if (phase === 'preview') {
      const left = Math.ceil((previewMs - elapsed) / (1000 / k));
      if (previewCount.textContent !== String(left) && left > 0) {
        previewCount.textContent = String(left);
        replayClass(previewCount, 'pop');
      }
      if (elapsed >= previewMs) startAnswering();
    } else if (phase === 'play') {
      const left = Math.max(0, roundMs - elapsed);
      timerFill.style.transform = `scaleX(${left / roundMs})`;
      const secs = Math.ceil((left * k) / 1000);
      if (timerNum.textContent !== String(secs)) timerNum.textContent = String(secs);
      node.classList.toggle('hurry', secs <= 5);
      if (left <= 0) return endPrompt();
    } else return;
    raf = requestAnimationFrame(tick);
  }

  function endPrompt() {
    clearTimers();
    phase = 'reveal';
    node.dataset.phase = 'reveal';
    node.classList.remove('hurry');
    card.classList.add('time-up');
    timerFill.style.transform = 'scaleX(0)';
    timerNum.textContent = '0';
    timerLabel.textContent = 'Time!';
    persist();
    renderSteps();

    const p = prompts[idx];
    const best = bestOf(idx);
    const gotRarest = results[idx].found.includes(p.answers.indexOf(p.rarest));
    // A few other rare answers the player missed, to learn from.
    const missed = p.answers
      .filter((a, i) => a !== p.rarest && !results[idx].found.includes(i) && TIERS[a.tier].rank >= 3)
      .sort((a, b) => b.points - a.points)
      .slice(0, 4);
    const last = idx === prompts.length - 1;

    reveal.innerHTML = `
      <div class="reveal-label">${gotRarest ? 'You found the rarest answer! 🎉' : 'Rarest answer'}</div>
      <div class="reveal-answer t-${p.rarest.tier}">
        <span>${esc(p.rarest.name)}</span>${tierBadge(p.rarest.tier, `${TIERS[p.rarest.tier].label} · ${p.rarest.points}`)}
      </div>
      <div class="reveal-you">${
        best
          ? `Your best: <b>${esc(best.name)}</b> ${tierBadge(best.tier, `+${best.points}`)}`
          : 'No valid answers this time · <b>+0</b>'
      }</div>
      ${missed.length ? `<div class="reveal-more">Also rare: ${missed.map((a) => `<span class="t-text-${a.tier}">${esc(a.name)}</span>`).join(', ')}</div>` : ''}
      <button class="btn primary next" type="button">${last ? 'See results' : 'Next prompt'} <span aria-hidden="true">→</span></button>`;
    reveal.hidden = false;
    replayClass(reveal, 'rise');
    // Bring the rarest answer into view above the keyboard (Enter or the → button advances).
    requestAnimationFrame(() => reveal.scrollIntoView({ block: 'start', behavior: 'smooth' }));
    q('.send').textContent = '→';
    q('.send').setAttribute('aria-label', last ? 'See results' : 'Next prompt');
    input.value = '';
    input.placeholder = last ? 'Enter → see results' : 'Enter → next prompt';
    $(reveal, '.next').addEventListener('click', next);
    if (gotRarest) burst($(reveal, '.reveal-answer'), { count: 30 });
    haptic([20, 40, 20]);
  }

  function next() {
    if (phase !== 'reveal') return;
    idx += 1;
    if (idx >= prompts.length) finish();
    else startPrompt();
  }

  function finish() {
    clearTimers();
    phase = 'done';
    node.dataset.phase = 'done';
    input.blur();
    const summary = {
      score: totalScore(),
      tiers: prompts.map((_, i) => bestOf(i)?.tier || null),
      picks: prompts.map((p, i) => (results[i]?.found || []).map((a) => p.answers[a].name)),
      best: prompts.map((_, i) => bestOf(i)?.name || null),
    };
    onFinish(summary);
  }

  // ---------- answering ----------

  function submit(text) {
    if (phase === 'reveal') return next();
    if (phase === 'preview') {
      replayClass(form, 'nudge');
      return showToast('Hold on… wait for the go!', 'muted');
    }
    if (phase !== 'play') return;
    if (!text.trim()) return;

    const p = prompts[idx];
    const m = findAnswer(text, p.index);
    if (!m) return reject('Not on the list');
    if (results[idx].found.includes(m.index)) return reject(`Already got ${p.answers[m.index].name}`);

    const prevBest = bestOf(idx);
    results[idx].found.push(m.index);
    const answer = p.answers[m.index];
    input.value = '';
    persist();
    addChip(answer, m.distance > 0 ? text : null);

    const improved = !prevBest || answer.points > prevBest.points;
    const best = bestOf(idx);
    q('.prompt-best').innerHTML = `Best ${tierBadge(best.tier, `+${best.points}`)}`;
    renderScore();

    const tier = TIERS[answer.tier];
    showToast(`${tier.label} +${tier.points} · ${improved ? pick(HIT_COPY[answer.tier]) : 'not your best'}`, `t-${answer.tier}`);
    if (tier.rank >= 3) {
      card.classList.remove('glow', 'glow-legendary');
      void card.offsetWidth;
      card.classList.add(tier.rank === 5 ? 'glow-legendary' : 'glow');
      replayClass(card, 'bounce');
    }
    if (tier.rank >= 4) burst(foundList.lastElementChild, { count: tier.rank === 5 ? 36 : 20 });
    haptic(tier.rank >= 5 ? [30, 50, 30, 50, 60] : tier.rank >= 3 ? [25, 40, 25] : 12);
  }

  function reject(message) {
    replayClass(form, 'shake');
    showToast(message, 'bad');
    haptic([10, 30, 10]);
    input.select();
  }

  function addChip(answer, typed) {
    const li = el(`<li class="found-chip t-${answer.tier}">
        <span class="found-name">${esc(answer.name)}</span>${tierBadge(answer.tier, TIERS[answer.tier].label)}
      </li>`);
    if (typed) li.title = `You typed “${typed}”`;
    foundList.appendChild(li);
    replayClass(li, 'pop-in');
    li.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  // ---------- events ----------

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    submit(input.value);
  });
  // Tapping the send button must not steal focus from the input, or the
  // phone keyboard would close between answers.
  q('.send').addEventListener('pointerdown', (e) => e.preventDefault());
  q('.quit').addEventListener('click', () => {
    if (phase === 'done') return onQuit();
    const msg = practice
      ? 'Leave this practice dive?'
      : 'Leave this dive? Your progress is saved, but the current prompt will count as finished.';
    confirmDialog(msg).then((ok) => ok && onQuit());
  });

  // ---------- go ----------

  renderScore(false);
  input.focus({ preventScroll: true });
  startPrompt();

  return {
    destroy() {
      destroyed = true;
      clearTimers();
      clearTimeout(toastTimer);
    },
  };
}
