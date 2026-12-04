// Write docs/arabic-review.md from what actually ships: every string in app/js/i18n.js (templates filled
// with sample numbers) and the text in app/data. Run after changing any wording (QA33).
import { readFileSync, writeFileSync } from 'node:fs';
import { STRINGS } from '../app/js/i18n.js';

const SAMPLES = {
  karatN: [22], editNamed: ['أساور'], onDay: ['الجمعة'],
  less: ['0.903', 'أمس'], more: ['0.903', 'أمس'], same: ['أمس'], priceAria: ['39.144', 22],
  storyHead: ['drop'], stLevel: [true, '9 نوفمبر'], stRun: [false, 3], stBig: [false, '19 نوفمبر'], dayAria: ['الخميس', '0.919', 1], dayPrice: ['42.415'],
  dayNow: ['41.303'], dayYesterday: ['الخميس 3 ديسمبر'], closeOfDay: ['الخميس'],
  cmpAgo: ['month'], cmpWord: ['month', -1], chartAria: ['month'], visitLabel: ['الثلاثاء'], visitMove: ['0.397', 1], goldAbout: [1961], goldMove: [53, -1, 'أمس'],
  world: [3454], range: [2183, 2276], worthToday: [449], gainUp: [300, 'مارس 2019', 41, '14'], gainDown: [300, 'مارس 2019', 41, '14'],
  totalUp: [41, '14'], totalDown: [41, '14'], covers: [1, 2], listPaid: [300, 'مارس 2019'], updatedOn: ['25 نوفمبر 2026'],
  belowRecord: [34], yrLow: ['40.1', '20 نوفمبر', '1.1'], sellGap: ['20.2', '28 يناير 2026', true], on10: [115, 183], agoYears: [5], thenNow: ['6.5', -1],
  banksHead: [4, 'up', '2027-12'], fcLabel: [false], fcBuy: ['up', '11.5', '18.3', '2027-12', 4], fcSell: ['below', '1.9', '8.7', '61.4', 4],
  missBest: [15, true], missAvg: [7, true, true], missVerdict: ['both'], banksT: ['2027-12'], banksSub: ['ريال للجرام'],
  pastHead: [5, true], fallFrom: [1980], fellBy: [62], belowToday: [33], soFar: ['10 أشهر'], pastBuy: [21, 62, 33],
  keptAfter: [5], tensOf: [6], worst10: ['يوليو 1980', 44], yearsAgo: [5],
  plStep: [2], plAbout: [1028], plQ2: [22], plGram: ['41.248'], plUnit: [46], plQ3: [60], plWin: [124], plLoss: [236], plRowPay: [true], plPaySub: [false], plBackSub: [1200, 4], plWhy: [false], plAmount: [1152], plFact: [22, 53.6, '41.248'], plFrom: [22, 53.6, '41.248'],
  rialWord: [810], pcWhy: [17], pcWhyBar: [6],
  pcMoney: [810, 140], pcNote: [false, 'within', 104, 167], pcPer100: [82], offerNoteClose: [34, 101], offerNoteUsual: [34, 101], offerNoteLow: [34, 101], offerMoney: [809.136, 29.3, 'below'],
  targetBy: ['2027-12'], srcGram: [22], srcOz: [4650], publishedVia: ['14 نوفمبر 2026'], staleUse: ['آخر سعر: الخميس 4:57 م'],
  mapOf: ['ملابار للذهب والألماس', 'روي'],
  curName: ['AED'], curShort: ['AED'], curUnit: ['AED'], curPerGram: ['LBP'], curPerGramFull: ['LBP'], boardIn: ['LBP'], curAria: ['درهم إماراتي'],
  curCap: [22], curRatesA: ['26 نوفمبر 2026'], curLbpNote: ['9.427', '9,427,000'], pricesIn: ['AED'], pcConverted: ['9,074 درهماً'],
  curWord: [810, 'AED'], gramsOf: ['50', 50], gainSame: [300, 'مارس 2019'],
};
const EN_SAMPLES = { ...SAMPLES, editNamed: ['Bangles'], onDay: ['Friday'], less: ['0.903', 'yesterday'], more: ['0.903', 'yesterday'], same: ['yesterday'], stLevel: [true, '9 November'], stBig: [false, '19 November'], dayAria: ['Thursday', '0.919', 1], visitLabel: ['Tuesday'], goldMove: [53, -1, 'yesterday'], dayYesterday: ['Thursday 3 December'], closeOfDay: ['Thursday'], gainUp: [300, 'March 2019', 41, '14'], gainDown: [300, 'March 2019', 41, '14'], listPaid: [300, 'March 2019'], updatedOn: ['25 November 2026'], publishedVia: ['14 November 2026'], mapOf: ['Malabar Gold & Diamonds', 'Ruwi'], worst10: ['July 1980', 44], yrLow: ['40.1', '20 November', '1.1'], sellGap: ['20.2', '28 January 2026', true], banksSub: ['rials per gram'], soFar: ['10 months'] };

const cell = (v, args, comma) => {
  const s = typeof v === 'function' ? v(...(args || [])) : Array.isArray(v) ? v.join(comma) : String(v);
  return s.replace(/\n/g, ' / ').replace(/\|/g, '\\|');
};

let md = '# Arabic wording for review\n\nEvery text the app shows, generated from the code by `node scripts/review-strings.mjs`. Templates are filled with sample numbers. Mark anything that reads oddly.\n\n';
md += '| Key | العربية | English |\n|---|---|---|\n';
for (const key of Object.keys(STRINGS.ar)) md += `| ${key} | ${cell(STRINGS.ar[key], SAMPLES[key], '، ')} | ${cell(STRINGS.en[key], EN_SAMPLES[key], ', ')} |\n`;

const data = (f) => JSON.parse(readFileSync(new URL(`../app/data/${f}`, import.meta.url), 'utf8'));
md += '\n## Places (app/data/places.json)\n\n| Place | العربية | English |\n|---|---|---|\n';
for (const p of data('places.json')) {
  md += `| ${p.id} | ${p.ar}: ${p.lineAr} (${p.links.map((l) => l.ar).join('، ')}) | ${p.en}: ${p.lineEn} (${p.links.map((l) => l.en).join(', ')}) |\n`;
}
const why = data('why.json');
md += `\n## Latest gold news (app/data/why.json, ${why.date})\n\n| | العربية | English |\n|---|---|---|\n| text | ${why.ar} | ${why.en} |\n`;
const fc = data('forecasts.json');
md += '\n## Bank names (app/data/forecasts.json)\n\n| العربية | English |\n|---|---|\n';
for (const x of fc.targets) md += `| ${x.institutionAr} | ${x.institution} |\n`;

writeFileSync(new URL('../docs/arabic-review.md', import.meta.url), md);
console.log(`docs/arabic-review.md: ${Object.keys(STRINGS.ar).length} strings`);
