import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalize, toKey, levenshtein, buildIndex, findAnswer } from '../src/match.js';

const prompt = {
  answers: [
    { name: 'MS Dhoni', aliases: ['dhoni', 'mahi'], tier: 'common' },
    { name: 'Wriddhiman Saha', aliases: ['saha'], tier: 'uncommon' },
    { name: 'Luka Modrić', aliases: [], tier: 'uncommon' },
    { name: 'Long on', aliases: [], tier: 'uncommon' },
    { name: 'Long off', aliases: [], tier: 'uncommon' },
    { name: "Samuel Eto'o", aliases: [], tier: 'rare' },
    { name: 'Naren Tamhane', aliases: [], tier: 'legendary' },
  ],
};
const idx = buildIndex(prompt);
const name = (input) => {
  const m = findAnswer(input, idx);
  return m ? prompt.answers[m.index].name : null;
};

test('normalize strips case, accents, punctuation and a leading "the"', () => {
  assert.equal(normalize('  Luka MODRIĆ!! '), 'luka modric');
  assert.equal(normalize("Eto'o"), 'etoo');
  assert.equal(normalize('The Gabba'), 'gabba');
  assert.equal(normalize('Brighton & Hove'), 'brighton and hove');
  assert.equal(toKey('M.S. Dhoni'), 'msdhoni');
});

test('normalize drops ignore words but never empties the input', () => {
  assert.equal(normalize('Hyderabadi Biryani', ['biryani']), 'hyderabadi');
  assert.equal(normalize('Biryani', ['biryani']), 'biryani');
});

test('levenshtein', () => {
  assert.equal(levenshtein('kitten', 'sitting'), 3);
  assert.equal(levenshtein('dhoni', 'dhoni'), 0);
  assert.equal(levenshtein('abcdefgh', 'zzzzzzzz', 2), 3); // early exit caps at max+1
});

test('exact names and aliases match', () => {
  assert.equal(name('ms dhoni'), 'MS Dhoni');
  assert.equal(name('MSDHONI'), 'MS Dhoni');
  assert.equal(name('Mahi'), 'MS Dhoni');
  assert.equal(name('LUKA MODRIC'), 'Luka Modrić');
  assert.equal(name('Luka Modric'), 'Luka Modrić');
  assert.equal(name('Samuel Eto o'), "Samuel Eto'o");
});

test('typos up to distance 2 accepted only for names longer than 5 letters', () => {
  assert.equal(name('Naren Tamhne'), 'Naren Tamhane');
  assert.equal(name('naran tamhne'), 'Naren Tamhane');
  assert.equal(name('Wridhiman saha'), 'Wriddhiman Saha');
  assert.equal(name('dhonni'), null); // the only 6+ letter key nearby is "msdhoni" (distance 3)
});

test('short inputs need an exact match', () => {
  assert.equal(name('dhon'), null);
  assert.equal(name('sahaa'), null);
  assert.equal(name('mahii'), null);
});

test('exact match wins over a fuzzy one; ambiguous typos are rejected', () => {
  assert.equal(name('long on'), 'Long on');
  assert.equal(name('long off'), 'Long off');
  assert.equal(name('long of'), null); // 1 away from both
});

test('nonsense and empty input', () => {
  assert.equal(name(''), null);
  assert.equal(name('   !!! '), null);
  assert.equal(name('Sachin Tendulkar'), null);
});
