// All interface text. Arabic uses neutral forms (no gendered "you" verbs), design D9.
// Money arguments are numbers; the strings format them so Arabic nouns can agree with them (QA36).
import { formatNum } from './price.js';
import { fmt } from './money.js';

// Arabic counted nouns: 1 and 2 have their own words, 3-10 take the plural, 11-99 the singular
// accusative, and round hundreds the plain singular. The dual has a nominative and a genitive form.
function countAr(n, [one, twoNom, twoGen, few, many, plain], nominative = false) {
  if (n === 1) return one;
  if (n === 2) return nominative ? twoNom : twoGen;
  const r = n % 100;
  return `${formatNum(n, 0)} ${r >= 3 && r <= 10 ? few : r >= 11 ? many : plain}`;
}
const PIECE = ['قطعة واحدة', 'قطعتان', 'قطعتين', 'قطع', 'قطعة', 'قطعة'];
const BANK = ['بنك واحد', 'بنكان', 'بنكين', 'بنوك', 'بنكاً', 'بنك'];
const nounAr = (n, few, many, plain) => {
  const r = Math.round(Math.abs(n)) % 100;
  return r >= 3 && r <= 10 ? few : r >= 11 ? many : plain;
};
// dp: decimals shown; a small piece is said to a tenth of a rial, and after a decimal the Arabic noun is the plain one
const rialsAr = (n, dp = 0) => (dp ? `${formatNum(n, dp)} ريال` : `${formatNum(n, 0)} ${nounAr(n, 'ريالات', 'ريالاً', 'ريال')}`);
const dollarsAr = (n) => `${formatNum(n, 0)} ${nounAr(n, 'دولارات', 'دولاراً', 'دولار')}`;
const rialsEn = (n, dp = 0) => `${formatNum(n, dp)} ${!dp && Math.round(n) === 1 ? 'rial' : 'rials'}`;
// a range of rials whose unit agrees with the last number: "34 إلى 101 ريال", or one amount when both are equal
const rangeAr = (lo, hi, dp = 0) => (lo === hi ? rialsAr(hi, dp) : `${formatNum(lo, dp)} إلى ${rialsAr(hi, dp)}`);
const rangeEn = (lo, hi, dp = 0) => (lo === hi ? rialsEn(hi, dp) : `${formatNum(lo, dp)} to ${rialsEn(hi, dp)}`);
// display currencies (design 9): [few, many, plain] Arabic forms for whole amounts, a plain word after decimals
const CUR_AR = { OMR: ['ريالات', 'ريالاً', 'ريال'], AED: ['دراهم', 'درهماً', 'درهم'], USD: ['دولارات', 'دولاراً', 'دولار'], EUR: ['يورو', 'يورو', 'يورو'], LBP: ['ملايين ليرة', 'مليون ليرة', 'مليون ليرة'] };
const CUR_EN = { OMR: 'rials', AED: 'dirhams', USD: 'dollars', EUR: 'euros', LBP: 'million pounds' };
const toNum = (text) => Number(String(text).replace(/,/g, ''));
const curWordAr = (code, n, text) => {
  const f = CUR_AR[code] || CUR_AR.OMR;
  return text.includes('.') ? f[2] : nounAr(n, ...f);
};
/** A total in a display currency with its unit: "2,276 درهماً", "1,130.3 مليون ليرة" (rials unchanged). */
const moneyAr = (n, code = 'OMR') => {
  const text = fmt(n, code, 'total');
  return `${text} ${curWordAr(code, n, text)}`;
};
const moneyEn = (n, code = 'OMR') => {
  const text = fmt(n, code, 'total');
  return `${text} ${code === 'OMR' && Math.round(n) === 1 ? 'rial' : CUR_EN[code] || CUR_EN.OMR}`;
};
const up = (p) => Math.round(Math.abs(p));

/** "6 أشهر" / "4 years": months under two years, whole years from there (design 7.3). */
export function durationText(lang, months) {
  if (months < 24) {
    if (lang !== 'ar') return `${months} ${months === 1 ? 'month' : 'months'}`;
    return months === 1 ? 'شهر' : months === 2 ? 'شهرين' : `${months} ${nounAr(months, 'أشهر', 'شهراً', 'شهر')}`;
  }
  const y = Math.round(months / 12);
  if (lang !== 'ar') return `${y} ${y === 1 ? 'year' : 'years'}`;
  return y === 2 ? 'سنتين' : `${y} ${nounAr(y, 'سنوات', 'سنة', 'سنة')}`;
}
// the horizon of bank targets: "بنهاية 2027" / "by the end of 2027"
const byAr = (ym) => (ym.endsWith('-12') ? `بنهاية ${ym.slice(0, 4)}` : `بحلول ${monthYear('ar', ym)}`);
const byEn = (ym) => (ym.endsWith('-12') ? `by the end of ${ym.slice(0, 4)}` : `by ${monthYear('en', ym)}`);
// a count of years in a sentence: 'سنة', 'سنتين', '3 سنوات' / '1 year', '3 years'
const yearsAr = (y) => (y === 1 ? 'سنة' : y === 2 ? 'سنتين' : `${y} ${nounAr(y, 'سنوات', 'سنة', 'سنة')}`);
const yearsEn = (y) => (y === 1 ? '1 year' : `${y} years`);
// a range of two shown figures after "بـ" / in a sentence; when the lower one shows as zero it reads "up to" (review, 2026-12-04)
const isZero = (text) => Number(String(text).replace(/,/g, '')) === 0;
const spanAr = (a, b) => (a === b ? `بـ${NB}${a}` : isZero(a) ? `بما يصل إلى ${b}` : `بـ${NB}${a} إلى ${b}`);
const spanEn = (a, b) => (a === b ? a : isZero(a) ? `up to ${b}` : `${a} to ${b}`);

// the first page's story (owner, 2026-12-04)
const ORD_AR = ['', 'الأول', 'الثاني', 'الثالث', 'الرابع', 'الخامس', 'السادس', 'السابع', 'الثامن', 'التاسع', 'العاشر'];
const ORD_EN = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'];
const AGO_AR = { week: 'قبل أسبوع', month: 'قبل شهر', year: 'قبل سنة' };
// in a sentence: "أغلى من قبل أسبوع" can be read as "dearer than before" (review, 2026-12-04)
const LAST_AR = { week: 'الأسبوع الماضي', month: 'الشهر الماضي', year: 'العام الماضي' };
const NB = String.fromCharCode(0xa0); // a space that does not break, so "بـ" never ends a line without its number
const nb = (s) => s.split(' ').join(NB);
const AGO_EN = { week: 'a week ago', month: 'a month ago', year: 'a year ago' };

const ar = {
  appName: 'ذهب اليوم',
  otherLang: 'English',
  share: 'مشاركة',
  tabsLabel: 'الأقسام',
  tabToday: 'اليوم',
  tabGold: 'ذهبي',
  tabFuture: 'التوقعات',
  tabBuySell: 'بيع وشراء',
  rial: 'ريال',
  rialPerGram: 'ريال للجرام',
  karat: 'العيار',
  karatN: (k) => `عيار ${k}`,
  note: 'دليل عام وليس نصيحة مالية',
  close: 'إغلاق',
  cancel: 'إلغاء',
  save: 'حفظ',
  remove: 'حذف',
  edit: 'تعديل',
  editNamed: (name) => `تعديل ${name}`,

  todayTitle: 'سعر الذهب اليوم في عُمان',
  loading: 'جارٍ جلب السعر',
  live: 'مباشر',
  delayed: 'الأسعار متأخرة',
  closed: 'تداول الذهب العالمي متوقف حتى فجر الاثنين.\nهذا سعر إغلاق يوم الجمعة.',
  none: 'السعر غير متاح الآن، نحاول مرة أخرى',
  yesterday: 'أمس',
  onDay: (day) => `يوم ${day}`,
  less: (v, day, code = 'OMR') => `أرخص من ${day} بـ${NB}${v}${NB}${CUR_AR[code][2]}`,
  more: (v, day, code = 'OMR') => `أغلى من ${day} بـ${NB}${v}${NB}${CUR_AR[code][2]}`,
  storyPlain: 'سعر الذهب اليوم',
  same: (day) => `نفس سعر ${day}`,
  priceAria: (v, k, code = 'OMR') => `${v} ${CUR_AR[code][2]} للجرام، عيار ${k}`,
  // the headline: what gold did on the day of the price ("اليوم", or that day when it is not today)
  storyHead: (verdict, day) => (day
    ? { drop: `هبط الذهب ${day}`, fall: `انخفض الذهب ${day}`, flat: `استقر الذهب ${day}`, rise: `ارتفع الذهب ${day}`, jump: `قفز الذهب ${day}` }
    : { drop: 'هبط الذهب اليوم', fall: 'انخفض الذهب اليوم', flat: 'الذهب مستقر اليوم', rise: 'ارتفع الذهب اليوم', jump: 'قفز الذهب اليوم' })[verdict],
  stLevel: (hi, since) => `${hi ? 'أعلى' : 'أدنى'} سعر ${since ? `منذ ${since}` : 'في 12 شهراً'}`,
  stRun: (up, n) => `${up ? 'ارتفاع' : 'انخفاض'} ${n <= 10 ? `لليوم ${ORD_AR[n]} على التوالي` : `${n} يوماً على التوالي`}`,
  stBig: (up, since) => `أكبر ${up ? 'ارتفاع' : 'انخفاض'} في يوم واحد ${since ? `منذ ${since}` : 'في 12 شهراً'}`,
  daysTitle: 'يوماً بيوم',
  daysCap: 'الفرق في سعر الجرام عن اليوم السابق',
  dayToday: 'اليوم',
  dayAria: (name, v, dir, code = 'OMR') => (dir === 0 ? `${name}: دون تغيير` : `${name}: ${dir > 0 ? 'ارتفاع' : 'انخفاض'} ${v} ${CUR_AR[code][2]}`),
  dayPrice: (v, code = 'OMR') => `سعر الإغلاق ${v} ${CUR_AR[code][2]} للجرام`,
  dayNow: (v, code = 'OMR') => `${v} ${CUR_AR[code][2]} للجرام حتى الآن`,
  dayYesterday: (d) => `أمس، ${d}`,
  closeOfDay: (day) => `سعر إغلاق يوم ${day}`,
  cmpTitle: 'مقارنة السعر',
  cmpCap: 'الفرق في سعر الجرام',
  cmpAgo: (p) => AGO_AR[p],
  cmpWord: (p, dir) => (dir === 0 ? `نفس سعر ${LAST_AR[p]}` : `${dir > 0 ? 'أغلى' : 'أرخص'} من ${LAST_AR[p]}`),
  chartHi: 'الأعلى',
  chartLo: 'الأدنى',
  chartAria: (p) => `رسم السعر ${({ week: 'خلال آخر أسبوع', month: 'خلال آخر شهر', year: 'خلال آخر 12 شهراً' })[p]}`,
  pastRate: 'الأسعار السابقة محسوبة بسعر صرف اليوم.',
  visitLabel: (day) => `آخر زيارة: ${day}`,
  visitMove: (v, dir, code = 'OMR') => (dir === 0 ? 'السعر نفسه منذ ذلك الحين' : `${dir > 0 ? 'أغلى' : 'أرخص'} بـ${NB}${v}${NB}${CUR_AR[code][2]} للجرام منذ ذلك الحين`),
  goldAbout: (v, code = 'OMR') => `نحو ${moneyAr(v, code)} لو بيع اليوم`,
  goldMove: (v, dir, day, code = 'OMR') => `${dir > 0 ? 'أكثر' : 'أقل'} من ${day} بـ${NB}${nb(moneyAr(v, code))}`,
  whySource: 'المصدر',
  mood0: 'الذهب اليوم أرخص من كل أيام آخر 12 شهراً تقريباً.',
  mood1: 'الذهب اليوم أرخص من معظم أيام آخر 12 شهراً.',
  mood2: 'سعر الذهب اليوم قريب من متوسط آخر 12 شهراً.',
  mood3: 'الذهب اليوم أغلى من معظم أيام آخر 12 شهراً.',
  mood4: 'الذهب اليوم أغلى من كل أيام آخر 12 شهراً تقريباً.',
  boardTitle: 'لوحة الأسعار',
  boardUnit: 'بالريال العماني',
  col1g: '1 جرام',
  col10g: '10 جرامات',
  listSep: '، ',
  gramsOf: (shown, n) => `${shown} ${Number.isInteger(n) ? nounAr(n, 'جرامات', 'جراماً', 'جرام') : 'جرام'}`,
  gainSame: (bp, when, code) => `سعر الشراء ${moneyAr(bp, code)}${when ? ` (${when})` : ''}، دون تغيير حتى الآن`,
  totalSame: 'دون تغيير منذ الشراء',
  pastAtToday: 'المبالغ السابقة، مثل سعر الشراء، محسوبة بسعر صرف اليوم.',
  badWhen: 'يُرجى اختيار السنة مع الشهر، على ألا يكون بعد الشهر الحالي.',
  colTola: '1 تولة',
  boardNote: 'هذا هو السعر العالمي. المحلات تعلن سعر جرام خاصاً بها أعلى منه قليلاً (بنحو 1.5% إلى 6%)، وتضيف إلى المشغولات أجرة المصنعية وضريبة القيمة المضافة 5%.',
  shareToday: 'مشاركة أسعار اليوم',
  world: (v) => `السعر العالمي ${dollarsAr(v)} للأونصة`,

  myGold: 'ذهبي',
  ifSold: 'قيمة ذهبي لو بيع اليوم: نحو',
  range: (a, b, code = 'OMR') => (fmt(a, code, 'total') === fmt(b, code, 'total') ? `نحو ${moneyAr(b, code)} حسب المحل` : `بين ${fmt(a, code, 'total')} و${moneyAr(b, code)} حسب المحل`),
  noPrice: 'السعر غير متاح الآن، تظهر القيمة عند عودة الاتصال.',
  addPiece: 'إضافة قطعة',
  editPiece: 'تعديل القطعة',
  maxPieces: 'الحد الأقصى 20 قطعة',
  emptyTitle: 'لا توجد قطع بعد',
  emptyBody: 'بعد إضافة أول قطعة تظهر قيمتها هنا كل يوم. مثال: أساور 50 جرام عيار 21.',
  moreDetails: 'تفاصيل إضافية (اختياري)',
  pieceName: 'الاسم',
  namePlaceholder: 'مثال: أساور العرس',
  nameChips: ['أساور', 'عقد', 'خاتم', 'طقم'],
  unnamed: 'قطعة ذهب',
  weightG: 'الوزن بالجرام',
  grams: 'جرام',
  boughtPrice: 'سعر الشراء بالريال',
  boughtWhen: 'شهر وسنة الشراء',
  monthPick: 'الشهر',
  yearLabel: 'السنة',
  worthToday: (v, code) => `تُباع اليوم بنحو ${moneyAr(v, code)}`,
  gainUp: (bp, when, amt, pct, code) => `سعر الشراء ${moneyAr(bp, code)}${when ? ` (${when})` : ''}، الربح حتى الآن نحو ${moneyAr(amt, code)} (${pct}%)`,
  gainDown: (bp, when, amt, pct, code) => `سعر الشراء ${moneyAr(bp, code)}${when ? ` (${when})` : ''}، الخسارة حتى الآن نحو ${moneyAr(amt, code)} (${pct}%)`,
  totalUp: (amt, pct, code) => `الربح منذ الشراء نحو ${moneyAr(amt, code)} (${pct}%)`,
  totalDown: (amt, pct, code) => `الخسارة منذ الشراء نحو ${moneyAr(amt, code)} (${pct}%)`,
  covers: (n, of) => `(محسوبة للقطع التي لها سعر شراء فقط: ${countAr(n, PIECE, true)} من ${countAr(of, PIECE)})`,
  payLessNote: 'المحلات تدفع عادة أقل قليلاً من قيمة الذهب، والسعر النهائي يحدده المحل. أجرة المصنعية والضريبة لا تُستردّان عادة عند البيع.',
  estimateTag: 'تقدير',
  badWeight: 'يُرجى كتابة وزن بين 0.1 و5,000 جرام.',
  badComma: 'الفاصلة قبل ثلاثة أرقام قد تعني الآلاف أو الكسور. يُرجى كتابة الرقم بدون فاصلة، مثل 1200 أو 1.2.',
  badPrice: 'تعذّرت قراءة السعر. يُكتب بالأرقام من 1 إلى 1,000,000 ريال، مثل 350.500.',
  removeAsk: 'حذف هذه القطعة؟ لا يمكن التراجع.',
  removeYes: 'نعم، احذف',
  removeNo: 'لا',
  storageNote: 'القطع محفوظة على هذا الهاتف فقط. إضافة التطبيق إلى الشاشة الرئيسية تقلّل احتمال أن يمسحها الهاتف، وحذف التطبيق يحذفها.',
  saveFailed: 'تعذّر حفظ القطع على هذا الهاتف، فقد تختفي عند إغلاق التطبيق. قد تكون مساحة التخزين ممتلئة أو التصفح في الوضع الخاص.',
  storageHow: 'كيف؟',
  shareList: 'مشاركة قائمتي',
  listTitle: 'قائمة ذهبي',
  listPaid: (v, when) => `سعر الشراء ${Number.isInteger(v) ? rialsAr(v) : `${formatNum(v, 3)} ريال`}${when ? ` (${when})` : ''}`,

  outlook: 'توقعات سعر الذهب',
  // the Outlook's three screens, and what each says to a buyer, a seller and a keeper (owner, 2026-12-04)
  segLabel: 'أقسام التوقعات',
  segNow: 'السعر الآن',
  segBanks: 'التوقعات',
  segPast: 'ما حدث سابقاً',
  whenBuying: 'عند الشراء',
  whenSelling: 'عند البيع',
  whenKeeping: 'عند البيع أو الاحتفاظ',
  oChartAria: 'رسم السعر خلال آخر 5 سنوات',
  yrLow: (v, date, d, code = 'OMR') => `أدنى سعر في آخر 12 شهراً: ${v} ${curWordAr(code, toNum(v), String(v))} للجرام في ${date}، أقل من سعر اليوم بـ${NB}${d}${NB}${curWordAr(code, toNum(d), String(d))}.`,
  yrLowToday: 'سعر اليوم عند أدنى سعر في آخر 12 شهراً.',
  sellGap: (d, date, day, code = 'OMR') => `سعر الجرام اليوم أقل بـ${NB}${d}${NB}${curWordAr(code, toNum(d), String(d))} من أعلى سعر له، في ${date}.`,
  sellTop: 'لم يكن الذهب أغلى من اليوم في أي وقت مضى.',
  // a per-gram difference on 10 grams, the size of a piece; a lowest figure of zero reads "up to"
  on10: (lo, hi, code = 'OMR') => `أي ${lo === hi ? moneyAr(hi, code) : lo === 0 ? `حتى ${moneyAr(hi, code)}` : `${fmt(lo, code, 'total')} إلى ${moneyAr(hi, code)}`} لكل 10 جرامات.`,
  boughtT: 'لمن اشترى الذهب من قبل',
  priceThen: 'السعر وقتها',
  agoYears: (n) => (n === 1 ? 'قبل سنة' : `قبل ${n} ${nounAr(n, 'سنوات', 'سنة', 'سنة')}`),
  thenNow: (d, dir, code = 'OMR') => (dir === 0 ? 'السعر نفسه اليوم' : `اليوم ${dir > 0 ? 'أعلى' : 'أقل'} بـ${NB}${d}${NB}${curWordAr(code, toNum(d), String(d))}`),
  banksHead: (n, side, ym) => `${n === 1 ? 'يتوقع بنك واحد' : n === 2 ? 'يتوقع بنكان' : `تتوقع ${countAr(n, BANK, true)}`} ${({ up: 'سعراً أعلى', down: 'سعراً أقل', same: 'سعراً قريباً من سعر اليوم', both: 'أسعاراً أعلى وأقل من سعر اليوم' })[side]} ${byAr(ym)}`,
  fcLabel: (single) => (single ? 'توقع البنك' : 'توقعات البنوك'),
  toWord: 'إلى',
  fcBuy: (side, a, b, ym, n, code = 'OMR') => {
    const cur = (v) => curWordAr(code, toNum(v), String(v));
    const lead = n === 1 ? 'إن صحّ التوقع' : 'إن صحّت التوقعات';
    if (side === 'same') return `${lead}، يبقى سعر الجرام قريباً من سعر اليوم ${byAr(ym)}.`;
    if (side === 'both') return `${lead}، يكون سعر الجرام ${byAr(ym)} بين ${a}${NB}${cur(a)} أقل من سعر اليوم و${b}${NB}${cur(b)} أعلى منه.`;
    return `${lead}، ${side === 'up' ? 'يزيد' : 'يقل'} سعر الجرام عن سعر اليوم ${spanAr(a, b)}${NB}${cur(b)} ${byAr(ym)}.`;
  },
  fcSell: (kind, a, b, rec, n, code = 'OMR') => {
    const cur = (v) => curWordAr(code, toNum(v), String(v));
    const right = n === 1 ? 'صحّ التوقع' : 'صحّت التوقعات';
    if (kind === 'at') return `إن ${right}، يعود سعر الجرام إلى أعلى سعر له، وهو ${rec}.`;
    if (kind === 'both') return `إن ${right}، يكون سعر الجرام بين ${a}${NB}${cur(a)} أقل من أعلى سعر له، وهو ${rec}، و${b}${NB}${cur(b)} أعلى منه.`;
    return kind === 'below' ? `حتى إن ${right}، يبقى سعر الجرام أقل من أعلى سعر له، وهو ${rec}، ${spanAr(a, b)}${NB}${cur(b)}.`
      : `إن ${right}، يتجاوز سعر الجرام أعلى سعر له، وهو ${rec}، ${spanAr(a, b)}${NB}${cur(b)}.`;
  },
  missT: 'توقعات سابقة وما حدث فعلاً',
  missBest: (p, low) => (p === 0 ? 'أقرب توقع طابق السعر الفعلي' : `أقرب توقع كان ${low ? 'أقل' : 'أعلى'} من السعر الفعلي بـ${NB}${p}%`),
  missAvg: (p, high, partial) => (p === 0 ? (partial ? 'متوسط التوقعات يطابق السعر الفعلي حتى الآن' : 'متوسط التوقعات طابق السعر الفعلي')
    : partial ? `متوسط التوقعات ${high ? 'أعلى' : 'أقل'} من السعر الفعلي حتى الآن بـ${NB}${p}%` : `متوسط التوقعات كان ${high ? 'أعلى' : 'أقل'} من السعر الفعلي بـ${NB}${p}%`),
  missVerdict: (v) => ({ both: 'أخطأت التوقعات بالزيادة وبالنقص.', low: 'جاءت التوقعات أقل من السعر الفعلي في كل مرة.', high: 'جاءت التوقعات أعلى من السعر الفعلي في كل مرة.' })[v],
  missSrc: 'المصدر: الاستطلاع السنوي لرابطة سوق لندن للسبائك عن متوسط سعر السنة.',
  notPromise: 'التوقعات ليست وعداً.',
  noForecasts: 'تعذّر تحميل توقعات البنوك الآن. تظهر هنا عند الاتصال بالإنترنت.',
  banksT: (ym) => `توقع كل بنك (${ym.endsWith('-12') ? `نهاية ${ym.slice(0, 4)}` : `بحلول ${monthYear('ar', ym)}`})`,
  banksSub: (unit) => `${unit}، كما نقلتها وسائل الإعلام`,
  pastHead: (n, under) => {
    const each = n === 1 ? '' : n === 2 ? ' في المرتين' : ' في كل مرة';
    const falls = (one, two, few, many) => (n === 1 ? one : n === 2 ? two : `${n} ${n <= 10 ? few : many}`);
    return under ? `بعد ${falls('الانخفاض السابق', 'انخفاضين سابقين', 'انخفاضات سابقة', 'انخفاضاً سابقاً')}، عاد الذهب إلى أعلى سعره${each}`
      : `بعد ${falls('انخفاضه الكبير الوحيد', 'انخفاضين كبيرين', 'انخفاضات كبيرة', 'انخفاضاً كبيراً')} منذ 1971، عاد الذهب إلى أعلى سعره${each}`;
  },
  pastNote: 'ما حدث سابقاً ليس وعداً.',
  waitShort: 'أسرع عودة',
  waitLong: 'أبطأ عودة',
  waitOne: 'مدة العودة',
  fallsT: 'الانخفاضات التي بلغت 20% أو أكثر منذ 1971',
  fallsS: 'المدة التي احتاجها الذهب ليعود إلى أعلى سعره',
  fallFrom: (year) => `من ${year}`,
  fellBy: (p) => `انخفض ${p}%`,
  thisFall: 'الانخفاض الحالي',
  belowToday: (p) => `${p}% اليوم`,
  soFar: (text) => `${text} حتى الآن`,
  pastBuy: (lo, hi, today) => `${lo === hi ? `في الانخفاض السابق انخفض السعر ${lo}%` : `في الانخفاضات السابقة انخفض السعر بين ${lo}% و${hi}%`} عن أعلى سعر.${today ? ` الذهب اليوم أقل منه بـ${NB}${today}%.` : ''}`,
  keptHead: 'كلما طالت مدة الاحتفاظ بالذهب، زاد عدد المرات التي ارتفع فيها سعره.',
  keptT: 'الاحتفاظ بالذهب لسنوات',
  keptCap: 'عدد المرات من كل 10 التي كان فيها السعر أعلى من سعر الشراء',
  keptAfter: (n) => (n === 1 ? 'بعد سنة' : `بعد ${n} ${nounAr(n, 'سنوات', 'سنة', 'سنة')}`),
  tensOf: (k) => `${k} من 10 مرات`,
  worstLead: 'أسوأ 10 سنوات:',
  worst10: (when, p) => `من اشترى الذهب في ${when} وجد السعر أقل بـ${NB}${p}% بعد 10 سنوات.`,
  pastMethod: 'بأسعار نهاية كل شهر بالدولار منذ 1971، قبل احتساب التضخم.',
  // the profit calculator (owner, 2026-12-04): gold bought today and sold later, always in rials
  plTitle: 'حاسبة الربح',
  plLead: 'حساب لذهب يُشترى اليوم ويُباع لاحقاً بسعر يُختار هنا، وليس توقعاً.',
  plOpenFrom: 'حاسبة الربح: عند البيع لاحقاً',
  plPaid: 'السعر المدفوع بالريال',
  plHint: (lo, hi, dp = 0) => `السعر المعتاد في المحلات اليوم: ${nb(rangeAr(lo, hi, dp))}. يمكن كتابة السعر الذي طلبه المحل.`,
  plErr: (label, message) => `${label}: ${message}`,
  plBadPaid: 'يُرجى كتابة السعر بالأرقام، من 1 إلى 1,000,000 ريال، مثل 950.',
  plIf: (v, y, same = false) => `إذا ${same ? 'بقي' : 'صار'} سعر الجرام ${v} ريال بعد ${yearsAr(y)}`,
  plWin: (n, dp = 0) => `ربح قدره نحو ${rialsAr(n, dp)}`,
  plLoss: (n, dp = 0) => `خسارة قدرها نحو ${rialsAr(n, dp)}`,
  plEven: 'لا ربح ولا خسارة',
  plShare: (p) => `${p}% من السعر المدفوع`,
  plShareRate: (p, r) => `${p}% من السعر المدفوع، أي نحو ${r}% في السنة على هذا المبلغ`,
  plLossWhy: (bar, fall = 0) => {
    const costs = bar ? 'الزيادة في سعر السبيكة وخصم المحل' : 'أجرة المصنعية والضريبة وخصم المحل';
    return fall ? `الذهب أقل من سعر اليوم بـ${NB}${fall}%، فوق ${costs}.` : `لم يرتفع الذهب بما يكفي لتغطية ${costs}.`;
  },
  plOwnName: 'سعر الجرام',
  plRateName: 'الارتفاع في السنة',
  plPaidFig: (typed) => (typed ? 'السعر المدفوع' : 'سعر معتاد'),
  plPays: 'ما يدفعه المحل وقتها',
  plPayRange: (lo, hi, dp = 0) => `${formatNum(lo, dp)} إلى ${formatNum(hi, dp)} حسب المحل`,
  plCap: 'سعر الجرام وقتها',
  plLossZ: 'خسارة',
  plWinZ: 'ربح',
  plBe: 'يُسترد المبلغ عند',
  plRangeAria: (v, p, outcome) => `${v} ريال للجرام، ${p === 0 ? 'سعر اليوم' : `${p > 0 ? 'أعلى من' : 'أقل من'} اليوم بـ${NB}${Math.abs(p)}%`}. ${outcome}`,
  plOwn: 'أو كتابة السعر',
  plOwnRate: 'أو الارتفاع في السنة (%)',
  plBadPrice: 'يُرجى كتابة سعر للجرام بين 1 و1,000 ريال، مثل 55.',
  plBadRate: 'يُرجى كتابة نسبة حتى 100، مثل 8.',
  plGramNote: 'سعر الجرام هنا هو سعر الذهب نفسه كما في صفحة اليوم. المحلات تعلن سعراً أعلى قليلاً.',
  plYearsT: 'البيع بعد',
  plPace: (r) => (r >= 0 ? `، مع ارتفاع الذهب ${r}% في السنة` : `، مع انخفاض الذهب ${Math.abs(r)}% في السنة`),
  plAtPrice: '، بالسعر المختار',
  plYear: (y) => yearsAr(y),
  plPricesT: 'أسعار للتجربة',
  plToday: 'سعر اليوم',
  plLo: 'أدنى توقع للبنوك',
  plHi: 'أعلى توقع للبنوك',
  plOnly: 'توقع البنك',
  plRec: 'أعلى سعر للذهب',
  plTWin: (n, dp = 0) => `ربح ${formatNum(n, dp)}`,
  plTLoss: (n, dp = 0) => `خسارة ${formatNum(n, dp)}`,
  plTEven: 'لا خسارة',
  plBanksFor: (ym) => `توقعات البنوك تخص ${ym.endsWith('-12') ? `نهاية ${ym.slice(0, 4)}` : monthYear('ar', ym)} فقط.`,
  plTagBack: 'متى يُسترد المبلغ المدفوع',
  plBeSay: (p) => `حتى يُباع بما دُفع فيه، يلزم أن يرتفع الذهب ${p}%.`,
  plBePast: 'السعر المدفوع أقل مما يدفعه المحل اليوم، فلا خسارة لو بيع الآن.',
  plBeWhy: (v) => `أي ${v} ريال للجرام. أجرة المصنعية والضريبة وخصم المحل عند البيع لا تُسترد.`,
  plBeWhyBar: (v) => `أي ${v} ريال للجرام. الزيادة في سعر السبيكة وخصم المحل عند البيع لا يُستردان.`,
  plTagOdds: (kind) => ({ rise: 'كم مرة ارتفع الذهب بهذا القدر منذ 1971', fall: 'كم مرة انخفض الذهب بهذا القدر منذ 1971', hold: 'كم مرة حافظ الذهب على سعره منذ 1971' })[kind],
  plInTen: 'من 10',
  plOddsRise: (p, y) => `ارتفاع بـ${NB}${p}% أو أكثر بعد ${yearsAr(y)}`,
  plOddsFall: (p, y) => `انخفاض بـ${NB}${p}% أو أكثر بعد ${yearsAr(y)}`,
  plOddsSame: (y) => `السعر نفسه أو أعلى بعد ${yearsAr(y)}`,
  plOddsBe: (p, y) => `ارتفاع بـ${NB}${p}% يكفي لاسترداد المبلغ المدفوع بعد ${yearsAr(y)}`,
  plOddsNote: 'الأرقام محسوبة من كل شهر، بالدولار قبل احتساب التضخم. ما حدث سابقاً ليس وعداً.',
  plTagBar: 'للمقارنة: المبلغ نفسه في سبيكة عيار 24',
  plBarSay: (money, grams, pay, profit, dp = 0) => `${nb(rialsAr(money, dp))} تشتري سبيكة وزنها نحو${NB}${grams} جرام. لو بيعت في اليوم نفسه، يدفع المحل نحو${NB}${nb(rialsAr(pay, dp))}، أي ${profit >= 0 ? 'ربح قدره' : 'خسارة قدرها'}${NB}${nb(rialsAr(Math.abs(profit), dp))}.`,
  plBarWhy: 'السبيكة بلا أجرة مصنعية وبلا ضريبة، وخصم المحل عند بيعها أقل منه في المشغولات. وهي ذهب للادخار لا للّبس.',
  ago5: 'قبل 5 سنوات',
  today: 'اليوم',
  sources: 'المصادر',
  updatedOn: (d) => `تم تحديث التوقعات في ${d}`,
  dataSources: 'مصادر البيانات',
  targetBy: (ym) => (ym.endsWith('-12') ? `نهاية ${ym.slice(0, 4)}` : `بحلول ${monthYear('ar', ym)}`),
  srcGram: (k, code = 'OMR', shown) => `${shown == null ? CUR_AR[code][2] : curWordAr(code, toNum(shown), String(shown))} لجرام عيار ${k}`,
  srcOz: (v) => `${dollarsAr(v)} للأونصة`,
  publishedVia: (d) => `نُشر في ${d} عبر`,
  // display currency (design 9)
  curName: (code) => ({ OMR: 'ريال عماني', AED: 'درهم إماراتي', USD: 'دولار أمريكي', EUR: 'يورو', LBP: 'ليرة لبنانية' })[code],
  curShort: (code) => ({ OMR: 'ريال', AED: 'درهم', USD: 'دولار', EUR: 'يورو', LBP: 'ليرة' })[code],
  curUnit: (code) => CUR_AR[code][2],
  curPerGram: (code, n) => `${n == null ? CUR_AR[code][2] : curWordAr(code, n, fmt(n, code, 'short'))} للجرام`,
  curPerGramFull: (code) => (code === 'LBP' ? 'مليون ليرة لبنانية للجرام' : `${CUR_AR[code][2]} للجرام`),
  boardIn: (code) => ({ OMR: 'بالريال العماني', AED: 'بالدرهم الإماراتي', USD: 'بالدولار الأمريكي', EUR: 'باليورو', LBP: 'بملايين الليرات اللبنانية' })[code],
  curAria: (name) => `عملة العرض: ${name}`,
  curTitle: 'العملة',
  curCap: (k) => `سعر جرام عيار ${k} اليوم بكل عملة`,
  curShopping: 'الشراء والبيع والحاسبات بالريال العماني دائماً.',
  curRatesA: (d) => `الريال والدرهم مربوطان بالدولار. سعر اليورو والليرة بتاريخ ${d} من`,
  curRatesB: '، والأرقام السابقة بسعر صرف اليوم.',
  curLbpNote: (m, full) => `الليرة تُعرض بالملايين: ${m} مليون تعني ${full} ليرة.`,
  curUnavailable: 'غير متاح الآن',
  pricesIn: (code) => `الأسعار ${({ AED: 'بالدرهم الإماراتي', USD: 'بالدولار الأمريكي', EUR: 'باليورو', LBP: 'بملايين الليرات اللبنانية' })[code] || ''}.`,
  backToRials: 'العودة إلى الريال',
  pcConverted: (text) => `السعر المطلوب بالعملة المختارة: نحو ${text}`,

  // Outlook (design 7)
  belowRecord: (p) => `أقل بـ ${up(p)}% من أعلى سعر وصل إليه`,
  atRecord: 'عند أعلى سعر وصل إليه',
  nearRecord: 'قريب جداً من أعلى سعر وصل إليه',
  noHistory: 'تعذّر تحميل أسعار السنوات الماضية الآن. تظهر هنا عند الاتصال بالإنترنت.',
  chartRecord: 'أعلى سعر',
  recordRow: 'أعلى سعر',
  showDetails: 'عرض التفاصيل',
  hideDetails: 'إخفاء التفاصيل',
  periodsCap: 'كل المدد منذ 1971:',

  // My gold before (design 8)
  beforeTitle: 'قيمة ذهبي من قبل',
  yearHigh: 'الأعلى في آخر 12 شهراً',
  yearLow: 'الأدنى في آخر 12 شهراً',
  yearsAgo: (n) => `قبل ${n} ${nounAr(n, 'سنوات', 'سنة', 'سنة')}`,
  beforeNote: 'القطع نفسها بأسعار تلك الأيام.',
  rialWord: (v) => nounAr(v, 'ريالات', 'ريالاً', 'ريال'),
  curWord: (v, code = 'OMR') => curWordAr(code, v, fmt(v, code, 'total')),

  // Buy & sell (design 6)
  pcTitle: 'قبل الشراء: هل السعر معتاد؟',
  pcIntro: 'يبيّن كم من السعر ثمن الذهب نفسه، وكم يدفع المحل لو بيعت القطعة اليوم.',
  showExample: 'عرض مثال',
  clearFields: 'مسح',
  pieceType: 'نوع القطعة',
  pieceOpt: 'مشغولات',
  barOpt: 'سبيكة أو عملة',
  pcPrice: 'السعر الكامل الذي يطلبه المحل، مع الضريبة، بالريال',
  pcFullHint: 'إذا ذكر المحل سعر الجرام والمصنعية فقط، يمكن طلب السعر الكامل مع الضريبة.',
  badShopPrice: 'يُرجى كتابة السعر بالأرقام، أكبر من صفر وحتى 1,000,000 ريال، مثل 950.500.',
  pcWhy: (p) => `أي ${up(p)}% فوق ثمن الذهب، مقابل المصنعية والضريبة وربح المحل.`,
  pcWhyBar: (p) => `أي ${up(p)}% فوق ثمن الذهب.`,
  pcBasis: 'تقدير من أجرة مصنعية 3 إلى 6 ريالات للجرام، وضريبة 5% على السعر كله كما ينص القانون. الأسعار تختلف من محل إلى آخر.',
  pcBarBasis: 'علاوة السبائك الصغيرة عادةً من 2% إلى 9%، وتضاف ضريبة 5% إن احتسبها المحل.',
  pcBack: 'لو بيعت اليوم، يدفع المحل نحو',
  pcHeadBelow: 'سعر جيد',
  pcHeadWithin: 'سعر عادي',
  pcHeadAbove: 'سعر مرتفع',
  pcHeadUnder: 'سعر غير معتاد',
  pcMoney: (gold, extra, dp = 0) => `ثمن الذهب في القطعة نحو ${rialsAr(gold, dp)}، ${extra > 0 ? `والمحل يطلب فوقه ${rialsAr(extra, dp)}` : extra < 0 ? `والسعر أقل منه بـ ${rialsAr(-extra, dp)}` : 'والسعر يساويه تقريباً'}.`,
  pcNote: (bar, pos, lo, hi, dp = 0) => `المعتاد ${bar ? 'للسبائك والعملات الصغيرة' : 'للقطع البسيطة في مسقط'} أن يطلب المحل فوق ثمن الذهب نحو ${rangeAr(lo, hi, dp)}، وهذا السعر ${pos === 'below' ? 'أقل من ذلك' : pos === 'above' ? 'أعلى من ذلك' : 'ضمن ذلك'}.`,
  pcNoteUnder: 'السعر أقل من ثمن الذهب نفسه، وهذا غير معتاد.',
  pcNoteUnderVat: (vat, dp = 0) => `ضريبة القيمة المضافة 5% وحدها على هذا الذهب نحو ${rialsAr(vat, dp)}، ولذلك فإن سعراً بهذا الانخفاض غير معتاد.`,
  pcTipBelow: 'نادراً ما تبيع المحلات بأقل من هذا.',
  pcTipWithin: 'قد يطلب محل آخر أقل بقليل.',
  pcTipAbove: 'يُستحسن سؤال محل آخر قبل الشراء، إلا إن كانت القطعة بتصميم دقيق.',
  pcTipAboveBar: 'يُستحسن سؤال محل آخر قبل الشراء.',
  pcTipFar: 'السعر أكثر من ضعف ثمن الذهب. يُستحسن التأكد من الوزن والعيار والسعر، إلا إن كانت القطعة مرصّعة بأحجار كريمة.',
  pcTipFarBar: 'السعر أكثر من ضعف ثمن الذهب. يُستحسن التأكد من الوزن والعيار والسعر.',
  pcTipUnder: 'يُستحسن التأكد من الوزن والعيار قبل الشراء.',
  pcPer100: (n) => `أي يعود نحو ${rialsAr(n)} من كل 100 ريال دُفعت.`,
  ocIntro: 'عند بيع الذهب لمحل: يقارن المبلغ الذي يعرض المحل دفعه بقيمة الذهب اليوم.',

  buySellTitle: 'بيع وشراء',
  offerTitle: 'قبل البيع: هل العرض معتاد؟',
  pcPrompt: 'بعد كتابة الوزن يظهر ثمن الذهب والسعر المعتاد، وبعد كتابة سعر المحل تظهر المقارنة.',
  offerAmount: 'المبلغ الذي يعرض المحل دفعه مقابل الذهب، بالريال',
  offerMoney: (value, diff, dir, dp = 0) => `قيمة الذهب اليوم نحو ${rialsAr(value, dp)}، والعرض ${dir === 'same' ? 'يساويها تقريباً' : `${dir === 'above' ? 'أعلى' : 'أقل'} منها بـ ${rialsAr(diff, dp)}`}.`,
  staleUse: (last) => `${last}. الأرقام هنا محسوبة به.`,
  offerPrompt: 'بعد كتابة الوزن تظهر قيمة الذهب وما تدفعه المحلات عادةً، وبعد كتابة عرض المحل تظهر المقارنة.',
  badOffer: 'يُرجى كتابة المبلغ بالأرقام، أكبر من صفر وحتى 1,000,000 ريال، مثل 780.000.',
  // an offer more than 2% above the gold value: a number to check, or a buying price typed here (owner, 2026-11-29)
  offerHeadOver: 'عرض غير معتاد',
  offerNoteOver: 'المحلات تشتري الذهب بأقل من قيمته، ولذلك فإن عرضاً أعلى منها بهذا القدر غير معتاد.',
  offerTipOver: 'يُستحسن التأكد من الوزن والعيار والمبلغ. أما سعر شراء قطعة من المحل فمكانه القسم الأعلى «قبل الشراء».',
  offerHeadAbove: 'عرض ممتاز',
  offerHeadClose: 'عرض جيد',
  offerHeadUsual: 'عرض عادي',
  offerHeadLow: 'عرض منخفض',
  offerNoteAbove: 'العرض أعلى من قيمة الذهب اليوم، وهذا نادر.',
  offerNoteClose: (lo, hi, dp = 0) => `المعتاد أن تدفع المحلات أقل من قيمة الذهب بنحو ${rangeAr(lo, hi, dp)}، وهذا العرض أقرب إلى القيمة الكاملة.`,
  offerNoteUsual: (lo, hi, dp = 0) => `المعتاد أن تدفع المحلات أقل من قيمة الذهب بنحو ${rangeAr(lo, hi, dp)}، وهذا العرض ضمن ذلك.`,
  offerNoteLow: (lo, hi, dp = 0) => `المعتاد أن تدفع المحلات أقل من قيمة الذهب بنحو ${rangeAr(lo, hi, dp)} فقط.`,
  offerBasis: (lo, hi, bar) => `تقدير: عند شراء ${bar ? 'السبائك والعملات' : 'المشغولات'}، تخصم المحلات عادةً من ${lo}% إلى ${hi}% من قيمة الذهب. الأسعار تختلف من محل إلى آخر.`,
  // the shopping helper (owner, 2026-11-29): the money laid out, the normal range, and the distance from it
  baGuideGold: (gold, dp = 0) => `ثمن الذهب نفسه اليوم نحو ${rialsAr(gold, dp)}.`,
  baGuideFair: (lo, hi, bar, dp = 0) => `${bar ? 'السعر المعتاد في المحلات لسبيكة أو عملة بهذا الوزن' : 'السعر المعتاد في المحلات، مع المصنعية والضريبة'}: ${lo === hi ? `نحو ${rialsAr(hi, dp)}` : `من ${rangeAr(lo, hi, dp)}`}.`,
  baGuideNext: 'تظهر المقارنة بعد كتابة سعر المحل.',
  baHeadUnder: 'أقل من ثمن الذهب',
  baHeadAtcost: 'بسعر الذهب نفسه',
  baRowShort: 'أقل من ثمن الذهب',
  baTipAtcost: (g, bar, dp = 0) => `${bar ? 'المحل لا يضيف شيئاً فوق ثمن الذهب' : 'المحل لا يضيف شيئاً للمصنعية أو الربح'}، وهذا نادر. هذا السعر أقل من المعتاد بـ ${rialsAr(g, dp)}.`,
  baHeadBelow: 'سعر جيد',
  baHeadWithin: 'سعر عادي',
  baHeadAbove: 'سعر مرتفع',
  baHeadFar: 'سعر مرتفع جداً',
  baRowGold: 'ثمن الذهب نفسه',
  baRowMaking: 'المصنعية وربح المحل',
  baRowVat: 'ضريبة القيمة المضافة (5%)',
  baRowExtra: 'ما يضيفه المحل',
  baRowPrice: 'سعر المحل',
  baPerGram: (m) => `${formatNum(m, 1)} ريال للجرام`,
  baPct: (p) => `${formatNum(p, 1)}% من ثمن الذهب`,
  baNone: 'لا شيء',
  baTipUnder: 'المحلات لا تبيع عادةً بأقل من ثمن الذهب. يُستحسن التأكد من الوزن ومن ختم العيار على القطعة.',
  baTipBelow: (g, dp = 0) => `هذا السعر أقل من المعتاد بـ ${rialsAr(g, dp)}.`,
  baTipWithin: (g, dp = 0, upper = false) => (g > 0 ? `هذا السعر في النصف ${upper ? 'الأعلى' : 'الأدنى'} من النطاق المعتاد، وأقل سعر معتاد ينقص عنه بـ ${rialsAr(g, dp)}.` : 'هذا أقل سعر معتاد.'),
  baTipAbove: (g, dp = 0) => `هذا السعر أعلى من المعتاد بـ ${rialsAr(g, dp)}.`,
  baTipFar: (g, bar, dp = 0) => (bar ? `هذا السعر أعلى من المعتاد للسبائك والعملات بـ ${rialsAr(g, dp)}.` : `هذا السعر أعلى من المعتاد بـ ${rialsAr(g, dp)}، ولا يناسب إلا قطعة مرصّعة بأحجار كريمة أو دقيقة الصنع جداً.`),
  baWhy: (m, lo, hi) => `المعتاد أن تضيف المحلات فوق ثمن الذهب من ${lo} إلى ${hi} ريالات للجرام، من القطع البسيطة إلى الدقيقة الصنع. وهنا تبلغ المصنعية مع ربح المحل ${formatNum(m, 1)} ريال للجرام.`,
  baWhyNone: (lo, hi) => `المعتاد أن تضيف المحلات فوق ثمن الذهب من ${lo} إلى ${hi} ريالات للجرام، من القطع البسيطة إلى الدقيقة الصنع. وهذا السعر لا يترك لذلك شيئاً.`,
  // the gram rate Oman's shops posted, read daily (owner, 2026-11-29), and what a price leaves for the making charge at that rate
  baShopRate: (posted, karat, when, source) => `أعلنت محلات عُمان ${formatNum(posted, 3)} ريال للجرام لعيار ${karat} يوم ${when} (${source}).`,
  baWhyShop: (m, lo, hi) => `بسعر الجرام المعلن، يتبقى من هذا السعر نحو ${formatNum(m, 1)} ريال للجرام للمصنعية. المصنعية عادةً من ${lo} إلى ${hi} ريالات للجرام، من القطع البسيطة إلى الدقيقة الصنع.`,
  baWhyShopNone: (lo, hi) => `بسعر الجرام المعلن، لا يتبقى من هذا السعر شيء للمصنعية. المصنعية عادةً من ${lo} إلى ${hi} ريالات للجرام.`,
  baBasis: 'تقدير من الأسعار التي أعلنتها محلات الذهب الكبرى في عُمان ومن أدلة الأسعار في نوفمبر 2026. المحلات تعلن سعر جرام خاصاً بها، أعلى من السعر العالمي بنحو 1.5% إلى 6%، ثم تضيف المصنعية، وهي أعلى في القطع الدقيقة الصنع وتقبل المساومة. ثمن الذهب هنا محسوب من السعر العالمي، فإذا خفّض المحل سعر الجرام ورفع المصنعية ظهر ذلك هنا كما هو. الضريبة 5% من السعر كله كما ينص القانون. الأسعار تختلف من محل إلى آخر.',
  baBarBasis: (lo, hi) => `تقدير من أسعار السبائك المنشورة في عُمان في نوفمبر 2026: السبيكة أو العملة بهذا الوزن تُباع عادةً بأعلى من ثمن ذهبها بـ ${lo}% إلى ${hi}%. السبائك الصغيرة أغلى للجرام من الكبيرة. السبائك والعملات بنقاء 99% فأكثر لا تخضع لضريبة القيمة المضافة في عُمان. الأسعار تختلف من محل إلى آخر.`,
  saExchange: 'استبدال الذهب القديم بمشغولات جديدة من المحل نفسه يعطي في الغالب أكثر من بيعه نقداً.',
  saGuideValue: (v, dp = 0) => `قيمة الذهب اليوم نحو ${rialsAr(v, dp)}.`,
  saGuideFair: (lo, hi, dp = 0) => `المعتاد أن تدفع المحلات مقابله ${lo === hi ? `نحو ${rialsAr(hi, dp)}` : `من ${rangeAr(lo, hi, dp)}`}.`,
  saGuideNext: 'تظهر المقارنة بعد كتابة عرض المحل.',
  saHeadOver: 'أكثر من قيمة الذهب',
  saHeadGood: 'عرض جيد',
  saHeadUsual: 'عرض عادي',
  saHeadLow: 'عرض منخفض',
  saHeadVlow: 'عرض منخفض جداً',
  saRowValue: 'قيمة الذهب',
  saRowKeeps: 'ما يخصمه المحل',
  saRowAbove: 'فوق قيمة الذهب',
  saRowOffer: 'عرض المحل',
  saPct: (p) => `${formatNum(p, 1)}% من القيمة`,
  saTipOver: 'المحلات تدفع أقل من قيمة الذهب، فقد يكون الوزن أو العيار أو المبلغ مختلفاً. أما سعر شراء قطعة من المحل فمكانه القسم الأعلى «قبل الشراء».',
  saTipGood: (g, dp = 0) => (g > 0 ? `هذا العرض أعلى من المعتاد بـ ${rialsAr(g, dp)}.` : 'هذا أعلى عرض معتاد.'),
  saTipUsual: (g, dp = 0) => (g > 0 ? `هذا العرض ضمن المعتاد، وأعلى عرض معتاد يزيد عنه بـ ${rialsAr(g, dp)}.` : 'هذا أعلى عرض معتاد.'),
  saTipLow: (g, dp = 0) => `هذا العرض أقل من المعتاد بـ ${rialsAr(g, dp)}.`,
  offerTipAbove: 'يُستحسن التأكد من الوزن والعيار المكتوبين قبل البيع.',
  offerTipClose: 'نادراً ما تدفع المحلات أكثر من هذا.',
  offerTipUsual: 'قد يعرض محل آخر أكثر بقليل.',
  offerTipLow: 'يُستحسن سؤال محل آخر قبل البيع.',
  placesTitle: 'أماكن البيع والشراء في مسقط',
  mapOf: (place, branch) => (branch ? `خريطة ${place}، ${branch}` : `خريطة ${place}`),
  guideTitle: 'دليل العيارات والأختام',
  g24: 'ذهب خالص تقريباً، للسبائك والعملات',
  g22: '91.6% ذهب، الأكثر شيوعاً في المشغولات',
  g21: '87.5% ذهب، شائع في الخليج',
  g18: '75% ذهب، أقوى وأفتح لوناً',
  stampWhere: 'يوجد الختم عادة على المشبك أو داخل السوار أو الخاتم.',
  tipsTitle: 'نصائح',
  tip1: 'الاحتفاظ بالفاتورة يساعد على سعر أفضل عند البيع.',
  tip2: 'ختم العيار يبيّن عيار الذهب.',
  tip3: 'المقارنة بين محلين قبل البيع قد ترفع العرض.',
  tip4: 'كتابة أي مبلغ يخصمه المحل على الفاتورة تمنع المفاجآت.',

  installTitle: 'إضافة التطبيق إلى الشاشة الرئيسية',
  installIos: 'في سفاري: زر المشاركة، ثم «إضافة إلى الشاشة الرئيسية».',
  installAndroid: 'في كروم: النقاط الثلاث ⋮ بجانب شريط العنوان، ثم الخيار الذي فيه كلمة «تثبيت» أو «الشاشة الرئيسية».',
  installNow: 'تثبيت التطبيق',
  installNext: 'بعد الضغط على الزر أدناه تظهر نافذة صغيرة، والضغط فيها على «تثبيت» يُكمل الإضافة.',
  installedTitle: 'تم تثبيت التطبيق',
  installedText: 'أيقونة «ذهب اليوم» الآن على الشاشة الرئيسية أو بين التطبيقات.',

  shareTitle: 'أسعار الذهب في مسقط',
  shareNote: 'هذا سعر الذهب الخام. المشغولات أغلى بسبب المصنعية وضريبة 5%.',
  shareFooter: 'من تطبيق ذهب اليوم',
};

const en = {
  appName: 'Gold Today',
  otherLang: 'العربية',
  share: 'Share',
  tabsLabel: 'Sections',
  tabToday: 'Today',
  tabGold: 'My gold',
  tabFuture: 'Outlook',
  tabBuySell: 'Buy & sell',
  rial: 'rials',
  rialPerGram: 'rials per gram',
  karat: 'Karat',
  karatN: (k) => `${k} karat`,
  note: 'A general guide, not financial advice',
  close: 'Close',
  cancel: 'Cancel',
  save: 'Save',
  remove: 'Remove',
  edit: 'Edit',
  editNamed: (name) => `Edit ${name}`,

  todayTitle: 'Gold price today in Oman',
  loading: 'Getting the price',
  live: 'Live',
  delayed: 'Prices are delayed',
  closed: "World gold trading is closed until early Monday (Muscat time).\nThis is Friday's closing price.",
  none: 'Price not available right now, trying again',
  yesterday: 'yesterday',
  onDay: (day) => `on ${day}`,
  less: (v, day, code = 'OMR') => `${v} ${CUR_EN[code]} cheaper than ${day}`,
  more: (v, day, code = 'OMR') => `${v} ${CUR_EN[code]} more than ${day}`,
  storyPlain: 'Gold price today',
  same: (day) => `Same as ${day}`,
  priceAria: (v, k, code = 'OMR') => `${v} ${CUR_EN[code]} per gram, ${k} karat`,
  // the headline: what gold did on the day of the price ("today", or that day when it is not today)
  storyHead: (verdict, day) => (day
    ? { drop: `Gold dropped ${day}`, fall: `Gold fell ${day}`, flat: `Gold was steady ${day}`, rise: `Gold rose ${day}`, jump: `Gold jumped ${day}` }
    : { drop: 'Gold dropped today', fall: 'Gold fell today', flat: 'Gold is steady today', rise: 'Gold rose today', jump: 'Gold jumped today' })[verdict],
  stLevel: (hi, since) => `The ${hi ? 'highest' : 'lowest'} price ${since ? `since ${since}` : 'in 12 months'}`,
  stRun: (up, n) => `${up ? 'Up' : 'Down'} ${n <= 10 ? `for the ${ORD_EN[n]} day in a row` : `${n} days in a row`}`,
  stBig: (up, since) => `The biggest one-day ${up ? 'rise' : 'fall'} ${since ? `since ${since}` : 'in 12 months'}`,
  daysTitle: 'Day by day',
  daysCap: 'Change in the price of a gram from the day before',
  dayToday: 'Today',
  dayAria: (name, v, dir, code = 'OMR') => (dir === 0 ? `${name}: no change` : `${name}: ${dir > 0 ? 'up' : 'down'} ${v} ${CUR_EN[code]}`),
  dayPrice: (v, code = 'OMR') => `Closing price ${v} ${CUR_EN[code]} per gram`,
  dayNow: (v, code = 'OMR') => `${v} ${CUR_EN[code]} per gram so far`,
  dayYesterday: (d) => `Yesterday, ${d}`,
  closeOfDay: (day) => `${day}'s closing price`,
  cmpTitle: 'Price comparison',
  cmpCap: 'Difference in the price of a gram',
  cmpAgo: (p) => `A${AGO_EN[p].slice(1)}`,
  cmpWord: (p, dir) => (dir === 0 ? `the same as ${AGO_EN[p]}` : `${dir > 0 ? 'more' : 'cheaper'} than ${AGO_EN[p]}`),
  chartHi: 'Highest',
  chartLo: 'Lowest',
  chartAria: (p) => `Chart of the price over the past ${({ week: 'week', month: 'month', year: '12 months' })[p]}`,
  pastRate: "Earlier prices use today's exchange rate.",
  visitLabel: (day) => `Your last visit: ${day}`,
  visitMove: (v, dir, code = 'OMR') => (dir === 0 ? 'The same price as then' : `${v} ${CUR_EN[code]} per gram ${dir > 0 ? 'more' : 'cheaper'} since then`),
  goldAbout: (v, code = 'OMR') => `About ${moneyEn(v, code)} if sold today`,
  goldMove: (v, dir, day, code = 'OMR') => `${moneyEn(v, code)} ${dir > 0 ? 'more' : 'less'} than ${day}`,
  whySource: 'Source',
  mood0: 'Gold is cheaper today than on almost every day in the past 12 months.',
  mood1: 'Gold is cheaper today than on most days in the past 12 months.',
  mood2: 'Gold is close to its average for the past 12 months.',
  mood3: 'Gold costs more today than on most days in the past 12 months.',
  mood4: 'Gold costs more today than on almost every day in the past 12 months.',
  boardTitle: 'Price board',
  boardUnit: 'In Omani rials',
  col1g: '1 gram',
  col10g: '10 grams',
  listSep: ', ',
  gramsOf: (shown, n) => `${shown} ${n === 1 ? 'gram' : 'grams'}`,
  gainSame: (bp, when, code) => `Paid ${moneyEn(bp, code)}${when ? ` in ${when}` : ''}, no change so far`,
  totalSame: 'No change since bought',
  pastAtToday: "Past amounts, such as the price paid, use today's exchange rate.",
  badWhen: 'Please choose the year with the month, no later than this month.',
  colTola: '1 tola',
  boardNote: 'This is the world price. Shops post their own gram rate a little above it (about 1.5% to 6%), and add the making charge and 5% VAT to jewellery.',
  shareToday: "Share today's prices",
  world: (v) => `World price $${formatNum(v, 0)} an ounce`,

  myGold: 'My gold',
  ifSold: 'If sold today, it would fetch about',
  range: (a, b, code = 'OMR') => (fmt(a, code, 'total') === fmt(b, code, 'total') ? `About ${moneyEn(b, code)}, depending on the shop` : `Between ${fmt(a, code, 'total')} and ${moneyEn(b, code)}, depending on the shop`),
  noPrice: 'Price not available right now. Values show again when the connection is back.',
  addPiece: 'Add a piece',
  editPiece: 'Edit piece',
  maxPieces: 'Up to 20 pieces',
  emptyTitle: 'No pieces yet',
  emptyBody: 'Add your first piece and its value shows here every day. For example: bangles, 50 grams, 21 karat.',
  moreDetails: 'More details (optional)',
  pieceName: 'Name',
  namePlaceholder: 'For example: wedding bangles',
  nameChips: ['Bangles', 'Necklace', 'Ring', 'Set'],
  unnamed: 'Gold piece',
  weightG: 'Weight in grams',
  grams: 'grams',
  boughtPrice: 'Price paid, in rials',
  boughtWhen: 'Month and year bought',
  monthPick: 'Month',
  yearLabel: 'Year',
  worthToday: (v, code) => `Would sell for about ${moneyEn(v, code)} today`,
  gainUp: (bp, when, amt, pct, code) => `Paid ${moneyEn(bp, code)}${when ? ` in ${when}` : ''}, now up about ${moneyEn(amt, code)} (${pct}%)`,
  gainDown: (bp, when, amt, pct, code) => `Paid ${moneyEn(bp, code)}${when ? ` in ${when}` : ''}, now down about ${moneyEn(amt, code)} (${pct}%)`,
  totalUp: (amt, pct, code) => `Up about ${moneyEn(amt, code)} (${pct}%) since bought`,
  totalDown: (amt, pct, code) => `Down about ${moneyEn(amt, code)} (${pct}%) since bought`,
  covers: (n, of) => `(counts only the pieces with a price paid: ${n} of ${of})`,
  payLessNote: 'Shops usually pay a little under the gold value, and each sets its final price. Making charges and VAT are normally not paid back.',
  estimateTag: 'estimate',
  badWeight: 'Please enter a weight between 0.1 and 5,000 grams.',
  badComma: 'A comma before three digits can mean thousands or a decimal. Please write the number without a comma, for example 1200 or 1.2.',
  badPrice: "Couldn't read the price. Use numbers from 1 to 1,000,000 rials, for example 350.500.",
  removeAsk: "Remove this piece? This can't be undone.",
  removeYes: 'Yes, remove',
  removeNo: 'No',
  storageNote: 'Pieces are saved on this phone only. Adding the app to the home screen makes the phone less likely to erase them. Deleting the app deletes them.',
  saveFailed: 'The pieces could not be saved on this phone, so they may be gone when the app closes. The storage may be full, or the browser may be in private mode.',
  storageHow: 'How?',
  shareList: 'Share my list',
  listTitle: 'My gold list',
  listPaid: (v, when) => `paid ${Number.isInteger(v) ? rialsEn(v) : `${formatNum(v, 3)} rials`}${when ? ` in ${when}` : ''}`,

  outlook: 'Gold price outlook',
  // the Outlook's three screens, and what each says to a buyer, a seller and a keeper (owner, 2026-12-04)
  segLabel: 'Outlook sections',
  segNow: 'Price now',
  segBanks: 'Forecasts',
  segPast: 'History',
  whenBuying: 'When buying',
  whenSelling: 'When selling',
  whenKeeping: 'When selling or keeping',
  oChartAria: 'Chart of the price over the past 5 years',
  yrLow: (v, date, d, code = 'OMR') => `Lowest in 12 months: ${v} ${CUR_EN[code]} a gram on ${date}, ${d} ${CUR_EN[code]} below today's price.`,
  yrLowToday: "Today's price is at the lowest of the past 12 months.",
  sellGap: (d, date, day, code = 'OMR') => `A gram is worth ${d} ${CUR_EN[code]} less than at its highest, ${day ? 'on' : 'in'} ${date}.`,
  sellTop: 'Gold has never been worth more than today.',
  // a per-gram difference on 10 grams, the size of a piece; a lowest figure of zero reads "up to"
  on10: (lo, hi, code = 'OMR') => `On 10 grams, that is ${lo === hi ? moneyEn(hi, code) : lo === 0 ? `up to ${moneyEn(hi, code)}` : `${fmt(lo, code, 'total')} to ${moneyEn(hi, code)}`}.`,
  boughtT: 'Gold bought earlier',
  priceThen: 'Price then',
  agoYears: (n) => (n === 1 ? 'A year ago' : `${n} years ago`),
  thenNow: (d, dir, code = 'OMR') => (dir === 0 ? 'The same price today' : `${d} ${CUR_EN[code]} ${dir > 0 ? 'more' : 'less'} today`),
  banksHead: (n, side, ym) => `${n === 1 ? '1 bank expects' : `${n} banks expect`} ${({ up: 'a higher price', down: 'a lower price', same: "about today's price", both: "prices above and below today's" })[side]} ${byEn(ym)}`,
  fcLabel: (single) => (single ? "Bank's forecast" : "Banks' forecasts"),
  toWord: 'to',
  fcBuy: (side, a, b, ym, n, code = 'OMR') => {
    const cur = CUR_EN[code], lead = n === 1 ? 'If the forecast is right' : 'If the forecasts are right';
    if (side === 'same') return `${lead}, a gram would be worth about the same as today ${byEn(ym)}.`;
    if (side === 'both') return `${lead}, a gram would be worth between ${a} ${cur} less and ${b} ${cur} more than today ${byEn(ym)}.`;
    return `${lead}, a gram would be worth ${spanEn(a, b)} ${cur} ${side === 'up' ? 'more' : 'less'} than today ${byEn(ym)}.`;
  },
  fcSell: (kind, a, b, rec, n, code = 'OMR') => {
    const cur = CUR_EN[code], right = n === 1 ? 'it is right' : 'they are right';
    if (kind === 'at') return `If ${right}, a gram returns to its highest price, ${rec}.`;
    if (kind === 'both') return `If ${right}, a gram ends between ${a} ${cur} below its highest price, ${rec}, and ${b} ${cur} above it.`;
    return kind === 'below' ? `Even if ${right}, a gram stays ${spanEn(a, b)} ${cur} below its highest price, ${rec}.`
      : `If ${right}, a gram passes its highest price, ${rec}, by ${spanEn(a, b)} ${cur}.`;
  },
  missT: 'Earlier forecasts and what happened',
  missBest: (p, low) => (p === 0 ? 'The closest forecast was right' : `The closest forecast was ${p}% too ${low ? 'low' : 'high'}`),
  missAvg: (p, high, partial) => (p === 0 ? (partial ? 'The average forecast matches the year so far' : 'The average forecast was right')
    : partial ? `The average forecast is ${p}% ${high ? 'above' : 'below'} the year so far` : `The average forecast was ${p}% too ${high ? 'high' : 'low'}`),
  missVerdict: (v) => ({ both: 'Forecasts have been too low and too high.', low: 'Forecasts were too low each time.', high: 'Forecasts were too high each time.' })[v],
  missSrc: "Source: the London Bullion Market Association's yearly survey of analysts, on each year's average price.",
  notPromise: 'Forecasts are not a promise.',
  noForecasts: 'Bank forecasts could not be loaded just now. They show here once the app is online.',
  banksT: (ym) => `Each bank's forecast (${ym.endsWith('-12') ? `end of ${ym.slice(0, 4)}` : `by ${monthYear('en', ym)}`})`,
  banksSub: (unit) => `In ${unit}, as reported in the media`,
  pastHead: (n, under) => (under
    ? (n === 1 ? 'After its one earlier fall, gold returned to its highest' : `After ${n} earlier falls, gold returned to its highest each time`)
    : (n === 1 ? 'After its one big fall since 1971, gold returned to its highest' : `After ${n} big falls since 1971, gold returned to its highest each time`)),
  pastNote: 'What happened before is not a promise.',
  waitShort: 'Fastest return',
  waitLong: 'Slowest return',
  waitOne: 'Time to return',
  fallsT: 'Falls of 20% or more since 1971',
  fallsS: 'Time gold took to return to its highest price',
  fallFrom: (year) => `From ${year}`,
  fellBy: (p) => `fell ${p}%`,
  thisFall: 'This fall',
  belowToday: (p) => `${p}% today`,
  soFar: (text) => `${text} so far`,
  pastBuy: (lo, hi, today) => `${lo === hi ? `The earlier fall reached ${lo}%` : `Earlier falls reached ${lo}% to ${hi}%`} below the highest price.${today ? ` Today gold is ${today}% below.` : ''}`,
  keptHead: 'The longer gold was kept, the more often it was worth more.',
  keptT: 'Gold kept for years',
  keptCap: 'How many times in 10 the price was higher than when it was bought',
  keptAfter: (n) => (n === 1 ? 'After a year' : `After ${n} years`),
  tensOf: (k) => `${k} times in 10`,
  worstLead: 'The worst 10 years:',
  worst10: (when, p) => `gold bought in ${when} was ${p}% lower 10 years later.`,
  pastMethod: 'Month-end prices in US dollars since 1971, before inflation.',
  // the profit calculator (owner, 2026-12-04): gold bought today and sold later, always in rials
  plTitle: 'Profit calculator',
  plLead: 'Sums for gold bought today and sold later, at a price chosen here. Not a forecast.',
  plOpenFrom: 'Profit calculator: if sold later',
  plPaid: 'Price paid, in rials',
  plHint: (lo, hi, dp = 0) => `A normal shop price today is ${rangeEn(lo, hi, dp)}. Type the price the shop asks to use that instead.`,
  plErr: (label, message) => `${label}: ${message.charAt(0).toLowerCase()}${message.slice(1)}`,
  plBadPaid: 'Please enter the price in numbers, from 1 to 1,000,000 rials, for example 950.',
  plIf: (v, y, same = false) => `If a gram is ${same ? 'still ' : ''}${v} rials in ${yearsEn(y)}`,
  plWin: (n, dp = 0) => `A profit of about ${rialsEn(n, dp)}`,
  plLoss: (n, dp = 0) => `A loss of about ${rialsEn(n, dp)}`,
  plEven: 'No profit and no loss',
  plShare: (p) => `${p}% of the price paid`,
  plShareRate: (p, r) => `${p}% of the price paid, or about ${r}% a year on that money`,
  plLossWhy: (bar, fall = 0) => {
    const costs = bar ? "the bar's extra cost and the shop's cut" : "the making charge, the VAT and the shop's cut";
    return fall ? `Gold is ${fall}% under today's price, on top of ${costs}.` : `Gold has not risen enough to cover ${costs}.`;
  },
  plOwnName: 'The price of a gram',
  plRateName: 'A rise a year',
  plPaidFig: (typed) => (typed ? 'Price paid' : 'A normal price'),
  plPays: 'A shop would pay',
  plPayRange: (lo, hi, dp = 0) => `${formatNum(lo, dp)} to ${formatNum(hi, dp)}, by shop`,
  plCap: 'Price of a gram then',
  plLossZ: 'Loss',
  plWinZ: 'Profit',
  plBe: 'Covers the price paid',
  plRangeAria: (v, p, outcome) => `${v} rials a gram, ${p === 0 ? "today's price" : `${Math.abs(p)}% ${p > 0 ? 'above' : 'below'} today`}. ${outcome}`,
  plOwn: 'Or type the price',
  plOwnRate: 'Or a rise a year (%)',
  plBadPrice: 'Please enter a price for a gram between 1 and 1,000 rials, for example 55.',
  plBadRate: 'Please enter a percentage up to 100, for example 8.',
  plGramNote: "A gram's price here is the gold's own price, as on the Today tab. Shops post a little more.",
  plYearsT: 'Sold after',
  plPace: (r) => (r >= 0 ? `, with gold rising ${r}% a year` : `, with gold falling ${Math.abs(r)}% a year`),
  plAtPrice: ', at the price chosen',
  plYear: (y) => yearsEn(y),
  plPricesT: 'Gram prices to try',
  plToday: "Today's price",
  plLo: 'Lowest forecast',
  plHi: 'Highest forecast',
  plOnly: 'Bank forecast',
  plRec: 'Highest ever',
  plTWin: (n, dp = 0) => `profit ${formatNum(n, dp)}`,
  plTLoss: (n, dp = 0) => `loss ${formatNum(n, dp)}`,
  plTEven: 'no loss',
  plBanksFor: (ym) => `The banks' forecasts are for ${ym.endsWith('-12') ? `the end of ${ym.slice(0, 4)}` : monthYear('en', ym)} only.`,
  plTagBack: 'Covering the price paid',
  plBeSay: (p) => `Gold must rise ${p}% before this sells for what it cost.`,
  plBePast: 'The price paid is under what a shop pays today, so selling now would lose nothing.',
  plBeWhy: (v) => `That is ${v} rials a gram. The making charge, the VAT and the shop's cut do not come back.`,
  plBeWhyBar: (v) => `That is ${v} rials a gram. The bar's extra cost and the shop's cut do not come back.`,
  plTagOdds: (kind) => ({ rise: 'How often gold rose that far since 1971', fall: 'How often gold fell that far since 1971', hold: 'How often gold held its price since 1971' })[kind],
  plInTen: 'in 10',
  plOddsRise: (p, y) => `A rise of ${p}% or more after ${yearsEn(y)}`,
  plOddsFall: (p, y) => `A fall of ${p}% or more after ${yearsEn(y)}`,
  plOddsSame: (y) => `The same price or higher after ${yearsEn(y)}`,
  plOddsBe: (p, y) => `A ${p}% rise, enough to cover the price paid, after ${yearsEn(y)}`,
  plOddsNote: 'Counted from every month, in dollars before inflation. What happened before is not a promise.',
  plTagBar: 'Compared with a 24 karat bar',
  plBarSay: (money, grams, pay, profit, dp = 0) => `${rialsEn(money, dp)} buy a bar of about ${grams} grams. Sold on the same day, a shop would pay about ${rialsEn(pay, dp)}: ${profit >= 0 ? 'a profit of' : 'a loss of'} ${rialsEn(Math.abs(profit), dp)}.`,
  plBarWhy: 'A bar carries no making charge and no VAT, and a shop takes a smaller cut than on jewellery. It is gold to keep, not to wear.',
  ago5: '5 years ago',
  today: 'Today',
  sources: 'Sources',
  updatedOn: (d) => `Forecasts updated on ${d}`,
  dataSources: 'Data sources',
  targetBy: (ym) => (ym.endsWith('-12') ? `end of ${ym.slice(0, 4)}` : `by ${monthYear('en', ym)}`),
  srcGram: (k, code = 'OMR') => `${CUR_EN[code]} per gram of ${k} karat`,
  srcOz: (v) => `$${formatNum(v, 0)} an ounce`,
  publishedVia: (d) => `Published ${d}, reported by`,
  // display currency (design 9)
  curName: (code) => ({ OMR: 'Omani rial', AED: 'UAE dirham', USD: 'US dollar', EUR: 'Euro', LBP: 'Lebanese pound' })[code],
  curShort: (code) => code,
  curUnit: (code) => CUR_EN[code],
  curPerGram: (code) => `${CUR_EN[code]} per gram`,
  curPerGramFull: (code) => (code === 'LBP' ? 'million Lebanese pounds per gram' : `${CUR_EN[code]} per gram`),
  boardIn: (code) => ({ OMR: 'In Omani rials', AED: 'In UAE dirhams', USD: 'In US dollars', EUR: 'In euros', LBP: 'In millions of Lebanese pounds' })[code],
  curAria: (name, short) => `${short}: display currency, ${name}`,
  curTitle: 'Currency',
  curCap: (k) => `Today's price per gram of ${k} karat in each currency`,
  curShopping: 'Buying, selling and the calculators always use Omani rials.',
  curRatesA: (d) => `The rial and dirham are fixed to the dollar. Euro and pound rates of ${d}, from`,
  curRatesB: ". Past figures use today's rate.",
  curLbpNote: (m, full) => `Pounds show in millions: ${m} million means ${full} pounds.`,
  curUnavailable: 'Not available right now',
  pricesIn: (code) => `Prices in ${({ AED: 'UAE dirhams', USD: 'US dollars', EUR: 'euros', LBP: 'millions of Lebanese pounds' })[code] || ''}.`,
  backToRials: 'Back to rials',
  pcConverted: (text) => `The asked price in the chosen currency: about ${text}`,

  // Outlook (design 7)
  belowRecord: (p) => `${up(p)}% below its highest ever`,
  atRecord: 'At its highest ever',
  nearRecord: 'Very close to its highest ever',
  noHistory: 'Past prices could not be loaded just now. They show here once the app is online.',
  chartRecord: 'Highest',
  recordRow: 'Highest ever',
  showDetails: 'Show details',
  hideDetails: 'Hide details',
  periodsCap: 'Every period since 1971:',

  // My gold before (design 8)
  beforeTitle: 'What my gold was worth before',
  yearHigh: 'Highest in the last 12 months',
  yearLow: 'Lowest in the last 12 months',
  yearsAgo: (n) => `${n} years ago`,
  beforeNote: "The same pieces at those days' prices.",
  rialWord: (v) => (Math.round(v) === 1 ? 'rial' : 'rials'),
  curWord: (v, code = 'OMR') => (code === 'OMR' && Math.round(v) === 1 ? 'rial' : CUR_EN[code]),

  // Buy & sell (design 6)
  pcTitle: 'Before buying: is this a normal price?',
  pcIntro: 'Shows how much of the price is the gold itself, and what a shop would pay if the piece were sold today.',
  showExample: 'Show an example',
  clearFields: 'Clear',
  pieceType: 'Type',
  pieceOpt: 'Jewellery',
  barOpt: 'Bar or coin',
  pcPrice: 'The full price the shop asks, with VAT, in rials',
  pcFullHint: 'If the shop gives only a rate per gram and a making charge, ask for the full price with VAT.',
  badShopPrice: 'Please enter the price in numbers, above zero and up to 1,000,000 rials, for example 950.500.',
  pcWhy: (p) => `That is ${up(p)}% on top of the gold, for the making, the VAT and the shop's profit.`,
  pcWhyBar: (p) => `That is ${up(p)}% on top of the gold.`,
  pcBasis: 'An estimate from making charges of 3 to 6 rials a gram, plus 5% VAT on the whole price as the law sets. Shops differ.',
  pcBarBasis: 'Small-bar premiums are usually 2% to 9%, plus 5% VAT if the shop charges it.',
  pcBack: 'If sold back today, a shop would pay about',
  pcHeadBelow: 'A good price',
  pcHeadWithin: 'A normal price',
  pcHeadAbove: 'A high price',
  pcHeadUnder: 'An unusual price',
  pcMoney: (gold, extra, dp = 0) => `The gold in this piece is worth about ${rialsEn(gold, dp)}, ${extra > 0 ? `and the shop asks ${rialsEn(extra, dp)} on top` : extra < 0 ? `and the price is ${rialsEn(-extra, dp)} below it` : 'and the price is about the same'}.`,
  pcNote: (bar, pos, lo, hi, dp = 0) => `Shops usually ask about ${rangeEn(lo, hi, dp)} on top of the gold for ${bar ? 'a small bar or coin' : 'a plain piece in Muscat'}, and this price is ${pos === 'below' ? 'lower' : pos === 'above' ? 'higher' : 'within that'}.`,
  pcNoteUnder: "The price is below the gold's own value, which is unusual.",
  pcNoteUnderVat: (vat, dp = 0) => `The 5% VAT alone on this gold is about ${rialsEn(vat, dp)}, so a price this low is unusual.`,
  pcTipBelow: 'Shops rarely sell for less than this.',
  pcTipWithin: 'Another shop may ask a little less.',
  pcTipAbove: 'Worth asking another shop before buying, unless the piece is finely detailed.',
  pcTipAboveBar: 'Worth asking another shop before buying.',
  pcTipFar: 'The price is more than twice the gold value. Worth checking the weight, the karat and the price, unless the piece has precious stones.',
  pcTipFarBar: 'The price is more than twice the gold value. Worth checking the weight, the karat and the price.',
  pcTipUnder: 'Worth checking the weight and karat before buying.',
  pcPer100: (n) => `That is about ${rialsEn(n)} back for every 100 rials paid.`,
  ocIntro: "For selling gold to a shop. Compares what the shop offers to pay with today's gold value.",

  buySellTitle: 'Buy & sell',
  offerTitle: 'Before selling: is this a normal offer?',
  pcPrompt: "Enter the weight to see what the gold costs and a normal price. Add the shop's price to compare it.",
  offerAmount: 'What the shop offers to pay for the gold, in rials',
  offerMoney: (value, diff, dir, dp = 0) => `Today's gold value is about ${rialsEn(value, dp)}, and the offer is ${dir === 'same' ? 'about the same' : `${rialsEn(diff, dp)} ${dir === 'above' ? 'above' : 'below'} it`}.`,
  staleUse: (last) => `${last}. These figures use it.`,
  offerPrompt: "Enter the weight to see the gold's value and what shops usually pay. Add the shop's offer to compare it.",
  badOffer: 'Please enter the offer in numbers, above zero and up to 1,000,000 rials, for example 780.000.',
  offerHeadOver: 'An unusual offer',
  offerNoteOver: "Shops pay less than the gold's value when they buy it, so an offer this far above it is unusual.",
  offerTipOver: 'Worth checking the weight, the karat and the amount. A price for buying a piece from a shop belongs in the check above, "Before buying".',
  offerHeadAbove: 'An excellent offer',
  offerHeadClose: 'A good offer',
  offerHeadUsual: 'A normal offer',
  offerHeadLow: 'A low offer',
  offerNoteAbove: "The offer is above today's gold value, which is rare.",
  offerNoteClose: (lo, hi, dp = 0) => `Shops usually pay about ${rangeEn(lo, hi, dp)} under the gold value, so this offer is closer to the full value.`,
  offerNoteUsual: (lo, hi, dp = 0) => `Shops usually pay about ${rangeEn(lo, hi, dp)} under the gold value, and this offer is within that.`,
  offerNoteLow: (lo, hi, dp = 0) => `Shops usually pay only about ${rangeEn(lo, hi, dp)} under the gold value.`,
  offerBasis: (lo, hi, bar) => `An estimate: when shops buy ${bar ? 'bars and coins' : 'jewellery'}, they usually take ${lo}% to ${hi}% off the gold value. Shops differ.`,
  // the shopping helper (owner, 2026-11-29): the money laid out, the normal range, and the distance from it
  baGuideGold: (gold, dp = 0) => `The gold itself is worth about ${rialsEn(gold, dp)} today.`,
  baGuideFair: (lo, hi, bar, dp = 0) => `${bar ? 'A normal shop price for a bar or coin of this weight' : 'A normal shop price, with making and VAT'}: ${lo === hi ? `about ${rialsEn(hi, dp)}` : rangeEn(lo, hi, dp)}.`,
  baGuideNext: "Enter the shop's price to compare it.",
  baHeadUnder: 'Less than the gold costs',
  baHeadAtcost: 'At the cost of the gold',
  baRowShort: "Less than the gold's cost",
  baTipAtcost: (g, bar, dp = 0) => `${bar ? "The shop adds nothing over the gold's cost" : 'The shop adds nothing for making or profit'}, which is rare. This price is ${rialsEn(g, dp)} below the normal range.`,
  baHeadBelow: 'A good price',
  baHeadWithin: 'A normal price',
  baHeadAbove: 'A high price',
  baHeadFar: 'A very high price',
  baRowGold: 'The gold itself',
  baRowMaking: "Making and the shop's profit",
  baRowVat: 'VAT (5%)',
  baRowExtra: "The shop's extra",
  baRowPrice: "The shop's price",
  baPerGram: (m) => `${formatNum(m, 1)} rials a gram`,
  baPct: (p) => `${formatNum(p, 1)}% of the gold`,
  baNone: 'none',
  baTipUnder: 'Shops cannot normally sell for less than the gold costs. Worth checking the weight and the karat stamp on the piece.',
  baTipBelow: (g, dp = 0) => `This price is ${rialsEn(g, dp)} below the normal range.`,
  baTipWithin: (g, dp = 0, upper = false) => (g > 0 ? `This price is in the ${upper ? 'upper' : 'lower'} half of the normal range. The lowest normal price is ${rialsEn(g, dp)} less.` : 'This is the lowest normal price.'),
  baTipAbove: (g, dp = 0) => `This price is ${rialsEn(g, dp)} above the normal range.`,
  baTipFar: (g, bar, dp = 0) => (bar ? `This price is ${rialsEn(g, dp)} above the normal range for a bar or coin.` : `This price is ${rialsEn(g, dp)} above the normal range. That fits only precious stones or very fine work.`),
  baWhy: (m, lo, hi) => `Shops usually add ${lo} to ${hi} rials a gram over the gold's cost, from plain pieces to fine work. Here the making and the shop's profit come to ${formatNum(m, 1)} rials a gram.`,
  baWhyNone: (lo, hi) => `Shops usually add ${lo} to ${hi} rials a gram over the gold's cost, from plain pieces to fine work. This price leaves nothing for that.`,
  baShopRate: (posted, karat, when, source) => `Oman shops posted ${formatNum(posted, 3)} rials a gram for ${karat} karat on ${when} (${source}).`,
  baWhyShop: (m, lo, hi) => `At that posted rate, this price leaves about ${formatNum(m, 1)} rials a gram for the making charge. Making charges usually run from ${lo} to ${hi} rials a gram, from plain pieces to fine work.`,
  baWhyShopNone: (lo, hi) => `At that posted rate, this price leaves nothing for the making charge. Making charges usually run from ${lo} to ${hi} rials a gram.`,
  baBasis: "An estimate from the rates Oman's big jewellers posted and from price guides in November 2026. Shops post their own gram rate, about 1.5% to 6% above the world price, then add a making charge, which is higher for fine work and can be negotiated. The gold's worth here comes from the world price, so a low gram rate with a high making charge shows up just the same. VAT is 5% of the whole price, as the law sets. Shops differ.",
  baBarBasis: (lo, hi) => `An estimate from bullion prices published in Oman in November 2026: a bar or coin of this weight usually costs ${lo}% to ${hi}% more than its gold. Small bars cost more a gram than large ones. Bars and coins of 99% purity or more carry no VAT in Oman. Shops differ.`,
  saExchange: 'Exchanging old gold for new jewellery at the same shop often gives more than selling it for cash.',
  saGuideValue: (v, dp = 0) => `The gold is worth about ${rialsEn(v, dp)} today.`,
  saGuideFair: (lo, hi, dp = 0) => `Shops usually pay ${lo === hi ? `about ${rialsEn(hi, dp)}` : rangeEn(lo, hi, dp)} for it.`,
  saGuideNext: "Enter the shop's offer to compare it.",
  saHeadOver: 'More than the gold is worth',
  saHeadGood: 'A good offer',
  saHeadUsual: 'A normal offer',
  saHeadLow: 'A low offer',
  saHeadVlow: 'A very low offer',
  saRowValue: "The gold's value",
  saRowKeeps: 'The shop keeps',
  saRowAbove: "Above the gold's value",
  saRowOffer: "The shop's offer",
  saPct: (p) => `${formatNum(p, 1)}% of the value`,
  saTipOver: 'Shops pay less than the gold is worth, so the weight, the karat or the amount may be different. A price for buying a piece belongs in the check above, "Before buying".',
  saTipGood: (g, dp = 0) => (g > 0 ? `This offer is ${rialsEn(g, dp)} above the usual range.` : 'This is the highest usual offer.'),
  saTipUsual: (g, dp = 0) => (g > 0 ? `This offer is in the usual range. The highest usual offer is ${rialsEn(g, dp)} more.` : 'This is the highest usual offer.'),
  saTipLow: (g, dp = 0) => `This offer is ${rialsEn(g, dp)} below the usual range.`,
  offerTipAbove: 'Worth checking the weight and karat written down before selling.',
  offerTipClose: 'Shops rarely pay more than this.',
  offerTipUsual: 'Another shop may offer a little more.',
  offerTipLow: 'Worth asking another shop before selling.',
  placesTitle: 'Where to buy and sell in Muscat',
  mapOf: (place, branch) => (branch ? `Map of ${place}, ${branch}` : `Map of ${place}`),
  guideTitle: 'Karat and hallmark guide',
  g24: 'Almost pure gold, for bars and coins',
  g22: '91.6% gold, the most common for jewellery',
  g21: '87.5% gold, common in the Gulf',
  g18: '75% gold, stronger and paler',
  stampWhere: 'The stamp is usually on the clasp or inside a bangle or ring.',
  tipsTitle: 'Tips',
  tip1: 'Keeping the receipt helps you get a better price when selling.',
  tip2: "The karat stamp shows the gold's karat.",
  tip3: 'Comparing two shops before selling can raise the offer.',
  tip4: 'Having any deduction written on the receipt avoids surprises.',

  installTitle: 'Add it to your home screen',
  installIos: 'In Safari: tap Share, then "Add to Home Screen".',
  installAndroid: 'In Chrome: tap the three dots ⋮ beside the address bar, then the option with "Install" or "Home screen" in its name.',
  installNow: 'Install the app',
  installNext: 'After you tap the button below, a small window opens. Tap "Install" there to finish.',
  installedTitle: 'The app is installed',
  installedText: 'Look for the ذهب اليوم icon on your home screen or in your app list.',

  shareTitle: 'Gold prices in Muscat',
  shareNote: 'Raw gold price. Jewellery costs more (making charge and 5% VAT).',
  shareFooter: 'From the Gold Today app',
};

export const STRINGS = { ar, en };

/** Text for a key; template entries receive the extra arguments. Unknown keys return the key. */
// In Arabic text a bare "34%" shows as "%34": the digits after Arabic letters count as Arabic numbers,
// so the sign drifts to their left. A left-to-right isolate around each percentage keeps "34%" (owner, 2026-11-26).
const LRI = String.fromCharCode(0x2066), PDI = String.fromCharCode(0x2069);
export const isolatePct = (s) => s.replace(/[+−-]?[0-9][0-9.,]*%/g, (m) => `${LRI}${m}${PDI}`);

/** The daily news line (app/data/why.json) in the chosen language, or null when the file holds no usable text (TD4). */
export function newsText(w, lang) {
  const s = w?.[lang === 'ar' ? 'ar' : 'en'];
  if (typeof s !== 'string' || !s.trim()) return null;
  return lang === 'ar' ? isolatePct(s) : s;
}

export function t(lang, key, ...args) {
  const v = (STRINGS[lang] || en)[key] ?? en[key];
  if (v == null) return key;
  const out = typeof v === 'function' ? v(...args) : v;
  return lang === 'ar' && typeof out === 'string' ? isolatePct(out) : out;
}

/** "updated N seconds/minutes ago" with Arabic number forms; minutes from 60 seconds on (review M2). */
export function agoText(lang, s) {
  const m = Math.floor(s / 60);
  if (lang === 'ar') {
    if (s < 5) return 'تم التحديث الآن';
    if (m < 1) return `آخر تحديث قبل ${s} ${s <= 10 ? 'ثوانٍ' : 'ثانية'}`;
    if (m === 1) return 'آخر تحديث قبل دقيقة';
    if (m === 2) return 'آخر تحديث قبل دقيقتين';
    return `آخر تحديث قبل ${m} ${m <= 10 ? 'دقائق' : 'دقيقة'}`;
  }
  if (s < 5) return 'updated just now';
  if (m < 1) return `updated ${s} seconds ago`;
  return m === 1 ? 'updated 1 minute ago' : `updated ${m} minutes ago`;
}

const locale = (lang) => (lang === 'ar' ? 'ar-OM-u-nu-latn' : 'en-GB');

/** When a delayed price is from, in Muscat time: "Last price: Tuesday 3:10 pm"; adds the date after 6 days (review I5). */
export function lastPriceText(lang, updatedAt, now = Date.now()) {
  if (!Number.isFinite(updatedAt)) return '';
  const old = now - updatedAt > 6 * 864e5;
  const f = new Intl.DateTimeFormat(locale(lang), {
    timeZone: 'Asia/Muscat', weekday: 'long', hour: 'numeric', minute: '2-digit', hour12: true, ...(old ? { day: 'numeric', month: 'long' } : {}),
  });
  return `${lang === 'ar' ? 'آخر سعر: ' : 'Last price: '}${f.format(updatedAt)}`;
}

/** Day, month, year and time of a price in Muscat, one format for the app and the share card (QA38). */
export function priceTime(lang, at) {
  return new Intl.DateTimeFormat(locale(lang), {
    timeZone: 'Asia/Muscat', day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true,
  }).format(at);
}

const MONTHS = {
  ar: ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'],
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
};
const WEEKDAYS = {
  ar: ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'],
  en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
};

/** The twelve month names in a language, for the month picker. */
export const monthNames = (lang) => MONTHS[lang] || MONTHS.en;

/** 'YYYY-MM' to "مارس 2019" / "March 2019", and 'YYYY' to "2019"; '' when missing. */
export function monthYear(lang, ym) {
  if (!ym) return '';
  if (!ym.includes('-')) return ym;
  const [y, m] = ym.split('-').map(Number);
  return `${monthNames(lang)[m - 1]} ${y}`;
}

/** 'YYYY-MM-DD' to "25 نوفمبر 2026" / "25 November 2026". */
export function dayMonthYear(lang, ymd) {
  if (!ymd) return '';
  const [y, m, d] = ymd.split('-').map(Number);
  return `${d} ${monthNames(lang)[m - 1]} ${y}`;
}

/** 'YYYY-MM-DD' to "25 نوفمبر" / "25 November". */
export function dayMonth(lang, ymd) {
  if (!ymd) return '';
  const [, m, d] = ymd.split('-').map(Number);
  return `${d} ${monthNames(lang)[m - 1]}`;
}

const weekdayOf = (ymd) => new Date(`${ymd}T12:00:00Z`).getUTCDay();

/** The weekday of a day: "الخميس" / "Thursday", or "Thu" when `short` (Arabic names stay whole). */
export function weekdayName(lang, ymd, short = false) {
  const name = (WEEKDAYS[lang] || WEEKDAYS.en)[weekdayOf(ymd)];
  return short && lang !== 'ar' ? name.slice(0, 3) : name;
}

/** 'YYYY-MM-DD' to "الجمعة 4 ديسمبر" / "Friday 4 December". */
export const longDay = (lang, ymd) => `${weekdayName(lang, ymd)} ${dayMonth(lang, ymd)}`;

/** A past day in a sentence: "19 November", with its year when that is not this year in Muscat. */
export function sinceDay(lang, ymd, now = Date.now()) {
  const year = new Date(now + 4 * 3600e3).getUTCFullYear();
  return Number(ymd.slice(0, 4)) === year ? dayMonth(lang, ymd) : dayMonthYear(lang, ymd);
}

/** The day of an earlier visit: its weekday within the week, else its date. */
export function visitDay(lang, ymd, now = Date.now()) {
  return now - Date.parse(`${ymd}T12:00:00Z`) < 6 * 864e5 ? weekdayName(lang, ymd) : sinceDay(lang, ymd, now);
}

/** "أمس" / "yesterday", or the weekday of a close: "يوم الجمعة" / "on Friday". */
export function closeDay(lang, ymd, yesterday, now = Date.now()) {
  if (yesterday) return t(lang, 'yesterday');
  // a weekday name means this week; an older close is named by its date (TD5)
  if (now - Date.parse(`${ymd}T12:00:00Z`) >= 6 * 864e5) return t(lang, 'onDay', dayMonth(lang, ymd));
  return t(lang, 'onDay', (WEEKDAYS[lang] || WEEKDAYS.en)[new Date(`${ymd}T12:00:00Z`).getUTCDay()]);
}
