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
  for (const key of ['baTipUnder', 'baTipBelow', 'baTipWithin', 'baTipAbove', 'baTipFar', 'baGuideGold', 'baGuideFair', 'saGuideValue', 'saGuideFair', 'baRowGold', 'baRowMaking', 'baRowVat', 'baRowExtra', 'baRowPrice', 'saRowValue', 'saRowKeeps', 'saRowAbove', 'saRowOffer', 'baWhy', 'baWhyNone', 'baBasis', 'baBarBasis', 'baRowShopGold', 'baRowShopMaking', 'baRowUnderShop', 'baBasisShop']) {
    assert.ok(STRINGS.ar[key] && STRINGS.en[key], key);
  }
});

// The owner's own cases (2026-11-29), as the page says them.
test('the helper says the money, the normal range and the distance, not a bare label', () => {
  assert.equal(t('en', 'baGuideGold', 1573), 'The gold itself is worth about 1,573 rials today.');
  assert.equal(t('en', 'baGuideFair', 1812, 2051, false), 'A normal shop price, with making and VAT: 1,812 to 2,051 rials.');
  assert.equal(t('en', 'baGuideFair', 1768, 1819, true), 'A normal shop price for a bar or coin of this weight: 1,768 to 1,819 rials.');
  assert.equal(t('en', 'baTipAbove', 59), 'This price is 59 rials above the normal range.');
  assert.equal(t('en', 'baTipWithin', 43, 0, false), 'This price is in the lower half of the normal range. The lowest normal price is 43 rials less.');
  assert.equal(t('en', 'baTipWithin', 188, 0, true), 'This price is in the upper half of the normal range. The lowest normal price is 188 rials less.');
  assert.equal(t('en', 'baTipWithin', 0, 0, false), 'This is the lowest normal price.');
  assert.equal(t('ar', 'baTipWithin', 188, 0, true), 'هذا السعر في النصف الأعلى من النطاق المعتاد، وأقل سعر معتاد ينقص عنه بـ 188 ريالاً.');
  assert.equal(t('ar', 'baTipWithin', 43, 0, false), 'هذا السعر في النصف الأدنى من النطاق المعتاد، وأقل سعر معتاد ينقص عنه بـ 43 ريالاً.');
  assert.equal(t('en', 'baTipBelow', 122), 'This price is 122 rials below the normal range.');
  assert.equal(t('en', 'baPerGram', 5.1), '5.1 rials a gram');
  assert.equal(t('ar', 'baGuideGold', 1573), 'ثمن الذهب نفسه اليوم نحو 1,573 ريالاً.');
  assert.equal(t('ar', 'baGuideFair', 1812, 2051, false), 'السعر المعتاد في المحلات، مع المصنعية والضريبة: من 1,812 إلى 2,051 ريالاً.');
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
  assert.equal(t('ar', 'baGuideFair', 4.4, 4.4, false, 1), 'السعر المعتاد في المحلات، مع المصنعية والضريبة: نحو 4.4 ريال.');
});

// From what Oman's jewellers and guides published in November 2026 (docs/research-oman-prices-2026-11-29.md).
test('the folded lines give the researched ranges and say where they come from', () => {
  const iso = new RegExp(`[${String.fromCharCode(0x2066, 0x2069)}]`, 'g'), plain = (s) => s.replace(iso, '');
  assert.equal(t('en', 'baWhy', 5.1, 4, 10), "Shops usually add 4 to 10 rials a gram over the gold's cost, from plain pieces to fine work. Here the making and the shop's profit come to 5.1 rials a gram.");
  assert.equal(t('ar', 'baWhy', 5.1, 4, 10), 'المعتاد أن تضيف المحلات فوق ثمن الذهب من 4 إلى 10 ريالات للجرام، من القطع البسيطة إلى الدقيقة الصنع. وهنا تبلغ المصنعية مع ربح المحل 5.1 ريال للجرام.');
  assert.ok(t('en', 'baWhyNone', 4, 10).startsWith('Shops usually add 4 to 10 rials a gram'));
  assert.ok(t('en', 'baBarBasis', 3, 6).includes('usually costs 3% to 6% more than its gold'));
  assert.ok(t('en', 'baBarBasis', 3, 6).includes('carry no VAT in Oman'));
  assert.ok(plain(t('ar', 'baBarBasis', 3, 6)).includes('بـ 3% إلى 6%'));
  assert.ok(t('en', 'baBasis').includes('about 1.5% to 6% above the world price'));
  assert.ok(t('en', 'boardNote').startsWith('This is the world price.'));
  assert.ok(plain(t('ar', 'boardNote')).includes('ضريبة القيمة المضافة 5%'));
  assert.ok(STRINGS.ar.saExchange && STRINGS.en.saExchange);
});

test('the shop\'s own receipt names the posted rate, the making charge and the gold\'s own worth, in both languages', () => {
  assert.equal(t('en', 'baShopRate', 43.85, 22, '29 November', 'Gulf News'), 'Oman shops posted 43.850 rials a gram for 22 karat on 29 November (Gulf News).');
  assert.equal(t('ar', 'baShopRate', 43.85, 22, '29 نوفمبر', 'Gulf News'), 'أعلنت محلات عُمان 43.850 ريال للجرام لعيار 22 يوم 29 نوفمبر (Gulf News).');
  assert.equal(t('en', 'baAtRate', 43.85), '43.850 rials a gram');
  assert.equal(t('ar', 'baAtRate', 43.85), '43.850 ريال للجرام');
  assert.equal(t('en', 'baMakingUsual', 2, 8), 'Making charges usually run from 2 to 8 rials a gram, from plain pieces to fine work, and can be negotiated.');
  assert.equal(t('ar', 'baMakingUsual', 2, 8), 'المصنعية عادةً من 2 إلى 8 ريالات للجرام، من القطع البسيطة إلى الدقيقة الصنع، وتقبل المساومة.');
  assert.equal(t('en', 'baWorldGold', 829), 'At the world price, the gold alone is worth about 829 rials.');
  assert.equal(t('ar', 'baWorldGold', 829), 'بالسعر العالمي يساوي الذهب وحده نحو 829 ريالاً.');
  // the figures above are at the shops' own rate, so this text does not speak of a gap over the world price
  assert.ok(!t('en', 'baBasisShop').includes('world price') && !t('ar', 'baBasisShop').includes('العالمي'));
});
