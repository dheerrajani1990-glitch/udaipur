# Deep Cut

A daily, mobile-first trivia game where the **rarest valid answer wins**.
Each category ("dive") has 7 open-ended prompts a day, the same for every player.
You get a 3-second look at each prompt, then 25 seconds to type as many valid
answers as you can. Only your rarest answer on each prompt counts.

Built with Vite and vanilla JS. There's no backend: all player state lives in `localStorage`.

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # unit tests (matching, streaks, every data file)
npm run validate   # check all puzzle JSON (also runs before every build)
npm run build      # static site in dist/
npm run preview    # serve dist/ locally
```

### Testing helpers (URL parameters)

| Param | Effect |
| --- | --- |
| `?date=2026-12-22` | Pretend today is that date, to try upcoming puzzles. Results are saved under that date, so use a private window if you don't want it in your stats. |
| `?speed=10` | Makes every timer 10× faster (max 50×). It can only speed timers up, so it gives no advantage. |

Combine them, for example `/?date=2026-12-22&speed=10#/play/cricket`.

## Deploy

The build output is a plain static site in `dist/`. Asset paths are relative, so it works at a domain root or in a sub-folder.

- **Netlify:** set the base directory to `deep-cut` (`netlify.toml` covers the rest).
- **Vercel:** set the root directory to `deep-cut` (`vercel.json` covers the rest).
- **Anything else:** run `npm run build` and upload `dist/`.

## Content

```
data/
  categories.json            # the list of dives shown on the home screen
  cricket/2026-12-20.json    # one file per category per day
  football/…
  desi-food/…
```

### Add a new day

1. Copy an existing file to `data/<category>/<YYYY-MM-DD>.json`.
2. Set `"date"` to match the file name and write exactly **7 prompts**.
3. Run `npm run validate`, then build and deploy.

```json
{
  "category": "cricket",
  "date": "2026-12-23",
  "prompts": [
    {
      "text": "Name an Indian wicketkeeper",
      "answers": [
        { "name": "MS Dhoni", "aliases": ["dhoni", "mahi"], "tier": "common" },
        { "name": "Naren Tamhane", "aliases": ["tamhane"], "tier": "legendary" }
      ]
    }
  ]
}
```

| Tier (`"tier"`) | Points | Share square |
| --- | --- | --- |
| `common` | 10 | 🟩 |
| `uncommon` | 30 | 🟨 |
| `rare` | 60 | 🟦 |
| `deepcut` | 85 | 🟪 |
| `legendary` | 100 | 🟧 |
| no valid answer | 0 | ⬛ |

Tips for authoring:

- **Aliases.** Add surnames, nicknames, abbreviations and common alternate spellings, like `"csk"`, `"mahi"` or `"rasgulla"` for `"rosogolla"`. You don't need aliases for capital letters, accents, punctuation or spaces, because matching ignores them.
- **Typos.** Inputs and answers longer than 5 letters tolerate up to 2 wrong letters. If a typo is equally close to two different answers, it's rejected rather than guessed.
- **`"ignore"` (optional, per prompt).** These filler words are dropped before matching. For example, `"ignore": ["biryani"]` makes "Hyderabadi biryani" match the answer "Hyderabadi".
- **Legendary.** Usually give each prompt one `legendary` answer. The highest-tier answer is revealed when time runs out.
- **Make the answer list thorough.** A valid answer that isn't in the list gets rejected. For anything that can change over time, put a date bound in the prompt, like "(up to 2025)".
- The validator **fails** if a prompt count is wrong, a tier is unknown, or two answers share an alias. It **warns** about near-collisions within typo range, which are usually fine.

Puzzles are discovered automatically at build time (`import.meta.glob`), so there's no manifest to update. If a date has no file, the game rotates through existing puzzles so it never goes blank. Keep the archive topped up to avoid repeats.

### Add a new category

1. Add an entry to `data/categories.json`:
   ```json
   { "id": "bollywood", "name": "Bollywood", "emoji": "🎬", "accent": "#7CFF6B", "tagline": "Filmi deep cuts" }
   ```
2. Create `data/bollywood/` and add at least one day of puzzles.

The home screen, practice list, streaks and share card pick it up automatically. The dive number (#1, #2, …) counts from the category's earliest puzzle date.

## How it works

| File | Role |
| --- | --- |
| `src/config.js` | Timings, tiers and points, crowd-meter levels |
| `src/match.js` | Normalisation, aliases and Levenshtein matching (pure, unit-tested) |
| `src/puzzle.js` | Prepares and validates puzzles (shared with the Node validator) |
| `src/data.js` | Finds puzzle files, picks today's puzzle by local date, handles rotation fallback |
| `src/stats.js` / `src/storage.js` | Streak logic and `localStorage` persistence |
| `src/ui/play.js` | Round flow: preview → answer → reveal |
| `src/ui/screens.js` | Home, practice, results and help screens |
| `src/ui/meter.js` | The "Crowd Roar" score meter |
| `src/main.js` | Hash router and visible-viewport sizing |

- **Daily vs practice.** The daily dive saves progress after every answer. Reloading mid-prompt counts that prompt as played, so refreshing can't be used to retry it. Practice replays past dives (and today's, once played) and never changes streaks or stats.
- **Keyboard.** The play screen is sized to `visualViewport`, so the answer bar sits just above the on-screen keyboard. The input is never re-created, so the keyboard stays open between prompts.
- **Stats** (per category): games played, current and max streak, and best score. A streak survives until you miss a full day.
