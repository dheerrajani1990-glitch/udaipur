// Every shipped puzzle must pass validation, and every prompt's rarest answer
// must be findable by its own name.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { validatePuzzle, preparePuzzle } from '../src/puzzle.js';
import { findAnswer } from '../src/match.js';

const root = new URL('../data/', import.meta.url);
const { categories } = JSON.parse(readFileSync(new URL('categories.json', root)));

for (const c of categories) {
  for (const file of readdirSync(new URL(`${c.id}/`, root))) {
    test(`${c.id}/${file}`, () => {
      const raw = JSON.parse(readFileSync(new URL(`${c.id}/${file}`, root)));
      const { errors } = validatePuzzle(raw, { category: c.id, date: file.replace('.json', '') });
      assert.deepEqual(errors, []);
      for (const p of preparePuzzle(raw).prompts) {
        for (const a of p.answers) {
          const m = findAnswer(a.name, p.index);
          assert.ok(m && p.answers[m.index] === a, `"${a.name}" should match itself in "${p.text}"`);
        }
      }
    });
  }
}
