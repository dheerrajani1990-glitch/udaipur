/**
 * Entry point: hash router + viewport handling.
 *
 * Routes (plain #names, so they also survive sandboxed/embedded hosting)
 *   #                           home (today's dives)
 *   #play-<cat>                 today's daily dive
 *   #results-<cat>              today's daily results
 *   #practice                   pick a past dive
 *   #practice-<cat>-<date>      replay a past dive (no stats)
 */
import '@fontsource-variable/bricolage-grotesque';
import '@fontsource-variable/jetbrains-mono';
import './styles.css';

import { getCategory, loadPuzzle, todayKey, availableDates } from './data.js';
import { getDailyResult, getProgress, saveDaily, savePractice } from './storage.js';
import { isDateKey } from './date.js';
import { mountPlay } from './ui/play.js';
import { renderHome, renderPractice, renderResults } from './ui/screens.js';

const app = document.getElementById('app');
let cleanup = null;
/** Results of a practice run, shown once right after finishing. */
let practiceResult = null;
/** Category whose daily dive was just finished (results get the celebration). */
let freshDaily = null;

/** "#practice-desi-food-2026-12-20" -> { view: 'practice', cat: 'desi-food', date: '2026-12-20' } */
function parseHash(hash) {
  const h = decodeURIComponent(hash.replace(/^#\/?/, '')).replace(/\//g, '-');
  const m = h.match(/^(play|results|practice)(?:-(.+?))?(?:-(\d{4}-\d{2}-\d{2}))?$/);
  if (!m) return { view: 'home' };
  return { view: m[1], cat: m[2] ? getCategory(m[2]) : null, date: m[3] || null };
}

// Keep layouts sized to the *visible* viewport so the answer bar sits right
// above the on-screen keyboard (iOS doesn't resize the layout viewport).
function syncViewport() {
  const vv = window.visualViewport;
  const h = vv ? vv.height : window.innerHeight;
  const top = vv ? vv.offsetTop : 0;
  document.documentElement.style.setProperty('--vvh', `${h}px`);
  document.documentElement.style.setProperty('--vvtop', `${top}px`);
}
syncViewport();
window.visualViewport?.addEventListener('resize', syncViewport);
window.visualViewport?.addEventListener('scroll', syncViewport);
window.addEventListener('resize', syncViewport);

function go(hash) {
  if (location.hash === hash || (hash === '#' && !location.hash)) route();
  else location.hash = hash;
}

function setAccent(color) {
  document.documentElement.style.setProperty('--accent', color || '#B98CFF');
}

async function route() {
  cleanup?.();
  cleanup = null;
  window.scrollTo(0, 0);
  const { view, cat: category, date } = parseHash(location.hash);
  const today = todayKey();
  document.body.dataset.screen = view;

  try {
    if (view === 'play' && category && !date) {
      return await startDive(category, today, false);
    }
    if (view === 'results' && category && !date) {
      const result = getDailyResult(category.id, today);
      if (!result) return go(`#play-${category.id}`);
      // Celebrate (count-up, confetti) only right after finishing, not on revisits.
      const fresh = freshDaily === category.id;
      freshDaily = null;
      setAccent(category.accent);
      cleanup = await renderResults(app, { category, date: today, result, practice: false, fresh });
      return;
    }
    if (view === 'practice' && !category && !date) {
      setAccent();
      return renderPractice(app, { today });
    }
    if (view === 'practice' && category && isDateKey(date)) {
      // Only past dives (or today's, once the daily is done) can be practised.
      const allowed =
        availableDates(category.id).includes(date) && (date < today || (date === today && getDailyResult(category.id, today)));
      if (!allowed) return go('#practice');
      if (practiceResult?.key === `${category.id}/${date}`) {
        const { result } = practiceResult;
        practiceResult = null;
        setAccent(category.accent);
        cleanup = await renderResults(app, {
          category, date, result, practice: true, fresh: true,
          onReplay: () => go(`#practice-${category.id}-${date}`),
        });
        return;
      }
      return await startDive(category, date, true);
    }
    setAccent();
    cleanup = renderHome(app, { today });
  } catch (err) {
    console.error(err);
    app.innerHTML = `<section class="screen center"><h2>Something went sideways</h2>
      <p class="muted">${String(err.message || err)}</p><a class="btn primary" href="#">Home</a></section>`;
  }
}

async function startDive(category, date, practice) {
  setAccent(category.accent);
  if (!practice && getDailyResult(category.id, date)) return go(`#results-${category.id}`);
  const { puzzle, number } = await loadPuzzle(category.id, date);
  const resume = practice ? null : getProgress(category.id, date);
  const game = mountPlay(app, {
    category, puzzle, date, number, practice, resume,
    onFinish(result) {
      if (practice) {
        savePractice(category.id, date, result.score);
        practiceResult = { key: `${category.id}/${date}`, result };
        // Re-route to the same hash: the practice branch shows results once.
        route();
      } else {
        saveDaily(category.id, date, result);
        freshDaily = category.id;
        go(`#results-${category.id}`);
      }
    },
    onQuit: () => go(practice ? '#practice' : '#'),
  });
  cleanup = () => game.destroy();
}

window.addEventListener('hashchange', route);
route();
