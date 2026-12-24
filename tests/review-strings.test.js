import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { textTable, spareSamples } from '../scripts/review-strings.mjs';

// The sheet for checking the Arabic stopped being written on 12 December 2026: a new template had no sample and the
// script broke, and nothing said so (review, 2026-12-24).
test('the wording sheet can be written, with every template filled in', () => {
  assert.doesNotMatch(textTable(), /undefined|NaN|\bnull\b|\[object/);
  assert.deepEqual(spareSamples(), []);
});

test('the wording sheet holds the texts of this version: run "node scripts/review-strings.mjs" after changing them', () => {
  const sheet = readFileSync(new URL('../docs/arabic-review.md', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  assert.ok(sheet.includes(textTable()));
});
