import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseNumber, ambiguousComma } from '../app/js/calc.js';


test('with both separators the last one is the decimal point, and a thousands mark sits before three digits', () => {
  assert.equal(parseNumber('1.234,5'), 1234.5); // was read as 1.2345
  assert.equal(parseNumber('3.500,00'), 3500);
  assert.equal(parseNumber('1,234.5'), 1234.5);
  assert.equal(parseNumber('1.200.000,5'), 1200000.5);
  assert.equal(parseNumber('1,2.5'), null);
  assert.equal(parseNumber('1٬5'), null); // was read as 15
  assert.equal(parseNumber('١٬٢٠٠٫٥'), 1200.5);
});

test('parseNumber reads Arabic digits and both decimal styles', () => {
  assert.equal(parseNumber('٣٫٥'), 3.5);
  assert.equal(parseNumber('3,5'), 3.5);
  assert.equal(parseNumber('1,200,000'), 1200000);
  assert.equal(parseNumber('1,200.5'), 1200.5);
  assert.equal(parseNumber('۱۲'), 12);
  assert.equal(parseNumber(' 12 '), 12);
  assert.equal(parseNumber('abc'), null);
  assert.equal(parseNumber(''), null);
});

test('a comma with three digits after it is ambiguous (thousands or baisa), so it is not guessed (BS5)', () => {
  assert.equal(parseNumber('950,500'), null);
  assert.equal(parseNumber('1,200'), null);
  assert.equal(parseNumber('950،500'), null); // the Arabic comma
  assert.equal(parseNumber('٣،٥'), 3.5);
  assert.equal(parseNumber('950,5'), 950.5);
  assert.equal(parseNumber('١٬٢٠٠'), 1200); // the Arabic thousands separator is never a decimal point
  assert.equal(parseNumber('1,200.500'), 1200.5);
});

test('a number with a comma before three digits is ambiguous, and says so', () => {
  assert.equal(ambiguousComma('1,200'), true);
  assert.equal(ambiguousComma('950،500'), true);
  assert.equal(ambiguousComma(' ١٬٢٠٠ '), false);
  assert.equal(ambiguousComma('12,5'), false);
  assert.equal(ambiguousComma('1,200,000'), false);
  assert.equal(ambiguousComma('abc'), false);
});
