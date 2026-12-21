import { test } from 'node:test';
import assert from 'node:assert/strict';
import { recordDaily, currentStreak, emptyStats } from '../src/stats.js';
import { daysBetween, addDays } from '../src/date.js';

test('date helpers', () => {
  assert.equal(daysBetween('2026-12-20', '2026-12-21'), 1);
  assert.equal(daysBetween('2026-12-31', '2027-01-01'), 1);
  assert.equal(daysBetween('2026-03-28', '2026-03-30'), 2); // across a DST change
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
});

test('streak grows on consecutive days and resets after a gap', () => {
  let s = emptyStats();
  s = recordDaily(s, '2026-12-20', { score: 100 });
  s = recordDaily(s, '2026-12-21', { score: 300 });
  assert.equal(s.streak, 2);
  assert.equal(s.best, 300);
  s = recordDaily(s, '2026-12-23', { score: 50 });
  assert.equal(s.streak, 1);
  assert.equal(s.maxStreak, 2);
  assert.equal(s.played, 3);
});

test('replaying a recorded day changes nothing', () => {
  let s = recordDaily(emptyStats(), '2026-12-20', { score: 100 });
  const again = recordDaily(s, '2026-12-20', { score: 700 });
  assert.equal(again.played, 1);
  assert.equal(again.best, 100);
});

test('displayed streak lapses after a missed day', () => {
  const s = recordDaily(emptyStats(), '2026-12-20', { score: 1 });
  assert.equal(currentStreak(s, '2026-12-20'), 1);
  assert.equal(currentStreak(s, '2026-12-21'), 1);
  assert.equal(currentStreak(s, '2026-12-22'), 0);
});
