// Write docs/arabic-review.md from what actually ships: every text in app/js/i18n.js, with its templates filled with
// sample numbers, and the text in app/data. Run it after changing any wording (QA33): a test fails when the sheet no
// longer holds the app's texts, or when a new template has no sample here.
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { STRINGS } from '../app/js/i18n.js';

// The arguments of each template: [Arabic, English], or one list for both. A list of lists shows several forms.
const both = (ar, en) => ({ ar, en });
const DAY = both(['الجمعة'], ['Friday']), YESTERDAY = both('أمس', 'yesterday'), DATE = both(['24 ديسمبر 2026'], ['24 December 2026']);
const forms = (...lists) => lists; // several calls of one template
const SAMPLES = {
  karatN: [22], editNamed: both(['أساور'], ['Bangles']), onDay: DAY, closed: both(['الاثنين'], ['Monday']),
  less: both(['0.903', YESTERDAY.ar], ['0.903', YESTERDAY.en]), more: both(['0.903', YESTERDAY.ar], ['0.903', YESTERDAY.en]), same: both([YESTERDAY.ar], [YESTERDAY.en]),
  priceAria: ['39.144', 22], storyHead: forms(['drop'], ['fall'], ['flat'], ['rise'], ['jump']),
  shopLine: both(forms(['morning'], ['afternoon'], ['evening'], ['today'], [null, 'الأربعاء']), forms(['morning'], ['afternoon'], ['evening'], ['today'], [null, 'Wednesday'])),
  shopSource: both(['Gulf News', '24 ديسمبر'], ['Gulf News', '24 December']),
  compareWith: both(forms(['اليوم'], ['الجمعة']), forms(['Today'], ['Friday'])), sessionQuote: both(['الجمعة', 'الجمعة 11:59 م'], ['Friday', 'Fri 11:59 pm']), referenceDay: DAY,
  stLevel: both(forms([true, '9 نوفمبر'], [false, null]), forms([true, '9 November'], [false, null])), stRun: forms([false, 3], [true, 12]), stBig: both([false, '19 نوفمبر'], [false, '19 November']),
  dayAria: both(forms(['الخميس', '0.919', 1], ['الخميس', '0', 0]), forms(['Thursday', '0.919', 1], ['Thursday', '0', 0])), dayNow: ['41.303'], snapshotPrice: ['42.415', 'OMR'],
  dayYesterday: both(['الخميس 3 ديسمبر'], ['Thursday 3 December']), cmpAgo: forms(['week'], ['month'], ['year']), cmpWord: forms(['week', 1], ['month', -1], ['year', 0]), chartAria: ['month'],
  visitLabel: both(['الثلاثاء'], ['Tuesday']), visitMove: ['0.397', 1], goldAbout: [1961], goldMove: both([53, -1, YESTERDAY.ar], [53, -1, YESTERDAY.en]),
  world: [3454], range: [2183, 2276], worthToday: [449], gainUp: both([300, 'مارس 2019', 41, '14'], [300, 'March 2019', 41, '14']), gainDown: both([300, 'مارس 2019', 41, '14'], [300, 'March 2019', 41, '14']),
  gainSame: both([300, 'مارس 2019'], [300, 'March 2019']), totalUp: [41, '14'], totalDown: [41, '14'], covers: [1, 2], listPaid: both([300, 'مارس 2019'], [300, 'March 2019']), gramsOf: forms(['50', 50], ['5', 5]),
  backupHead: DATE, restoreFound: forms([1], [2], [3]), restoreSame: forms([1], [2], [3]), restoreLeft: forms([1], [2], [3]), restoreAdd: forms([1], [2], [3], [11]), restored: forms([1], [2], [3], [11]),
  updatedOn: DATE, belowRecord: [34], overLow: ['2.389'], lowOn: both(['43.739', '20 نوفمبر 2026'], ['43.739', '20 November 2026']), cheaperDays: ['46.128'], ofDays: [12, 257], tenGap: [209],
  sellGap: both(['20.2', '28 يناير 2026', true], ['20.2', '28 January 2026', true]), on10: [115, 183], agoYears: [5], thenNow: ['6.5', -1], yearsAgo: [5],
  banksHead: [4, 'up', '2027-12'], fcLabel: [false], fcBuy: ['up', '11.5', '18.3', '2027-12', 4], fcSell: ['below', '1.9', '8.7', '61.4', 4], expiredForecasts: DATE, q4: [2027], lateYear: [2027],
  missBest: [15, true], missAvg: [7, true, true], missVerdict: ['both'], banksT: ['2027-12'], banksSub: both(['ريال للجرام'], ['rials per gram']), targetBy: ['2027-12'],
  pastHead: [5, true], fallFrom: [1980], fellBy: [62], belowToday: [33], soFar: both(['10 أشهر'], ['10 months']), pastBuy: [21, 62, 33], keptAfter: [5], tensOf: [6], worst10: both(['يوليو 1980', 44], ['July 1980', 44]),
  plAbout: [1028], plGram: ['41.248'], plMove: [46], plAmount: [1152], plPerGram: [53.6], plHowGold: ['20', '60'], plHowCut: [4], plHowNote: [false], rialWord: [810], curWord: [810, 'AED'],
  quoteTime: both(['24 ديسمبر 2026 في 12:09 م'], ['24 December 2026 at 12:09 pm']), pcPer100: [82], staleUse: both(['آخر سعر: الخميس 4:57 م'], ['Last price: Thursday 4:57 pm']), offerBasis: forms([2, 6, false], [1, 3, true]),
  baGuideGold: [810], baGuideFair: forms([955, 1081, false], [1768, 1819, true]), baTipAtcost: forms([95, false], [95, true]), baAtRate: [43.7], baMakingUsual: [2, 8], baWorldGold: [822], baPerGram: [6.3], baPct: [4.2],
  baTipBelow: [50], baTipWithin: forms([95, 0, false], [95, 0, true], [0]), baTipAbove: [59], baTipFar: forms([400, false], [400, true]), baWhy: [5.1, 4, 10], baWhyNone: [4, 10], baBarBasis: [3, 6],
  baShopRate: both([43.7, 22, '24 ديسمبر', 'Gulf News'], [43.7, 22, '24 December', 'Gulf News']),
  saGuideValue: [822], saGuideFair: [773, 806], saPct: [4.1], saTipGood: forms([12], [0]), saTipUsual: forms([12], [0]), saTipLow: [29],
  srcGram: [22], srcOz: [4650], publishedVia: both(['14 نوفمبر 2026'], ['14 November 2026']), mapOf: both(['ملابار للذهب والألماس', 'روي'], ['Malabar Gold & Diamonds', 'Ruwi']), callBranch: both(['روي 2'], ['Ruwi II']), checkedOn: both(['12 ديسمبر 2026'], ['12 December 2026']),
  curName: ['AED'], curShort: ['AED'], curUnit: ['AED'], curPerGram: ['LBP'], curPerGramFull: ['LBP'], boardIn: ['LBP'], curAria: both(['درهم إماراتي', 'درهم'], ['UAE dirham', 'AED']), curCap: [22],
  curRatesA: both(['26 نوفمبر 2026'], ['26 November 2026']), curLbpNote: ['9.427', '9,427,000'], pricesIn: ['AED'], pcConverted: both(['9,074 درهماً'], ['9,074 dirhams']),
};

function cell(lang, key) {
  const text = STRINGS[lang][key];
  if (typeof text !== 'function') return [text].flat().join(lang === 'ar' ? '، ' : ', ');
  const sample = SAMPLES[key];
  if (!sample) throw new Error(`scripts/review-strings.mjs has no sample for "${key}"`);
  const args = Array.isArray(sample) ? sample : sample[lang];
  return (Array.isArray(args[0]) ? args : [args]).map((list) => text(...list)).join(' · ');
}
const inTable = (s) => s.replace(/\n/g, ' / ').replace(/\|/g, '\\|');

/** The table of every text, one row each: its key, the Arabic and the English. */
export const textTable = () => ['| Key | العربية | English |', '|---|---|---|',
  ...Object.keys(STRINGS.ar).map((key) => `| ${key} | ${inTable(cell('ar', key))} | ${inTable(cell('en', key))} |`), ''].join('\n');
/** Samples whose template is gone. */
export const spareSamples = () => Object.keys(SAMPLES).filter((key) => typeof STRINGS.ar[key] !== 'function');

function write() {
  const data = (f) => JSON.parse(readFileSync(new URL(`../app/data/${f}`, import.meta.url), 'utf8'));
  let md = '# Arabic wording for review\n\nEvery text the app shows, generated from the code by `node scripts/review-strings.mjs`. Templates are filled with sample numbers, and a dot separates their forms. Mark anything that reads oddly.\n\n';
  md += textTable();
  md += '\n## Places (app/data/places.json)\n\n| Place | العربية | English |\n|---|---|---|\n';
  for (const p of data('places.json')) {
    md += `| ${p.id} | ${p.ar}: ${p.lineAr} (${p.links.map((l) => l.ar).join('، ')}) | ${p.en}: ${p.lineEn} (${p.links.map((l) => l.en).join(', ')}) |\n`;
  }
  const why = data('why.json');
  md += `\n## Latest gold news (app/data/why.json, ${why.date})\n\n| | العربية | English |\n|---|---|---|\n| text | ${why.ar} | ${why.en} |\n`;
  md += '\n## Bank names (app/data/forecasts.json)\n\n| العربية | English |\n|---|---|\n';
  for (const x of data('forecasts.json').targets) md += `| ${x.institutionAr} | ${x.institution} |\n`;
  writeFileSync(new URL('../docs/arabic-review.md', import.meta.url), md);
  console.log(`docs/arabic-review.md: ${Object.keys(STRINGS.ar).length} texts`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) write();
