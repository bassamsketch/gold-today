import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hasNumbers, BUY_VIEW, SELL_VIEW } from '../app/js/views/buysell.js';
import { t, STRINGS } from '../app/js/i18n.js';

test('the Clear button shows beside the example once any box holds a number', () => {
  assert.equal(hasNumbers('', ''), false);
  assert.equal(hasNumbers('  ', '', ''), false);
  assert.equal(hasNumbers('20', ''), true);
  assert.equal(hasNumbers('', '950.000'), true);
  assert.equal(t('ar', 'clearFields'), 'مسح');
  assert.equal(t('en', 'clearFields'), 'Clear');
  assert.equal(t('ar', 'showExample'), 'عرض مثال');
});

test('every selling verdict has a headline, a line of advice and an icon, in both languages', () => {
  for (const verdict of ['over', 'good', 'usual', 'low', 'vlow']) {
    const v = SELL_VIEW[verdict];
    assert.ok(v && v.icon, verdict);
    for (const key of [v.head, v.tip]) assert.ok(STRINGS.ar[key] && STRINGS.en[key], `${verdict}: ${key}`);
  }
});

test('every buying verdict has a headline and an icon, and each has its line of advice, in both languages', () => {
  for (const pos of ['under', 'below', 'within', 'above', 'far']) {
    const v = BUY_VIEW[pos];
    assert.ok(v && v.icon, pos);
    assert.ok(STRINGS.ar[v.head] && STRINGS.en[v.head], `${pos}: ${v.head}`);
  }
  for (const key of ['baTipUnder', 'baTipBelow', 'baTipWithin', 'baTipAbove', 'baTipFar', 'baGuideGold', 'baGuideFair', 'saGuideValue', 'saGuideFair', 'baRowGold', 'baRowMaking', 'baRowVat', 'baRowExtra', 'baRowPrice', 'saRowValue', 'saRowKeeps', 'saRowAbove', 'saRowOffer', 'baWhy', 'baWhyNone', 'baBasis', 'baBarBasis']) {
    assert.ok(STRINGS.ar[key] && STRINGS.en[key], key);
  }
});

// The owner's own cases (2026-11-29), as the page says them.
test('the helper says the money, the normal range and the distance, not a bare label', () => {
  assert.equal(t('en', 'baGuideGold', 1573), 'The gold itself is worth about 1,573 rials today.');
  assert.equal(t('en', 'baGuideFair', 1772, 1891, false), 'A normal shop price for a plain piece, with making and VAT: 1,772 to 1,891 rials.');
  assert.equal(t('en', 'baGuideFair', 1751, 1964, true), 'A normal shop price for a small bar or coin of this weight: 1,751 to 1,964 rials.');
  assert.equal(t('en', 'baTipAbove', 59), 'This price is 59 rials above the normal range.');
  assert.equal(t('en', 'baTipWithin', 83), 'This price is in the normal range. The lowest normal price is 83 rials less.');
  assert.equal(t('en', 'baTipBelow', 122), 'This price is 122 rials below the normal range.');
  assert.equal(t('en', 'baPerGram', 5.1), '5.1 rials a gram');
  assert.equal(t('ar', 'baGuideGold', 1573), 'ثمن الذهب نفسه اليوم نحو 1,573 ريالاً.');
  assert.equal(t('ar', 'baGuideFair', 1772, 1891, false), 'السعر المعتاد في المحلات لقطعة بسيطة، مع المصنعية والضريبة: من 1,772 إلى 1,891 ريالاً.');
  assert.equal(t('ar', 'baTipAbove', 59), 'هذا السعر أعلى من المعتاد بـ 59 ريالاً.');
  assert.equal(t('ar', 'baPerGram', 5.1), '5.1 ريال للجرام');
  assert.equal(t('en', 'saGuideFair', 1479, 1542), 'Shops usually pay 1,479 to 1,542 rials for it.');
  assert.equal(t('en', 'saTipLow', 29), 'This offer is 29 rials below the usual range.');
  assert.equal(t('en', 'saTipUsual', 63), 'This offer is in the usual range. The highest usual offer is 63 rials more.');
  assert.equal(t('ar', 'saTipLow', 29), 'هذا العرض أقل من المعتاد بـ 29 ريالاً.');
  assert.equal(t('ar', 'saGuideFair', 1479, 1542), 'المعتاد أن تدفع المحلات مقابله من 1,479 إلى 1,542 ريالاً.');
});

test('a price at or under the gold\'s cost has its own headline and row, so the receipt adds up (review, 2026-11-29)', () => {
  assert.ok(BUY_VIEW.atcost && BUY_VIEW.atcost.icon);
  assert.equal(t('en', 'baHeadAtcost'), 'At the cost of the gold');
  assert.equal(t('ar', 'baHeadAtcost'), 'بسعر الذهب نفسه');
  assert.equal(t('en', 'baRowShort'), "Less than the gold's cost");
  assert.equal(t('ar', 'baRowShort'), 'أقل من ثمن الذهب');
  assert.ok(STRINGS.ar.baTipAtcost && STRINGS.en.baTipAtcost);
  // a range that rounds to one amount is said as one amount, in Arabic too
  assert.equal(t('ar', 'saGuideFair', 1.8, 1.8, 1), 'المعتاد أن تدفع المحلات مقابله نحو 1.8 ريال.');
  assert.equal(t('en', 'saGuideFair', 1.8, 1.8, 1), 'Shops usually pay about 1.8 rials for it.');
  assert.equal(t('ar', 'baGuideFair', 4.4, 4.4, false, 1), 'السعر المعتاد في المحلات لقطعة بسيطة، مع المصنعية والضريبة: نحو 4.4 ريال.');
});
