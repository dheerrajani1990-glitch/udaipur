/**
 * Entry point: hash router + viewport handling.
 *
 * Routes
 *   #/                          home (today's dives)
 *   #/play/<cat>                today's daily dive
 *   #/results/<cat>             today's daily results
 *   #/practice                  pick a past dive
 *   #/practice/<cat>/<date>     replay a past dive (no stats)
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
  if (location.hash === hash) route();
  else location.hash = hash;
}

function setAccent(color) {
  document.documentElement.style.setProperty('--accent', color || '#B98CFF');
}

async function route() {
  cleanup?.();
  cleanup = null;
  window.scrollTo(0, 0);
  const parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  const today = todayKey();
  document.body.dataset.screen = parts[0] || 'home';

  try {
    if (parts[0] === 'play' && getCategory(parts[1])) {
      return await startDive(getCategory(parts[1]), today, false);
    }
    if (parts[0] === 'results' && getCategory(parts[1])) {
      const category = getCategory(parts[1]);
      const result = getDailyResult(category.id, today);
      if (!result) return go(`#/play/${category.id}`);
      // Celebrate (count-up, confetti) only right after finishing, not on revisits.
      const fresh = sessionStorage.getItem('deepcut:fresh') === category.id;
      sessionStorage.removeItem('deepcut:fresh');
      setAccent(category.accent);
      cleanup = await renderResults(app, { category, date: today, result, practice: false, fresh });
      return;
    }
    if (parts[0] === 'practice' && parts.length === 1) {
      setAccent();
      return renderPractice(app, { today });
    }
    if (parts[0] === 'practice' && getCategory(parts[1]) && isDateKey(parts[2])) {
      const category = getCategory(parts[1]);
      const date = parts[2];
      // Only past dives (or today's, once the daily is done) can be practised.
      const allowed =
        availableDates(category.id).includes(date) && (date < today || (date === today && getDailyResult(category.id, today)));
      if (!allowed) return go('#/practice');
      if (practiceResult?.key === `${category.id}/${date}`) {
        const { result } = practiceResult;
        practiceResult = null;
        setAccent(category.accent);
        cleanup = await renderResults(app, {
          category, date, result, practice: true, fresh: true,
          onReplay: () => go(`#/practice/${category.id}/${date}`),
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
      <p class="muted">${String(err.message || err)}</p><a class="btn primary" href="#/">Home</a></section>`;
  }
}

async function startDive(category, date, practice) {
  setAccent(category.accent);
  if (!practice && getDailyResult(category.id, date)) return go(`#/results/${category.id}`);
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
        sessionStorage.setItem('deepcut:fresh', category.id);
        go(`#/results/${category.id}`);
      }
    },
    onQuit: () => go(practice ? '#/practice' : '#/'),
  });
  cleanup = () => game.destroy();
}

window.addEventListener('hashchange', route);
route();
