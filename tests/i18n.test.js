import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { STRINGS, t, agoText, monthYear, lastPriceText, durationText, isolatePct, newsText, closeDay, longDay, sinceDay, visitDay, weekdayName } from '../app/js/i18n.js';

const NB = String.fromCharCode(0xa0); // a space that does not break: "بـ" stays on the line of its number

test('durations use months under two years and agree in Arabic', () => {
  assert.equal(durationText('ar', 6), '6 أشهر');
  assert.equal(durationText('ar', 18), '18 شهراً');
  assert.equal(durationText('ar', 43), '4 سنوات');
  assert.equal(durationText('ar', 106), '9 سنوات');
  assert.equal(durationText('ar', 316), '26 سنة');
  assert.equal(durationText('en', 106), '9 years');
  assert.equal(durationText('en', 6), '6 months');
});

test('short durations use the Arabic dual and singular forms', () => {
  assert.equal(durationText('ar', 1), 'شهر');
  assert.equal(durationText('ar', 2), 'شهرين');
  assert.equal(durationText('ar', 26), 'سنتين');
  assert.equal(durationText('en', 26), '2 years');
});

test('the Android steps fit the renamed Chrome menu and a bar at the top or the bottom', () => {
  for (const lang of ['ar', 'en']) assert.ok(t(lang, 'installAndroid').includes('⋮'));
  assert.ok(t('ar', 'installAndroid').includes('«تثبيت»'));
  assert.ok(!t('ar', 'installAndroid').includes('أعلى الشاشة'));
  assert.ok(t('en', 'installAndroid').includes('"Install"'));
  assert.ok(!t('en', 'installAndroid').includes('at the top'));
});

test('the install button says what it does, and the next line names the second tap', () => {
  assert.equal(t('ar', 'installNow'), 'تثبيت التطبيق');
  assert.equal(t('en', 'installNow'), 'Install the app');
  assert.ok(t('ar', 'installNext').includes('«تثبيت»'));
  assert.ok(t('en', 'installNext').includes('"Install"'));
  assert.ok(t('ar', 'installNext').includes('الزر أدناه')); // the line sits above the button
  assert.ok(t('en', 'installNext').includes('button below'));
  assert.ok(!t('ar', 'installNext').includes('مرة أخرى')); // "again" could attach to the window
  assert.ok(t('ar', 'installedText').includes('«ذهب اليوم»'));
  assert.ok(t('en', 'installedText').includes('ذهب اليوم'));
});

test('the Future tab is now called Outlook', () => {
  assert.equal(t('ar', 'tabFuture'), 'التوقعات');
  assert.equal(t('en', 'tabFuture'), 'Outlook');
});

test('price check amounts agree with their numbers in Arabic', () => {
  assert.equal(t('ar', 'rialWord', 810), 'ريالات');
  assert.equal(t('ar', 'rialWord', 140), 'ريالاً');
  assert.equal(t('ar', 'rialWord', 100), 'ريال');
});

test('the new sections state facts, not advice', () => {
  for (const lang of ['ar', 'en']) {
    for (const [key, v] of Object.entries(STRINGS[lang])) {
      if (typeof v !== 'string') continue;
      assert.ok(!/مناسب|ننصح|good time|we recommend|you should/i.test(v), `${lang}.${key}`);
    }
  }
});

test('Arabic and English have the same keys', () => {
  assert.deepEqual(Object.keys(STRINGS.ar).sort(), Object.keys(STRINGS.en).sort());
});

test('agoText plural forms', () => {
  assert.equal(agoText('ar', 3), 'تم التحديث الآن');
  assert.equal(agoText('ar', 7), 'آخر تحديث قبل 7 ثوانٍ');
  assert.equal(agoText('ar', 30), 'آخر تحديث قبل 30 ثانية');
  assert.equal(agoText('en', 30), 'updated 30 seconds ago');
});

test('t fills templates and falls back to the key', () => {
  assert.equal(t('en', 'karatN', 22), '22 karat');
  assert.equal(t('ar', 'karatN', 22), 'عيار 22');
  assert.equal(t('en', 'no-such-key'), 'no-such-key');
});

test('monthYear names months in each language', () => {
  assert.equal(monthYear('ar', '2019-03'), 'مارس 2019');
  assert.equal(monthYear('en', '2019-03'), 'March 2019');
  assert.equal(monthYear('en', null), '');
});

test('agoText switches to minutes after a minute', () => {
  assert.equal(agoText('en', 847), 'updated 14 minutes ago');
  assert.equal(agoText('en', 75), 'updated 1 minute ago');
  assert.equal(agoText('ar', 75), 'آخر تحديث قبل دقيقة');
  assert.equal(agoText('ar', 150), 'آخر تحديث قبل دقيقتين');
  assert.equal(agoText('ar', 400), 'آخر تحديث قبل 6 دقائق');
  assert.equal(agoText('ar', 847), 'آخر تحديث قبل 14 دقيقة');
});

test('lastPriceText names the Muscat day and time of an old price', () => {
  const now = Date.parse('2026-11-25T12:00:00Z');
  const en = lastPriceText('en', Date.parse('2026-11-24T11:10:00Z'), now);
  assert.ok(en.includes('Tuesday') && en.includes('3:10'), en);
  const ar = lastPriceText('ar', Date.parse('2026-11-24T11:10:00Z'), now);
  assert.ok(ar.includes('الثلاثاء') && ar.includes('3:10'), ar);
  assert.ok(lastPriceText('en', Date.parse('2026-11-10T11:10:00Z'), now).includes('10'), 'older than a week shows the date');
});

test('the delayed message no longer says "slightly"', () => {
  assert.ok(!t('ar', 'delayed').includes('قليلاً'));
});

test('year wording says the past 12 months, not this year', () => {
  for (const k of ['mood0', 'mood1', 'mood2', 'mood3', 'mood4']) assert.ok(t('ar', k).includes('12 شهراً'), k);
  for (const [key, args] of [['stLevel', [true, null]], ['stLevel', [false, null]], ['stBig', [true, null]], ['stBig', [false, null]]]) {
    assert.ok(t('ar', key, ...args).includes('في 12 شهراً'), key);
    assert.ok(t('en', key, ...args).includes('in 12 months'), key);
  }
});

test('targets due in December read as the end of the year', () => {
  assert.equal(t('ar', 'targetBy', '2027-12'), 'نهاية 2027');
  assert.equal(t('en', 'targetBy', '2027-12'), 'end of 2027');
  assert.equal(t('ar', 'targetBy', '2027-06'), 'بحلول يونيو 2027');
});

test('the first page says the day in a headline, a figure and one line that stands out (owner, 2026-12-04)', () => {
  // the headline: today, or the day of the price when that is not today
  assert.equal(t('en', 'storyHead', 'drop'), 'Gold dropped today');
  assert.equal(t('en', 'storyHead', 'fall'), 'Gold fell today');
  assert.equal(t('en', 'storyHead', 'flat'), 'Gold is steady today');
  assert.equal(t('en', 'storyHead', 'rise'), 'Gold rose today');
  assert.equal(t('en', 'storyHead', 'jump'), 'Gold jumped today');
  assert.equal(t('en', 'storyHead', 'drop', 'on Friday'), 'Gold dropped on Friday');
  assert.equal(t('en', 'storyHead', 'flat', 'yesterday'), 'Gold was steady yesterday');
  assert.equal(t('ar', 'storyHead', 'drop'), 'هبط الذهب اليوم');
  assert.equal(t('ar', 'storyHead', 'fall'), 'انخفض الذهب اليوم');
  assert.equal(t('ar', 'storyHead', 'flat'), 'الذهب مستقر اليوم');
  assert.equal(t('ar', 'storyHead', 'rise'), 'ارتفع الذهب اليوم');
  assert.equal(t('ar', 'storyHead', 'jump'), 'قفز الذهب اليوم');
  assert.equal(t('ar', 'storyHead', 'rise', 'يوم الجمعة'), 'ارتفع الذهب يوم الجمعة');
  assert.equal(t('ar', 'storyHead', 'flat', 'أمس'), 'استقر الذهب أمس');
  // the figure says cheaper or more, never an arrow alone
  assert.equal(t('en', 'less', '1.112', 'yesterday'), '1.112 rials cheaper than yesterday');
  assert.equal(t('en', 'more', '0.919', 'on Friday'), '0.919 rials more than on Friday');
  assert.equal(t('en', 'less', '10.65', 'yesterday', 'AED'), '10.65 dirhams cheaper than yesterday');
  assert.equal(t('ar', 'less', '1.112', 'أمس'), `أرخص من أمس بـ${NB}1.112${NB}ريال`);
  assert.equal(t('ar', 'more', '0.919', 'يوم الجمعة'), `أغلى من يوم الجمعة بـ${NB}0.919${NB}ريال`);
  // without a close to compare with, the headline is plain and short enough for one line
  assert.equal(t('en', 'storyPlain'), 'Gold price today');
  assert.equal(t('ar', 'storyPlain'), 'سعر الذهب اليوم');
  // the line that stands out
  assert.equal(t('en', 'stBig', false, '19 November'), 'The biggest one-day fall since 19 November');
  assert.equal(t('en', 'stBig', true, null), 'The biggest one-day rise in 12 months');
  assert.equal(t('en', 'stLevel', true, '9 November'), 'The highest price since 9 November');
  assert.equal(t('en', 'stLevel', false, null), 'The lowest price in 12 months');
  assert.equal(t('en', 'stRun', false, 3), 'Down for the third day in a row');
  assert.equal(t('en', 'stRun', true, 10), 'Up for the tenth day in a row');
  assert.equal(t('en', 'stRun', true, 12), 'Up 12 days in a row');
  assert.equal(t('ar', 'stBig', false, '19 نوفمبر'), 'أكبر انخفاض في يوم واحد منذ 19 نوفمبر');
  assert.equal(t('ar', 'stLevel', true, '9 نوفمبر'), 'أعلى سعر منذ 9 نوفمبر');
  assert.equal(t('ar', 'stLevel', false, null), 'أدنى سعر في 12 شهراً');
  assert.equal(t('ar', 'stRun', false, 3), 'انخفاض لليوم الثالث على التوالي');
  assert.equal(t('ar', 'stRun', true, 12), 'ارتفاع 12 يوماً على التوالي');
});

test('the days, the comparisons and the two personal lines say which way in words (owner, 2026-12-04)', () => {
  assert.equal(t('en', 'cmpWord', 'week', 1), 'more than a week ago');
  assert.equal(t('en', 'cmpWord', 'month', -1), 'cheaper than a month ago');
  assert.equal(t('en', 'cmpWord', 'year', 0), 'the same as a year ago');
  // "أغلى من قبل أسبوع" can be read as "dearer than before": the Arabic names last week (review, 2026-12-04)
  assert.equal(t('ar', 'cmpWord', 'week', 1), 'أغلى من الأسبوع الماضي');
  assert.equal(t('ar', 'cmpWord', 'month', -1), 'أرخص من الشهر الماضي');
  assert.equal(t('ar', 'cmpWord', 'year', 0), 'نفس سعر العام الماضي');
  assert.equal(t('en', 'cmpAgo', 'month'), 'A month ago');
  assert.equal(t('ar', 'cmpAgo', 'year'), 'قبل سنة');
  // a past day's price is named as its closing price, so it is not read as today's; today's own says "so far"
  assert.equal(t('en', 'dayPrice', '42.415'), 'Closing price 42.415 rials per gram');
  assert.equal(t('ar', 'dayPrice', '42.415'), 'سعر الإغلاق 42.415 ريال للجرام');
  assert.equal(t('en', 'dayNow', '41.303'), '41.303 rials per gram so far');
  assert.equal(t('ar', 'dayNow', '41.303'), '41.303 ريال للجرام حتى الآن');
  assert.equal(t('en', 'dayYesterday', 'Thursday 3 December'), 'Yesterday, Thursday 3 December');
  assert.equal(t('ar', 'dayYesterday', 'الخميس 3 ديسمبر'), 'أمس، الخميس 3 ديسمبر');
  // a close shown because the live price cannot be read names its day
  assert.equal(t('en', 'closeOfDay', 'Thursday'), "Thursday's closing price");
  assert.equal(t('ar', 'closeOfDay', 'الخميس'), 'سعر إغلاق يوم الخميس');
  assert.equal(t('en', 'dayAria', 'Thursday', '0.919', 1), 'Thursday: up 0.919 rials');
  assert.equal(t('en', 'dayAria', 'Today', '1.112', -1), 'Today: down 1.112 rials');
  assert.equal(t('en', 'dayAria', 'Monday', '0.000', 0), 'Monday: no change');
  assert.equal(t('ar', 'dayAria', 'الخميس', '0.919', 1), 'الخميس: ارتفاع 0.919 ريال');
  assert.equal(t('ar', 'dayAria', 'الاثنين', '0.000', 0), 'الاثنين: دون تغيير');
  assert.equal(t('en', 'visitLabel', 'Tuesday'), 'Your last visit: Tuesday');
  assert.equal(t('en', 'visitMove', '0.397', 1), '0.397 rials per gram more since then');
  assert.equal(t('en', 'visitMove', '0.397', -1), '0.397 rials per gram cheaper since then');
  assert.equal(t('en', 'visitMove', '0.000', 0), 'The same price as then');
  assert.equal(t('ar', 'visitLabel', 'الثلاثاء'), 'آخر زيارة: الثلاثاء');
  assert.equal(t('ar', 'visitMove', '0.397', 1), `أغلى بـ${NB}0.397${NB}ريال للجرام منذ ذلك الحين`);
  assert.equal(t('ar', 'visitMove', '0.000', 0), 'السعر نفسه منذ ذلك الحين');
  // the My gold line uses the tab's own words: an estimate ("about"), and amounts that agree in Arabic
  assert.equal(t('en', 'goldAbout', 1961.4), 'About 1,961 rials if sold today');
  assert.equal(t('en', 'goldMove', 53, -1, 'yesterday'), '53 rials less than yesterday');
  assert.equal(t('en', 'goldMove', 1, 1, 'on Friday'), '1 rial more than on Friday');
  assert.equal(t('ar', 'goldAbout', 1961.4), 'نحو 1,961 ريالاً لو بيع اليوم');
  assert.equal(t('ar', 'goldMove', 53, -1, 'أمس'), `أقل من أمس بـ${NB}53${NB}ريالاً`);
  assert.equal(t('ar', 'goldMove', 5, 1, 'يوم الجمعة'), `أكثر من يوم الجمعة بـ${NB}5${NB}ريالات`);
});

test('days are named in full, a date takes its year only when it is not this year', () => {
  assert.equal(longDay('en', '2026-12-04'), 'Friday 4 December');
  assert.equal(longDay('ar', '2026-12-04'), 'الجمعة 4 ديسمبر');
  assert.equal(weekdayName('en', '2026-12-03', true), 'Thu');
  assert.equal(weekdayName('en', '2026-12-03'), 'Thursday');
  assert.equal(weekdayName('ar', '2026-12-03', true), 'الخميس');
  const now = Date.parse('2026-12-04T06:35:00Z');
  assert.equal(sinceDay('en', '2026-11-19', now), '19 November');
  assert.equal(sinceDay('en', '2025-12-09', now), '9 December 2025');
  assert.equal(sinceDay('ar', '2025-12-09', now), '9 ديسمبر 2025');
  // a visit is named by its weekday within the week, else by its date
  assert.equal(visitDay('en', '2026-12-01', now), 'Tuesday');
  assert.equal(visitDay('ar', '2026-12-01', now), 'الثلاثاء');
  assert.equal(visitDay('en', '2026-11-20', now), '20 November');
  assert.equal(visitDay('en', '2025-12-20', now), '20 December 2025');
});

test('the weekend status does not call the souq closed', () => {
  assert.ok(!t('ar', 'closed').includes('السوق'));
  assert.ok(t('ar', 'closed').includes('الاثنين'));
});

test('rials and pieces agree with their numbers in Arabic', () => {
  assert.ok(t('ar', 'range', 2183, 2276).includes('و2,276 ريالاً'), t('ar', 'range', 2183, 2276));
  assert.ok(t('ar', 'range', 300, 1000).endsWith('1,000 ريال حسب المحل'), t('ar', 'range', 300, 1000));
  assert.ok(t('ar', 'covers', 1, 2).includes('قطعة واحدة من قطعتين'), t('ar', 'covers', 1, 2));
  assert.ok(t('ar', 'covers', 2, 3).includes('قطعتان من 3 قطع'), t('ar', 'covers', 2, 3));
  assert.ok(t('ar', 'covers', 3, 12).includes('3 قطع من 12 قطعة'), t('ar', 'covers', 3, 12));
});

test('monthYear shows a year alone when the month is unknown', () => {
  assert.equal(monthYear('ar', '2019'), '2019');
});

test('amounts agree with their numbers in every display currency', () => {
  assert.ok(t('ar', 'range', 2183, 2276, 'AED').endsWith('و2,276 درهماً حسب المحل'), t('ar', 'range', 2183, 2276, 'AED'));
  assert.equal(t('ar', 'worthToday', 449, 'USD'), 'تُباع اليوم بنحو 449 دولاراً');
  assert.equal(t('ar', 'worthToday', 405, 'EUR'), 'تُباع اليوم بنحو 405 يورو');
  assert.equal(t('ar', 'worthToday', 7, 'AED'), 'تُباع اليوم بنحو 7 دراهم');
  assert.equal(t('ar', 'worthToday', 1130.34, 'LBP'), 'تُباع اليوم بنحو 1,130.3 مليون ليرة');
  assert.equal(t('en', 'worthToday', 1130.34, 'LBP'), 'Would sell for about 1,130.3 million pounds today');
  // rials read exactly as before
  assert.equal(t('ar', 'worthToday', 449), 'تُباع اليوم بنحو 449 ريالاً');
  assert.ok(t('ar', 'range', 2183, 2276).endsWith('و2,276 ريالاً حسب المحل'));
});

test('each currency has its name, short label, per-gram unit and board caption', () => {
  assert.equal(t('ar', 'curName', 'LBP'), 'ليرة لبنانية');
  assert.equal(t('ar', 'curShort', 'OMR'), 'ريال');
  assert.equal(t('en', 'curShort', 'AED'), 'AED');
  assert.equal(t('ar', 'curPerGram', 'LBP'), 'مليون ليرة للجرام');
  assert.equal(t('en', 'curPerGram', 'EUR'), 'euros per gram');
  assert.equal(t('ar', 'boardIn', 'LBP'), 'بملايين الليرات اللبنانية');
  assert.equal(t('ar', 'boardIn', 'OMR'), 'بالريال العماني');
  assert.equal(t('ar', 'curUnit', 'AED'), 'درهم');
});

test('the currency button names its visible code, and shared pound prices say Lebanese', () => {
  assert.ok(t('en', 'curAria', 'Omani rial', 'OMR').includes('OMR'));
  assert.equal(t('ar', 'curPerGramFull', 'LBP'), 'مليون ليرة لبنانية للجرام');
  assert.equal(t('en', 'curPerGramFull', 'LBP'), 'million Lebanese pounds per gram');
  assert.equal(t('en', 'curPerGramFull', 'AED'), 'dirhams per gram');
  assert.ok(t('ar', 'pcConverted', '9,074 درهماً').startsWith('السعر المطلوب'));
});

test('Arabic percentages keep the sign to the right of the number, everywhere', () => {
  const LRI = String.fromCharCode(0x2066), PDI = String.fromCharCode(0x2069); // left-to-right isolate
  assert.ok(t('ar', 'belowRecord', 34).includes(`${LRI}34%${PDI}`), JSON.stringify(t('ar', 'belowRecord', 34)));
  assert.ok(t('ar', 'missBest', 12, true).includes(`${LRI}12%${PDI}`));
  assert.ok(t('ar', 'fallsT').includes(`${LRI}20%${PDI}`));
  assert.ok(t('ar', 'boardNote').includes(`${LRI}5%${PDI}`));
  assert.ok(t('ar', 'pcWhy', 17).includes(`${LRI}17%${PDI}`));
  assert.ok(t('ar', 'g22').includes(`${LRI}91.6%${PDI}`));
  assert.ok(t('ar', 'totalUp', 41, '14').includes(`(${LRI}14%${PDI})`));
  // every Arabic string: no bare percentage left, and English is untouched
  const wrapped = new RegExp(`${LRI}[+−-]?[0-9][0-9.,]*%${PDI}`, 'g');
  for (const key of Object.keys(STRINGS.ar)) {
    const v = typeof STRINGS.ar[key] === 'string' ? t('ar', key) : '';
    assert.ok(!/[0-9]%/.test(v.replace(wrapped, '')), `${key}: ${v}`);
  }
  assert.ok(!t('en', 'belowRecord', 34).includes(LRI));
  // the daily news line comes from data, not from these strings, and gets the same treatment
  assert.equal(isolatePct('ارتفع الذهب 1.2% ثم −0.4%'), `ارتفع الذهب ${LRI}1.2%${PDI} ثم ${LRI}−0.4%${PDI}`);
});

test('the change line names a weekday only within the week, else the date (TD5)', () => {
  const now = Date.parse('2026-11-26T10:00:00Z'); // Thursday
  assert.equal(closeDay('en', '2026-11-25', true, now), 'yesterday');
  assert.equal(closeDay('en', '2026-11-23', false, now), 'on Monday');
  assert.equal(closeDay('en', '2026-11-19', false, now), 'on 19 November');
  assert.equal(closeDay('ar', '2026-11-19', false, now), 'يوم 19 نوفمبر');
});

test('the news line shows only when the file holds text, so a bad file cannot stop the app (TD4)', () => {
  const LRI = String.fromCharCode(0x2066), PDI = String.fromCharCode(0x2069);
  assert.equal(newsText({ ar: ['ارتفع'], en: 'Up' }, 'ar'), null);
  assert.equal(newsText({ ar: '   ', en: 'Up' }, 'ar'), null);
  assert.equal(newsText(null, 'en'), null);
  assert.equal(newsText({ ar: 'ارتفع 1.2%', en: 'Up 1.2%' }, 'en'), 'Up 1.2%');
  assert.equal(newsText({ ar: 'ارتفع 1.2%', en: 'Up 1.2%' }, 'ar'), `ارتفع ${LRI}1.2%${PDI}`);
});

test('each check names its moment in the title, and the offer result is said in rials (U2, U3, U4)', () => {
  assert.equal(t('ar', 'pcTitle'), 'قبل الشراء: هل السعر معتاد؟');
  assert.equal(t('ar', 'offerTitle'), 'قبل البيع: هل العرض معتاد؟');
  assert.equal(t('en', 'pcTitle'), 'Before buying: is this a normal price?');
  assert.equal(t('ar', 'offerMoney', 809.136, 29.3, 'below'), 'قيمة الذهب اليوم نحو 809 ريالات، والعرض أقل منها بـ 29 ريالاً.');
  assert.equal(t('ar', 'offerMoney', 809.136, 4, 'above'), 'قيمة الذهب اليوم نحو 809 ريالات، والعرض أعلى منها بـ 4 ريالات.');
  assert.equal(t('ar', 'offerMoney', 809.136, 0.2, 'same'), 'قيمة الذهب اليوم نحو 809 ريالات، والعرض يساويها تقريباً.');
  assert.equal(t('en', 'offerMoney', 809.136, 29.3, 'below'), "Today's gold value is about 809 rials, and the offer is 29 rials below it.");
  assert.equal(t('en', 'offerMoney', 809.136, 0.2, 'same'), "Today's gold value is about 809 rials, and the offer is about the same.");
  // the percent line, the bar's label, the break-even line and the red lines above the titles are gone
  for (const gone of ['gapBelow', 'gapAbove', 'offerValue', 'noExtra', 'pcTarget', 'pcWhen', 'ocWhen', 'jbWhen']) {
    assert.equal(STRINGS.ar[gone], undefined, gone);
    assert.equal(STRINGS.en[gone], undefined, gone);
  }
});

test('the price check has one way to give the price: the rate-and-making route is gone (owner, 2026-11-26)', () => {
  for (const gone of ['pcAlt', 'pcAltNote', 'making', 'perGramMode', 'percentMode', 'shopRate', 'shopRateHint', 'badMaking', 'badRate', 'vat24']) {
    assert.equal(STRINGS.ar[gone], undefined, gone);
    assert.equal(STRINGS.en[gone], undefined, gone);
  }
  assert.equal(t('ar', 'pcFullHint'), 'إذا ذكر المحل سعر الجرام والمصنعية فقط، يمكن طلب السعر الكامل مع الضريبة.');
  assert.equal(t('en', 'pcFullHint'), 'If the shop gives only a rate per gram and a making charge, ask for the full price with VAT.');
});

test('the offer verdict names the deal, gives the money, the usual range for the piece and a tip (owner, 2026-11-26)', () => {
  assert.equal(t('ar', 'offerHeadLow'), 'عرض منخفض');
  assert.equal(t('ar', 'offerHeadClose'), 'عرض جيد');
  assert.equal(t('en', 'offerHeadAbove'), 'An excellent offer');
  assert.equal(t('ar', 'offerNoteLow', 34, 101), 'المعتاد أن تدفع المحلات أقل من قيمة الذهب بنحو 34 إلى 101 ريال فقط.');
  assert.equal(t('ar', 'offerNoteUsual', 34, 101), 'المعتاد أن تدفع المحلات أقل من قيمة الذهب بنحو 34 إلى 101 ريال، وهذا العرض ضمن ذلك.');
  assert.equal(t('en', 'offerNoteClose', 34, 101), 'Shops usually pay about 34 to 101 rials under the gold value, so this offer is closer to the full value.');
  assert.equal(t('ar', 'offerNoteUsual', 1, 1), 'المعتاد أن تدفع المحلات أقل من قيمة الذهب بنحو 1 ريال، وهذا العرض ضمن ذلك.');
  assert.equal(t('ar', 'offerTipLow'), 'يُستحسن سؤال محل آخر قبل البيع.');
  assert.equal(t('en', 'offerTipUsual'), 'Another shop may offer a little more.');
  // the old one-line verdicts and the saving section are gone
  for (const gone of ['verdictAbove', 'verdictClose', 'verdictUsual', 'verdictLow', 'jbTitle', 'jbIntro', 'jbBarRow', 'jbJewelRow', 'jbRange', 'jbDiff', 'jbOnlyMoney', 'jbFine']) {
    assert.equal(STRINGS.ar[gone], undefined, gone);
  }
});

test('an offer far above the gold value is named unusual, and the offer box says who pays (owner, 2026-11-29)', () => {
  assert.equal(t('en', 'offerHeadOver'), 'An unusual offer');
  assert.equal(t('ar', 'offerHeadOver'), 'عرض غير معتاد');
  assert.equal(t('en', 'offerNoteOver'), "Shops pay less than the gold's value when they buy it, so an offer this far above it is unusual.");
  assert.equal(t('ar', 'offerNoteOver'), 'المحلات تشتري الذهب بأقل من قيمته، ولذلك فإن عرضاً أعلى منها بهذا القدر غير معتاد.');
  // a price for buying a piece is always above the gold value: the tip sends it to the buying check
  assert.ok(t('en', 'offerTipOver').includes('Before buying'));
  assert.ok(t('ar', 'offerTipOver').includes('قبل الشراء'));
  assert.ok(t('en', 'pcTitle').startsWith('Before buying') && t('ar', 'pcTitle').startsWith('قبل الشراء'));
  // "the shop's offer" could be read as a price the shop asks: the label and the intro now say the shop pays
  assert.equal(t('en', 'offerAmount'), 'What the shop offers to pay for the gold, in rials');
  assert.equal(t('ar', 'offerAmount'), 'المبلغ الذي يعرض المحل دفعه مقابل الذهب، بالريال');
  assert.equal(t('en', 'ocIntro'), "For selling gold to a shop. Compares what the shop offers to pay with today's gold value.");
  assert.equal(t('ar', 'ocIntro'), 'عند بيع الذهب لمحل: يقارن المبلغ الذي يعرض المحل دفعه بقيمة الذهب اليوم.');
});

test('the checks say a price under the VAT, small pieces to a tenth of a rial, and where the deduction comes from (review, 2026-11-29)', () => {
  const iso = new RegExp(`[${String.fromCharCode(0x2066, 0x2069)}]`, 'g'), plain = (s) => s.replace(iso, '');
  assert.equal(t('en', 'pcNoteUnderVat', 41), 'The 5% VAT alone on this gold is about 41 rials, so a price this low is unusual.');
  assert.equal(plain(t('ar', 'pcNoteUnderVat', 41)), 'ضريبة القيمة المضافة 5% وحدها على هذا الذهب نحو 41 ريالاً، ولذلك فإن سعراً بهذا الانخفاض غير معتاد.');
  assert.equal(t('en', 'pcMoney', 3.39, -0.3, 1), 'The gold in this piece is worth about 3.4 rials, and the price is 0.3 rials below it.');
  assert.equal(t('ar', 'pcMoney', 3.39, 0.5, 1), 'ثمن الذهب في القطعة نحو 3.4 ريال، والمحل يطلب فوقه 0.5 ريال.');
  assert.equal(t('ar', 'offerMoney', 4.14, 0.4, 'below', 1), 'قيمة الذهب اليوم نحو 4.1 ريال، والعرض أقل منها بـ 0.4 ريال.');
  assert.equal(t('en', 'offerNoteLow', 0.1, 0.2, 1), 'Shops usually pay only about 0.1 to 0.2 rials under the gold value.');
  assert.equal(t('en', 'pcNote', false, 'within', 0.4, 0.7, 1), 'Shops usually ask about 0.4 to 0.7 rials on top of the gold for a plain piece in Muscat, and this price is within that.');
  assert.equal(t('en', 'offerBasis', 2, 6, false), 'An estimate: when shops buy jewellery, they usually take 2% to 6% off the gold value. Shops differ.');
  assert.equal(t('en', 'offerBasis', 0.5, 1.5, true), 'An estimate: when shops buy bars and coins, they usually take 0.5% to 1.5% off the gold value. Shops differ.');
  assert.equal(plain(t('ar', 'offerBasis', 2, 6, false)), 'تقدير: عند شراء المشغولات، تخصم المحلات عادةً من 2% إلى 6% من قيمة الذهب. الأسعار تختلف من محل إلى آخر.');
  assert.equal(plain(t('ar', 'offerBasis', 0.5, 1.5, true)), 'تقدير: عند شراء السبائك والعملات، تخصم المحلات عادةً من 0.5% إلى 1.5% من قيمة الذهب. الأسعار تختلف من محل إلى آخر.');
  // the English headline matches the Arabic one and the section's own question ("is this a normal offer?")
  assert.equal(t('en', 'offerHeadUsual'), 'A normal offer');
});

test('the price verdict names the price, gives the money, the usual extra for the piece and a tip (owner, 2026-11-26)', () => {
  assert.equal(t('ar', 'pcHeadWithin'), 'سعر عادي');
  assert.equal(t('ar', 'pcHeadAbove'), 'سعر مرتفع');
  assert.equal(t('en', 'pcHeadBelow'), 'A good price');
  assert.equal(t('en', 'pcHeadUnder'), 'An unusual price');
  assert.equal(t('ar', 'pcMoney', 810, 140), 'ثمن الذهب في القطعة نحو 810 ريالات، والمحل يطلب فوقه 140 ريالاً.');
  assert.equal(t('ar', 'pcMoney', 810, 0), 'ثمن الذهب في القطعة نحو 810 ريالات، والسعر يساويه تقريباً.');
  assert.equal(t('ar', 'pcMoney', 810, -10), 'ثمن الذهب في القطعة نحو 810 ريالات، والسعر أقل منه بـ 10 ريالات.');
  assert.equal(t('en', 'pcMoney', 810, 140), 'The gold in this piece is worth about 810 rials, and the shop asks 140 rials on top.');
  assert.equal(t('ar', 'pcNote', false, 'within', 104, 167), 'المعتاد للقطع البسيطة في مسقط أن يطلب المحل فوق ثمن الذهب نحو 104 إلى 167 ريالاً، وهذا السعر ضمن ذلك.');
  assert.equal(t('en', 'pcNote', true, 'above', 9, 64), 'Shops usually ask about 9 to 64 rials on top of the gold for a small bar or coin, and this price is higher.');
  assert.equal(t('ar', 'pcTipAbove'), 'يُستحسن سؤال محل آخر قبل الشراء، إلا إن كانت القطعة بتصميم دقيق.');
  for (const gone of ['pcWithin', 'pcBelow', 'pcAbove', 'pcBarWithin', 'pcBarBelow', 'pcBarAbove', 'pcUnder', 'pcRange', 'pcGold', 'pcExtra']) {
    assert.equal(STRINGS.ar[gone], undefined, gone);
  }
});

// The month picker in My gold read "Past month": a second monthLabel further down the table, the Outlook's,
// silently replaced it (browser QA, 2026-11-29).
test('no key is written twice in a language table', () => {
  const lines = readFileSync(new URL('../app/js/i18n.js', import.meta.url), 'utf8').split('\n');
  let table = null;
  const seen = {}, twice = [];
  for (const line of lines) {
    const start = /^const (ar|en) = \{/.exec(line);
    if (start) { table = start[1]; seen[table] = new Set(); continue; }
    if (table && line.startsWith('};')) { table = null; continue; }
    const key = table && /^  ([A-Za-z0-9_]+):/.exec(line)?.[1];
    if (!key) continue;
    if (seen[table].has(key)) twice.push(`${table}.${key}`);
    seen[table].add(key);
  }
  assert.ok(seen.ar.size > 200 && seen.en.size > 200, 'both tables were read');
  assert.deepEqual(twice, []);
  assert.equal(t('en', 'monthPick'), 'Month');
  assert.equal(t('ar', 'monthPick'), 'الشهر');
});

test('wording corrections after the independent review (2026-11-29)', () => {
  const iso = new RegExp(`[${String.fromCharCode(0x2066, 0x2069)}]`, 'g'), plain = (s) => s.replace(iso, '');
  // the weekend figure is the saved close of Friday
  assert.equal(t('en', 'closed'), "World gold trading is closed until early Monday (Muscat time).\nThis is Friday's closing price.");
  assert.equal(t('ar', 'closed'), 'تداول الذهب العالمي متوقف حتى فجر الاثنين.\nهذا سعر إغلاق يوم الجمعة.');
  // gains rest on an estimate of what shops pay
  assert.equal(plain(t('en', 'gainUp', 3200, 'March 2019', 1190, 37)), 'Paid 3,200 rials in March 2019, now up about 1,190 rials (37%)');
  assert.equal(plain(t('en', 'totalDown', 120, 4)), 'Down about 120 rials (4%) since bought');
  assert.ok(plain(t('ar', 'gainUp', 3200, 'مارس 2019', 1190, 37)).includes('الربح حتى الآن نحو 1,190 ريالاً (37%)'));
  assert.ok(plain(t('ar', 'totalUp', 1190, 37)).startsWith('الربح منذ الشراء نحو 1,190 ريالاً'));
  // the home screen does not protect the pieces from deleting the app
  assert.ok(!t('en', 'storageNote').includes('keeps them safe'));
  assert.ok(t('en', 'storageNote').includes('Deleting the app deletes them'));
  assert.ok(t('ar', 'storageNote').includes('حذف التطبيق يحذفها'));
  assert.equal(t('en', 'covers', 2, 3), '(counts only the pieces with a price paid: 2 of 3)');
  assert.equal(t('en', 'range', 4.2, 4.4), 'About 4 rials, depending on the shop'); // read "Between 4 and 4 rials"
  assert.equal(t('ar', 'range', 4.2, 4.4), 'نحو 4 ريالات حسب المحل');
  assert.equal(t('en', 'range', 795, 828), 'Between 795 and 828 rials, depending on the shop');
  assert.equal(t('en', 'pcPer100', 64), 'That is about 64 rials back for every 100 rials paid.');
  assert.equal(t('ar', 'pcPer100', 64), 'أي يعود نحو 64 ريالاً من كل 100 ريال دُفعت.');
  for (const key of ['pcTipFar', 'pcTipFarBar', 'badComma', 'saveFailed']) assert.ok(STRINGS.ar[key] && STRINGS.en[key], key);
});

// ---- the Outlook's three screens (owner, 2026-12-04) ----
const ISO = new RegExp(`[${String.fromCharCode(0x2066, 0x2069)}]`, 'g');
const bare = (s) => s.replace(ISO, '').split(NB).join(' '); // without the marks that keep a percentage and "بـ" in place

test('the forecasts headline counts the banks and says which way, in both languages', () => {
  const ar = (n, side = 'up') => t('ar', 'banksHead', n, side, '2027-12');
  assert.equal(ar(1), 'يتوقع بنك واحد سعراً أعلى بنهاية 2027');
  assert.equal(ar(2), 'يتوقع بنكان سعراً أعلى بنهاية 2027');
  assert.equal(ar(4), 'تتوقع 4 بنوك سعراً أعلى بنهاية 2027');
  assert.equal(ar(11), 'تتوقع 11 بنكاً سعراً أعلى بنهاية 2027');
  assert.equal(ar(4, 'down'), 'تتوقع 4 بنوك سعراً أقل بنهاية 2027');
  assert.ok(ar(4, 'both').includes('أعلى وأقل من سعر اليوم'), ar(4, 'both'));
  assert.equal(t('en', 'banksHead', 4, 'up', '2027-12'), '4 banks expect a higher price by the end of 2027');
  assert.equal(t('en', 'banksHead', 1, 'down', '2027-06'), '1 bank expects a lower price by June 2027');
  assert.equal(t('en', 'banksHead', 3, 'both', '2027-12'), "3 banks expect prices above and below today's by the end of 2027");
  assert.equal(t('en', 'banksHead', 2, 'same', '2027-12'), "2 banks expect about today's price by the end of 2027");
  assert.equal(t('en', 'fcLabel', false), "Banks' forecasts");
  assert.equal(t('en', 'fcLabel', true), "Bank's forecast");
});

test('for a buyer the forecasts are said in money a gram against today, as a condition and never a promise', () => {
  assert.equal(t('en', 'fcBuy', 'up', '11.2', '18.6', '2027-12', 4), 'If the forecasts are right, a gram would be worth 11.2 to 18.6 rials more than today by the end of 2027.');
  assert.equal(t('en', 'fcBuy', 'up', '11.2', '11.2', '2027-12', 1), 'If the forecast is right, a gram would be worth 11.2 rials more than today by the end of 2027.');
  assert.equal(t('en', 'fcBuy', 'down', '2.0', '6.1', '2027-12', 4), 'If the forecasts are right, a gram would be worth 2.0 to 6.1 rials less than today by the end of 2027.');
  assert.equal(t('en', 'fcBuy', 'both', '2.0', '6.1', '2027-12', 4), 'If the forecasts are right, a gram would be worth between 2.0 rials less and 6.1 rials more than today by the end of 2027.');
  assert.equal(t('en', 'fcBuy', 'same', '0.0', '0.0', '2027-12', 4), 'If the forecasts are right, a gram would be worth about the same as today by the end of 2027.');
  // a lowest forecast that shows as today's price: "up to", never "0.0 to" (review, 2026-12-04)
  assert.equal(t('en', 'fcBuy', 'up', '0.0', '5.2', '2027-12', 4), 'If the forecasts are right, a gram would be worth up to 5.2 rials more than today by the end of 2027.');
  assert.equal(t('en', 'fcBuy', 'down', '0', '52', '2027-12', 4, 'AED'), 'If the forecasts are right, a gram would be worth up to 52 dirhams less than today by the end of 2027.');
  assert.equal(bare(t('ar', 'fcBuy', 'up', '11.2', '18.6', '2027-12', 4)), 'إن صحّت التوقعات، يزيد سعر الجرام عن سعر اليوم بـ 11.2 إلى 18.6 ريال بنهاية 2027.');
  assert.equal(bare(t('ar', 'fcBuy', 'down', '110', '186', '2027-12', 1, 'AED')), 'إن صحّ التوقع، يقل سعر الجرام عن سعر اليوم بـ 110 إلى 186 درهماً بنهاية 2027.');
  assert.equal(bare(t('ar', 'fcBuy', 'up', '0.0', '5.2', '2027-12', 4)), 'إن صحّت التوقعات، يزيد سعر الجرام عن سعر اليوم بما يصل إلى 5.2 ريال بنهاية 2027.');
  assert.equal(bare(t('ar', 'fcBuy', 'both', '4.0', '2.8', '2027-12', 4)), 'إن صحّت التوقعات، يكون سعر الجرام بنهاية 2027 بين 4.0 ريال أقل من سعر اليوم و2.8 ريال أعلى منه.');
});

test('for a seller the forecasts are set against the highest price', () => {
  assert.equal(t('en', 'fcSell', 'below', '1.9', '8.7', '61.4', 4), 'Even if they are right, a gram stays 1.9 to 8.7 rials below its highest price, 61.4.');
  assert.equal(t('en', 'fcSell', 'below', '8.7', '8.7', '61.4', 1), 'Even if it is right, a gram stays 8.7 rials below its highest price, 61.4.');
  assert.equal(t('en', 'fcSell', 'below', '0.0', '8.7', '61.4', 4), 'Even if they are right, a gram stays up to 8.7 rials below its highest price, 61.4.');
  assert.equal(t('en', 'fcSell', 'above', '1.0', '5.0', '61.4', 4), 'If they are right, a gram passes its highest price, 61.4, by 1.0 to 5.0 rials.');
  assert.equal(t('en', 'fcSell', 'both', '3.0', '2.0', '61.4', 4), 'If they are right, a gram ends between 3.0 rials below its highest price, 61.4, and 2.0 rials above it.');
  assert.equal(t('en', 'fcSell', 'at', '0.0', '0.0', '61.4', 1), 'If it is right, a gram returns to its highest price, 61.4.');
  assert.equal(bare(t('ar', 'fcSell', 'below', '1.9', '8.7', '61.4', 4)), 'حتى إن صحّت التوقعات، يبقى سعر الجرام أقل من أعلى سعر له، وهو 61.4، بـ 1.9 إلى 8.7 ريال.');
  assert.equal(bare(t('ar', 'fcSell', 'above', '10', '50', '586', 1, 'AED')), 'إن صحّ التوقع، يتجاوز سعر الجرام أعلى سعر له، وهو 586، بـ 10 إلى 50 درهماً.');
  assert.equal(bare(t('ar', 'fcSell', 'at', '0.0', '0.0', '61.4', 4)), 'إن صحّت التوقعات، يعود سعر الجرام إلى أعلى سعر له، وهو 61.4.');
});

test('earlier forecasts say how far off they were and which way', () => {
  assert.equal(t('en', 'missBest', 9, true), 'The closest forecast was 9% too low');
  assert.equal(t('en', 'missBest', 0, true), 'The closest forecast was right');
  assert.equal(t('en', 'missAvg', 7, true, true), 'The average forecast is 7% above the year so far');
  assert.equal(t('en', 'missAvg', 7, false, false), 'The average forecast was 7% too low');
  assert.equal(bare(t('ar', 'missBest', 15, true)), 'أقرب توقع كان أقل من السعر الفعلي بـ 15%');
  assert.equal(bare(t('ar', 'missAvg', 7, true, true)), 'متوسط التوقعات أعلى من السعر الفعلي حتى الآن بـ 7%');
  assert.equal(t('en', 'missVerdict', 'both'), 'Forecasts have been too low and too high.');
  assert.equal(t('en', 'missVerdict', 'low'), 'Forecasts were too low each time.');
  assert.equal(t('ar', 'missVerdict', 'both'), 'أخطأت التوقعات بالزيادة وبالنقص.');
});

test('the price now is read for a buyer against the year, and for a seller against the highest and earlier prices', () => {
  assert.equal(t('en', 'yrLow', '43.7', '20 November', '2.6'), "Lowest in 12 months: 43.7 rials a gram on 20 November, 2.6 rials below today's price.");
  assert.equal(bare(t('ar', 'yrLow', '43.7', '20 نوفمبر', '2.6')), 'أدنى سعر في آخر 12 شهراً: 43.7 ريال للجرام في 20 نوفمبر، أقل من سعر اليوم بـ 2.6 ريال.');
  assert.equal(bare(t('ar', 'yrLow', '428', '20 نوفمبر', '25', 'AED')), 'أدنى سعر في آخر 12 شهراً: 428 درهماً للجرام في 20 نوفمبر، أقل من سعر اليوم بـ 25 درهماً.');
  assert.equal(t('en', 'yrLowToday'), "Today's price is at the lowest of the past 12 months.");
  assert.equal(t('en', 'sellGap', '20.7', '28 January 2026', true), 'A gram is worth 20.7 rials less than at its highest, on 28 January 2026.');
  assert.equal(t('en', 'sellGap', '20.7', 'January 1980', false), 'A gram is worth 20.7 rials less than at its highest, in January 1980.');
  assert.equal(bare(t('ar', 'sellGap', '20.7', '28 يناير 2026', true)), 'سعر الجرام اليوم أقل بـ 20.7 ريال من أعلى سعر له، في 28 يناير 2026.');
  // the same on 10 grams, so a per-gram figure has the size of a piece
  assert.equal(t('en', 'on10', 207, 207), 'On 10 grams, that is 207 rials.');
  assert.equal(t('en', 'on10', 112, 186), 'On 10 grams, that is 112 to 186 rials.');
  assert.equal(t('en', 'on10', 0, 52), 'On 10 grams, that is up to 52 rials.');
  assert.equal(t('en', 'on10', 1920, 1920, 'AED'), 'On 10 grams, that is 1,920 dirhams.');
  assert.equal(t('ar', 'on10', 202, 202), 'أي 202 ريال لكل 10 جرامات.');
  assert.equal(t('ar', 'on10', 115, 183), 'أي 115 إلى 183 ريالاً لكل 10 جرامات.');
  assert.equal(t('ar', 'on10', 0, 52), 'أي حتى 52 ريالاً لكل 10 جرامات.');
  assert.equal(t('en', 'thenNow', '5.7', -1), '5.7 rials less today');
  assert.equal(t('en', 'thenNow', '23.7', 1), '23.7 rials more today');
  assert.equal(t('en', 'thenNow', '0.0', 0), 'The same price today');
  assert.equal(bare(t('ar', 'thenNow', '5.7', -1)), 'اليوم أقل بـ 5.7 ريال');
  assert.equal(bare(t('ar', 'thenNow', '65', 1, 'AED')), 'اليوم أعلى بـ 65 درهماً');
  assert.equal(t('en', 'agoYears', 1), 'A year ago');
  assert.equal(t('en', 'agoYears', 5), '5 years ago');
  assert.equal(t('ar', 'agoYears', 1), 'قبل سنة');
  assert.equal(t('ar', 'agoYears', 10), 'قبل 10 سنوات');
  assert.equal(t('en', 'priceThen'), 'Price then');
});

test('the history says what happened after earlier falls without promising it again', () => {
  assert.equal(t('en', 'pastHead', 5, true), 'After 5 earlier falls, gold returned to its highest each time');
  assert.equal(t('en', 'pastHead', 1, true), 'After its one earlier fall, gold returned to its highest');
  assert.equal(t('en', 'pastHead', 5, false), 'After 5 big falls since 1971, gold returned to its highest each time');
  assert.equal(t('ar', 'pastHead', 5, true), 'بعد 5 انخفاضات سابقة، عاد الذهب إلى أعلى سعره في كل مرة');
  assert.equal(t('ar', 'pastHead', 2, true), 'بعد انخفاضين سابقين، عاد الذهب إلى أعلى سعره في المرتين');
  assert.equal(t('ar', 'pastHead', 1, true), 'بعد الانخفاض السابق، عاد الذهب إلى أعلى سعره');
  assert.equal(t('ar', 'pastHead', 12, true), 'بعد 12 انخفاضاً سابقاً، عاد الذهب إلى أعلى سعره في كل مرة');
  assert.equal(t('ar', 'pastHead', 5, false), 'بعد 5 انخفاضات كبيرة منذ 1971، عاد الذهب إلى أعلى سعره في كل مرة');
  assert.equal(t('en', 'pastNote'), 'What happened before is not a promise.');
  assert.equal(t('ar', 'pastNote'), 'ما حدث سابقاً ليس وعداً.');
  // this fall is said with today's gap, the figure the Price now screen shows (two figures for one fall read as a fault)
  assert.equal(t('en', 'pastBuy', 21, 62, 33), 'Earlier falls reached 21% to 62% below the highest price. Today gold is 33% below.');
  assert.equal(t('en', 'pastBuy', 21, 62, 0), 'Earlier falls reached 21% to 62% below the highest price.');
  assert.equal(t('en', 'pastBuy', 40, 40, 0), 'The earlier fall reached 40% below the highest price.');
  assert.equal(bare(t('ar', 'pastBuy', 21, 62, 33)), 'في الانخفاضات السابقة انخفض السعر بين 21% و62% عن أعلى سعر. الذهب اليوم أقل منه بـ 33%.');
  assert.equal(t('en', 'fellBy', 62), 'fell 62%');
  assert.equal(t('en', 'belowToday', 33), '33% today'); // under 'fell 39%' in a narrow column
  assert.equal(bare(t('ar', 'belowToday', 33)), '33% اليوم');
  assert.equal(t('en', 'soFar', '10 months'), '10 months so far');
  assert.equal(t('ar', 'soFar', '10 أشهر'), '10 أشهر حتى الآن');
  assert.equal(t('en', 'keptAfter', 1), 'After a year');
  assert.equal(t('en', 'keptAfter', 10), 'After 10 years');
  assert.equal(t('ar', 'keptAfter', 5), 'بعد 5 سنوات');
  assert.equal(t('en', 'tensOf', 6), '6 times in 10');
  assert.equal(t('en', 'worst10', 'July 1980', 44), 'gold bought in July 1980 was 44% lower 10 years later.');
  assert.equal(bare(t('ar', 'worst10', 'يوليو 1980', 44)), 'من اشترى الذهب في يوليو 1980 وجد السعر أقل بـ 44% بعد 10 سنوات.');
  assert.ok(t('en', 'pastMethod').includes('before inflation'));
});

test('the old Outlook questions and lines are gone', () => {
  for (const gone of ['q1', 'q2', 'noOneKnows', 'q2Sub', 'weekLabel', 'monthLabel', 'moveBy', 'fallsLine', 'banksShort', 'periodRow', 'higherCases', 'worstText', 'oddsSince', 'oLead', 'pastWeek', 'pastMonth', 'jbBar', 'jbPiece', 'jbTo']) {
    assert.equal(STRINGS.ar[gone], undefined, gone);
    assert.equal(STRINGS.en[gone], undefined, gone);
  }
});

// ---- the profit calculator (owner, 2026-12-04) ----
test('the calculator says its answer as an estimate, in rials that agree with their number', () => {
  // what a shop pays is the middle of a range, so the answer is "about" (review, 2026-12-04)
  assert.equal(t('en', 'plWin', 41), 'A profit of about 41 rials');
  assert.equal(t('en', 'plLoss', 221), 'A loss of about 221 rials');
  assert.equal(t('en', 'plWin', 19.4, 1), 'A profit of about 19.4 rials');
  assert.equal(t('ar', 'plWin', 41), 'ربح قدره نحو 41 ريالاً');
  assert.equal(t('ar', 'plLoss', 221), 'خسارة قدرها نحو 221 ريالاً');
  assert.equal(t('ar', 'plLoss', 5), 'خسارة قدرها نحو 5 ريالات');
  assert.equal(t('ar', 'plWin', 19.4, 1), 'ربح قدره نحو 19.4 ريال');
  assert.equal(t('en', 'plIf', '54.9', 3), 'If a gram is 54.9 rials in 3 years');
  assert.equal(t('en', 'plIf', '54.9', 1), 'If a gram is 54.9 rials in 1 year');
  assert.equal(t('ar', 'plIf', '54.9', 3), 'إذا صار سعر الجرام 54.9 ريال بعد 3 سنوات');
  assert.equal(t('ar', 'plIf', '54.9', 2), 'إذا صار سعر الجرام 54.9 ريال بعد سنتين');
  assert.equal(t('ar', 'plIf', '54.9', 1), 'إذا صار سعر الجرام 54.9 ريال بعد سنة');
  // a price that has not moved is "still" that price: "becomes" read as a forecast
  assert.equal(t('en', 'plIf', '41.2', 3, true), 'If a gram is still 41.2 rials in 3 years');
  assert.equal(t('ar', 'plIf', '41.2', 3, true), 'إذا بقي سعر الجرام 41.2 ريال بعد 3 سنوات');
  assert.equal(t('en', 'plHint', 950, 1076), 'A normal shop price today is 950 to 1,076 rials. Type the price the shop asks to use that instead.');
  assert.equal(bare(t('ar', 'plHint', 950, 1076)), 'السعر المعتاد في المحلات اليوم: 950 إلى 1,076 ريالاً. يمكن كتابة السعر الذي طلبه المحل.');
  assert.ok(t('ar', 'plHint', 950, 1076).includes(`1,076${NB}ريالاً`), 'the unit stays on the line of its figure');
  assert.equal(t('en', 'plPayRange', 1032, 1076), '1,032 to 1,076, by shop');
  assert.equal(t('ar', 'plPayRange', 1032, 1076), '1,032 إلى 1,076 حسب المحل');
  // the rate a year is of the money paid, not of gold
  assert.equal(t('en', 'plShareRate', '4.0', '1.3'), '4.0% of the price paid, or about 1.3% a year on that money');
  assert.equal(bare(t('ar', 'plShareRate', '4.0', '1.3')), '4.0% من السعر المدفوع، أي نحو 1.3% في السنة على هذا المبلغ');
  // a loss at a price that did not fall says why at once
  assert.equal(t('en', 'plLossWhy', false), "Gold has not risen enough to cover the making charge, the VAT and the shop's cut.");
  assert.equal(t('en', 'plLossWhy', true), "Gold has not risen enough to cover the bar's extra cost and the shop's cut.");
  assert.equal(t('ar', 'plLossWhy', false), 'لم يرتفع الذهب بما يكفي لتغطية أجرة المصنعية والضريبة وخصم المحل.');
  // a fall is called a fall, with the costs on top of it (final review, 2026-12-04)
  assert.equal(t('en', 'plLossWhy', false, 20), "Gold is 20% under today's price, on top of the making charge, the VAT and the shop's cut.");
  assert.equal(t('en', 'plLossWhy', true, 20), "Gold is 20% under today's price, on top of the bar's extra cost and the shop's cut.");
  assert.equal(bare(t('ar', 'plLossWhy', false, 20)), 'الذهب أقل من سعر اليوم بـ 20%، فوق أجرة المصنعية والضريبة وخصم المحل.');
  assert.equal(t('en', 'plPays'), 'A shop would pay'); // one line beside the price paid on a narrow phone
  // the two typed boxes have short names for their messages
  assert.equal(t('en', 'plErr', t('en', 'plRateName'), t('en', 'plBadRate')), 'A rise a year: please enter a percentage up to 100, for example 8.');
  assert.equal(t('ar', 'plErr', t('ar', 'plRateName'), t('ar', 'plBadRate')), 'الارتفاع في السنة: يُرجى كتابة نسبة حتى 100، مثل 8.');
  assert.equal(t('en', 'plOwnName'), 'The price of a gram');
  // the price in the card is named for what it is: typed, or a normal price standing in
  assert.equal(t('en', 'plPaidFig', true), 'Price paid');
  assert.equal(t('en', 'plPaidFig', false), 'A normal price');
  assert.equal(t('ar', 'plPaidFig', false), 'سعر معتاد');
});

test('the calculator names the pace, the years and the prices to try', () => {
  assert.equal(t('en', 'plPace', 10), ', with gold rising 10% a year');
  assert.equal(t('en', 'plPace', -5), ', with gold falling 5% a year');
  assert.equal(bare(t('ar', 'plPace', 10)), '، مع ارتفاع الذهب 10% في السنة');
  assert.equal(t('en', 'plAtPrice'), ', at the price chosen');
  assert.equal(t('en', 'plYear', 1), '1 year');
  assert.equal(t('en', 'plYear', 5), '5 years');
  assert.equal(t('ar', 'plYear', 1), 'سنة');
  assert.equal(t('ar', 'plYear', 2), 'سنتين');
  assert.equal(t('ar', 'plYear', 5), '5 سنوات');
  assert.equal(t('en', 'plTWin', 129), 'profit 129');
  assert.equal(t('ar', 'plTLoss', 221), 'خسارة 221');
  assert.equal(t('en', 'plBanksFor', '2027-12'), "The banks' forecasts are for the end of 2027 only.");
  assert.equal(t('ar', 'plBanksFor', '2027-12'), 'توقعات البنوك تخص نهاية 2027 فقط.');
  assert.equal(t('en', 'plRangeAria', '54.9', 33, 'A profit of about 26 rials'), '54.9 rials a gram, 33% above today. A profit of about 26 rials');
  assert.equal(t('en', 'plRangeAria', '41.2', 0, 'A loss of about 236 rials'), "41.2 rials a gram, today's price. A loss of about 236 rials");
  assert.equal(t('en', 'plRangeAria', '33.0', -20, 'x'), '33.0 rials a gram, 20% below today. x');
  // an error names its field, so two messages under two boxes are told apart
  assert.equal(t('en', 'plErr', 'Weight in grams', 'Please enter a weight.'), 'Weight in grams: please enter a weight.');
  assert.equal(t('ar', 'plErr', 'الوزن بالجرام', 'يُرجى كتابة وزن.'), 'الوزن بالجرام: يُرجى كتابة وزن.');
  assert.ok(!t('en', 'plBadPaid').includes('950.500') && !t('ar', 'plBadPaid').includes('950.500'), 'an example that cannot be read as 950,500');
  // which price a gram's price is: the gold's own, not the higher rate a shop posts
  assert.ok(t('en', 'plGramNote').includes("gold's own price"));
});

test('the calculator says how far gold must rise, how often it did, and the same money in a bar', () => {
  assert.equal(t('en', 'plBeSay', 28), 'Gold must rise 28% before this sells for what it cost.');
  assert.equal(bare(t('ar', 'plBeSay', 28)), 'حتى يُباع بما دُفع فيه، يلزم أن يرتفع الذهب 28%.');
  assert.ok(t('en', 'plBeWhy', '52.8').startsWith('That is 52.8 rials a gram.'));
  assert.ok(t('en', 'plBeWhyBar', '48.0').includes("bar's extra cost"));
  assert.equal(t('en', 'plBePast'), 'The price paid is under what a shop pays today, so selling now would lose nothing.');
  assert.equal(t('en', 'plTagOdds', 'rise'), 'How often gold rose that far since 1971');
  assert.equal(t('en', 'plTagOdds', 'fall'), 'How often gold fell that far since 1971');
  assert.equal(t('en', 'plTagOdds', 'hold'), 'How often gold held its price since 1971');
  // counted at the end of the period, so "after", never "within" (review, 2026-12-04)
  assert.equal(t('en', 'plOddsRise', 33, 3), 'A rise of 33% or more after 3 years');
  assert.equal(t('en', 'plOddsFall', 20, 1), 'A fall of 20% or more after 1 year');
  assert.equal(t('en', 'plOddsSame', 3), 'The same price or higher after 3 years');
  assert.equal(t('en', 'plOddsBe', 28, 3), 'A 28% rise, enough to cover the price paid, after 3 years');
  assert.equal(bare(t('ar', 'plOddsRise', 33, 3)), 'ارتفاع بـ 33% أو أكثر بعد 3 سنوات');
  assert.equal(bare(t('ar', 'plOddsFall', 20, 2)), 'انخفاض بـ 20% أو أكثر بعد سنتين');
  assert.equal(bare(t('ar', 'plOddsBe', 30, 3)), 'ارتفاع بـ 30% يكفي لاسترداد المبلغ المدفوع بعد 3 سنوات');
  for (const lang of ['en', 'ar']) for (const key of ['plOddsRise', 'plOddsFall', 'plOddsBe']) assert.ok(!/within|خلال/.test(t(lang, key, 20, 3)), `${lang}.${key}`);
  assert.ok(t('en', 'plOddsNote').endsWith('What happened before is not a promise.'));
  // the bar is a comparison on the same day, with its unit, never a nudge
  assert.equal(t('en', 'plTagBar'), 'Compared with a 24 karat bar'); // short enough for one line in its tag
  assert.ok(t('ar', 'plTagBar').startsWith('للمقارنة'));
  assert.equal(t('en', 'plBarSay', 1013, '21.5', 1264, 251), '1,013 rials buy a bar of about 21.5 grams. Sold on the same day, a shop would pay about 1,264 rials: a profit of 251 rials.');
  assert.equal(t('en', 'plBarSay', 1013, '21.5', 950, -63), '1,013 rials buy a bar of about 21.5 grams. Sold on the same day, a shop would pay about 950 rials: a loss of 63 rials.');
  assert.equal(bare(t('ar', 'plBarSay', 1013, '21.5', 1264, 251)), '1,013 ريالاً تشتري سبيكة وزنها نحو 21.5 جرام. لو بيعت في اليوم نفسه، يدفع المحل نحو 1,264 ريالاً، أي ربح قدره 251 ريالاً.');
  assert.ok(t('en', 'plBarWhy').includes('a shop takes a smaller cut than on jewellery'));
  assert.ok(t('en', 'plBarWhy').endsWith('It is gold to keep, not to wear.'));
  // the screen says at its top that it is a sum and not a forecast
  assert.ok(t('en', 'plLead').endsWith('Not a forecast.'));
  assert.ok(t('ar', 'plLead').endsWith('وليس توقعاً.'));
  assert.equal(STRINGS.en.plNote, undefined);
});
