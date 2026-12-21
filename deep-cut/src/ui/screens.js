/**
 * Static-ish screens: home, practice picker, results, help dialog.
 * Each `render*` function fills `root` and returns an optional cleanup fn.
 */
import { GAME_NAME, TIERS, MAX_SCORE, PROMPTS_PER_DAY, PREVIEW_MS, ROUND_MS, crowdLevel, MISS_EMOJI } from '../config.js';
import { categories, diveNumber, practiceDates, loadPuzzle } from '../data.js';
import { getStats, getDailyResult, getProgress, getPracticeBest, hasSeenHelp, markHelpSeen } from '../storage.js';
import { currentStreak } from '../stats.js';
import { msUntilMidnight, formatCountdown, prettyDate } from '../date.js';
import { shareText, copyText } from '../share.js';
import { countUp, burst } from '../fx.js';
import { createMeter } from './meter.js';
import { el, esc, $, tierBadge } from './dom.js';

/** Live "next dive in hh:mm:ss" ticker. Reloads the home screen at midnight. */
function countdown(node, onMidnight) {
  const update = () => {
    const ms = msUntilMidnight();
    node.textContent = formatCountdown(ms);
    if (ms < 1000) onMidnight?.();
  };
  update();
  const id = setInterval(update, 1000);
  return () => clearInterval(id);
}

const wordmark = `<h1 class="wordmark" aria-label="${GAME_NAME}"><span>DEEP</span><span class="cut">CUT</span></h1>`;

// ------------------------------------------------------------------ home

export function renderHome(root, { today }) {
  const cards = categories
    .map((c) => {
      const stats = getStats(c.id);
      const done = getDailyResult(c.id, today);
      const inProgress = !done && getProgress(c.id, today);
      const streak = currentStreak(stats, today);
      const status = done
        ? `<span class="dive-cta done">✓ ${done.score} pts</span>`
        : inProgress
          ? '<span class="dive-cta">Resume →</span>'
          : '<span class="dive-cta">Dive in →</span>';
      return `
        <a class="dive-card${done ? ' is-done' : ''}" href="#/${done ? 'results' : 'play'}/${esc(c.id)}" style="--accent:${esc(c.accent)}">
          <span class="dive-emoji" aria-hidden="true">${esc(c.emoji)}</span>
          <span class="dive-body">
            <span class="dive-name">${esc(c.name)} <small>#${diveNumber(c.id, today)}</small></span>
            <span class="dive-tag">${esc(c.tagline || '')}</span>
            <span class="dive-meta">${streak ? `🔥 ${streak} day streak` : 'No streak yet'}${stats.best ? ` · Best ${stats.best}` : ''}</span>
          </span>
          ${status}
        </a>`;
    })
    .join('');

  root.replaceChildren(
    el(`
    <section class="home screen">
      <header class="home-top">
        ${wordmark}
        <button class="icon-btn help-btn" type="button" aria-label="How to play">?</button>
      </header>
      <p class="home-pitch">Everyone knows the obvious answer. <b>Name the one nobody else would.</b></p>
      <div class="date-pill">${esc(prettyDate(today))} · Today’s dives</div>
      <nav class="dives" aria-label="Pick a dive">${cards || '<p class="empty">No puzzles found in /data yet.</p>'}</nav>
      <a class="btn ghost wide" href="#/practice">🎯 Practice past dives</a>
      <p class="next-dive">New dives in <b class="mono countdown"></b></p>
    </section>`),
  );
  $(root, '.help-btn').addEventListener('click', () => showHelp());
  if (!hasSeenHelp()) showHelp();
  return countdown($(root, '.countdown'), () => location.reload());
}

// ------------------------------------------------------------------ practice

export function renderPractice(root, { today }) {
  const sections = categories
    .map((c) => {
      const dates = practiceDates(c.id, today);
      if (getDailyResult(c.id, today)) dates.unshift(today);
      const items = dates.length
        ? dates
            .map((d) => {
              const best = getPracticeBest(c.id, d);
              const daily = getDailyResult(c.id, d);
              return `<a class="practice-item" href="#/practice/${esc(c.id)}/${d}">
                <span><b>#${diveNumber(c.id, d)}</b> ${esc(prettyDate(d))}</span>
                <span class="muted">${daily ? `Daily ${daily.score}` : ''}${daily && best != null ? ' · ' : ''}${best != null ? `Practice best ${best}` : ''}${!daily && best == null ? 'Unplayed' : ''}</span>
              </a>`;
            })
            .join('')
        : '<p class="muted small">No past dives yet. Come back tomorrow!</p>';
      return `<section class="practice-cat" style="--accent:${esc(c.accent)}">
          <h3>${esc(c.emoji)} ${esc(c.name)}</h3>
          <div class="practice-list">${items}</div>
        </section>`;
    })
    .join('');

  root.replaceChildren(
    el(`
    <section class="practice screen">
      <header class="sub-top">
        <a class="icon-btn" href="#/" aria-label="Back home">←</a>
        <h2>Practice</h2>
        <span></span>
      </header>
      <p class="muted">Replay past dives as many times as you like. Practice never touches your streaks or stats.</p>
      ${sections}
    </section>`),
  );
}

// ------------------------------------------------------------------ results

/**
 * @param {object} opts
 * @param {object} opts.category
 * @param {string} opts.date
 * @param {object} opts.result   summary from play.js
 * @param {boolean} opts.practice
 * @param {boolean} opts.fresh   just finished (celebrate) vs revisiting
 * @param {() => void} [opts.onReplay]
 */
export async function renderResults(root, { category, date, result, practice, fresh, onReplay }) {
  const { puzzle, number } = await loadPuzzle(category.id, date);
  const stats = getStats(category.id);
  const level = crowdLevel(result.score);
  const squares = result.tiers.map((t) => (t ? TIERS[t].emoji : MISS_EMOJI)).join('');

  const rows = puzzle.prompts
    .map((p, i) => {
      const tier = result.tiers[i];
      const bestName = result.best?.[i];
      const count = result.picks?.[i]?.length || 0;
      return `<li class="bd-row">
        <div class="bd-head"><span class="bd-num">${i + 1}</span><span class="bd-prompt">${esc(p.text)}</span></div>
        <div class="bd-you">${
          tier
            ? `<span class="muted">You</span> <b>${esc(bestName)}</b> ${tierBadge(tier, `${TIERS[tier].label} +${TIERS[tier].points}`)}`
            : '<span class="muted">You</span> <b>—</b> <span class="badge t-miss">+0</span>'
        }${count > 1 ? ` <span class="muted small">(${count} answers)</span>` : ''}</div>
        <div class="bd-rarest"><span class="muted">Rarest</span> <b class="t-text-${p.rarest.tier}">${esc(p.rarest.name)}</b> ${tierBadge(p.rarest.tier, TIERS[p.rarest.tier].label)}</div>
      </li>`;
    })
    .join('');

  const statBlock = practice
    ? '<p class="muted small center">Practice run — stats and streaks unchanged.</p>'
    : `<div class="stat-grid">
        <div><b>${stats.played}</b><span>Played</span></div>
        <div><b>${currentStreak(stats, date)}</b><span>Streak</span></div>
        <div><b>${stats.maxStreak}</b><span>Max streak</span></div>
        <div><b>${stats.best}</b><span>Best</span></div>
      </div>`;

  root.replaceChildren(
    el(`
    <section class="results screen" style="--accent:${esc(category.accent)}">
      <header class="sub-top">
        <a class="icon-btn" href="#/${practice ? 'practice' : ''}" aria-label="Back">←</a>
        <span class="chip">${esc(category.emoji)} ${esc(category.name)} #${number}${practice ? ' · Practice' : ''}</span>
        <span></span>
      </header>
      <div class="score-hero">
        <div class="score-big"><b class="mono final-score">0</b><small>/ ${MAX_SCORE}</small></div>
        <div class="crowd-call">${level.emoji} ${esc(level.label)}!</div>
        <div class="meter-slot"></div>
        <div class="squares" aria-label="Tiers per prompt">${squares}</div>
      </div>
      <div class="share-row">
        <button class="btn primary share" type="button">Copy share card</button>
        ${onReplay ? '<button class="btn ghost replay" type="button">Play again</button>' : ''}
      </div>
      ${statBlock}
      <h3 class="section-title">Breakdown</h3>
      <ol class="breakdown">${rows}</ol>
      <div class="come-back">
        <span>Come back tomorrow</span>
        <b class="mono countdown"></b>
        <span class="muted small">until the next ${esc(category.name)} dive</span>
      </div>
      <div class="share-row">
        <a class="btn ghost" href="#/">Home</a>
        <a class="btn ghost" href="#/practice">Practice</a>
      </div>
    </section>`),
  );

  const meter = createMeter({ bars: 32, size: 'large' });
  $(root, '.meter-slot').appendChild(meter.node);
  const scoreEl = $(root, '.final-score');
  if (fresh) {
    countUp(scoreEl, result.score, 1200);
    setTimeout(() => meter.set(result.score), 150);
    if (result.score >= MAX_SCORE * 0.55) setTimeout(() => burst($(root, '.score-big'), { count: 40 }), 900);
  } else {
    scoreEl.textContent = result.score;
    meter.set(result.score);
  }

  const shareBtn = $(root, '.share');
  shareBtn.addEventListener('click', async () => {
    const text = shareText({ category, number, score: result.score, tiers: result.tiers, practice });
    const ok = await copyText(text);
    shareBtn.textContent = ok ? 'Copied! ✓' : 'Copy failed — long-press to copy';
    if (!ok) {
      const pre = el(`<pre class="share-fallback"></pre>`);
      pre.textContent = text;
      shareBtn.after(pre);
    }
    setTimeout(() => (shareBtn.textContent = 'Copy share card'), 2200);
  });
  $(root, '.replay')?.addEventListener('click', onReplay);

  return countdown($(root, '.countdown'));
}

// ------------------------------------------------------------------ help

export function showHelp() {
  const tiers = Object.values(TIERS)
    .map((t) => `<li>${t.emoji} ${tierBadge(t.id, t.label)} <b>${t.points}</b></li>`)
    .join('');
  const dlg = el(`
    <dialog class="help" aria-labelledby="help-title">
      <form method="dialog">
        <h2 id="help-title">How to play</h2>
        <ol class="help-steps">
          <li>Pick a dive. Each one has <b>${PROMPTS_PER_DAY} prompts</b>, the same for everyone today.</li>
          <li>Read the prompt (${PREVIEW_MS / 1000}s), then you get <b>${ROUND_MS / 1000} seconds</b> to type answers.</li>
          <li>Every valid answer counts, but only your <b>rarest one</b> scores for that prompt.</li>
          <li>When time’s up we reveal the rarest possible answer.</li>
        </ol>
        <ul class="tier-list">${tiers}</ul>
        <p class="muted small">Spelling’s forgiving: accents, capitals and small typos are fine, and nicknames often work. Facts are current to the end of 2025 unless the prompt says otherwise.</p>
        <button class="btn primary wide" value="ok">Let’s dive</button>
      </form>
    </dialog>`);
  document.body.appendChild(dlg);
  dlg.addEventListener('close', () => {
    markHelpSeen();
    dlg.remove();
  });
  dlg.addEventListener('click', (e) => {
    if (e.target === dlg) dlg.close();
  });
  dlg.showModal();
}
