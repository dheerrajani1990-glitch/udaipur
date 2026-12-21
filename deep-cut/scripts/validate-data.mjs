#!/usr/bin/env node
/**
 * Validates every puzzle in data/ before a build:
 *   npm run validate
 * Fails (exit 1) on errors such as a wrong prompt count, unknown tier, or two
 * answers sharing an alias. Prints warnings for near-collisions.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validatePuzzle } from '../src/puzzle.js';

const dataDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'data');
const quiet = process.argv.includes('--quiet');
let errorCount = 0;
let warningCount = 0;
let fileCount = 0;

const { categories } = JSON.parse(readFileSync(join(dataDir, 'categories.json'), 'utf8'));
const ids = new Set();
for (const c of categories) {
  for (const field of ['id', 'name', 'emoji', 'accent']) {
    if (!c[field]) { console.error(`✗ categories.json: a category is missing "${field}"`); errorCount++; }
  }
  if (ids.has(c.id)) { console.error(`✗ categories.json: duplicate id "${c.id}"`); errorCount++; }
  ids.add(c.id);
  try {
    if (!statSync(join(dataDir, c.id)).isDirectory()) throw new Error();
  } catch {
    console.error(`✗ categories.json: "${c.id}" has no data/${c.id}/ folder`);
    errorCount++;
  }
}

for (const dir of readdirSync(dataDir)) {
  const full = join(dataDir, dir);
  if (!statSync(full).isDirectory()) continue;
  if (!ids.has(dir)) console.warn(`! data/${dir}/ is not listed in categories.json (it will be ignored)`);
  for (const file of readdirSync(full).sort()) {
    if (!file.endsWith('.json')) continue;
    fileCount++;
    const rel = `data/${dir}/${file}`;
    const date = file.replace(/\.json$/, '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      console.error(`✗ ${rel}: file name must be YYYY-MM-DD.json`);
      errorCount++;
      continue;
    }
    let raw;
    try {
      raw = JSON.parse(readFileSync(join(full, file), 'utf8'));
    } catch (e) {
      console.error(`✗ ${rel}: invalid JSON — ${e.message}`);
      errorCount++;
      continue;
    }
    const { errors, warnings } = validatePuzzle(raw, { category: dir, date });
    errors.forEach((m) => console.error(`✗ ${rel}: ${m}`));
    if (!quiet) warnings.forEach((m) => console.warn(`! ${rel}: ${m}`));
    errorCount += errors.length;
    warningCount += warnings.length;
  }
}

console.log(`\nChecked ${fileCount} puzzle file(s): ${errorCount} error(s), ${warningCount} warning(s).`);
process.exit(errorCount ? 1 : 0);
