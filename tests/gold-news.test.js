// The news routine's helpers: which day to cover, the line's rules, and reading news pages (scripts/gold-news.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { easter, marketClosed, sessionDay, daysBefore, plan, lineFaults, listingLinks, parseArticle, parseRss, aboutGold, decode, closePair, mostUseful, reportDue } from '../scripts/gold-news.mjs';

const at = (iso) => new Date(iso);
const good = {
  date: '2026-12-07',
  ar: 'تراجع الذهب مع ارتفاع الدولار وتوقّع رفع الفائدة الأمريكية بعد بيانات اقتصادية قوية.',
  en: 'Gold fell as the dollar strengthened and markets expect a US interest rate rise after strong economic data.',
  source: 'CNBC',
  url: 'https://www.cnbc.com/2026/12/07/gold-prices.html',
};

test('the session to cover is the last weekday on which New York has closed: 22:00 UTC in winter, 21:00 in summer', () => {
  assert.equal(sessionDay(at('2026-12-07T22:05:00Z')), '2026-12-07');
  assert.equal(sessionDay(at('2026-12-07T21:59:00Z')), '2026-12-04', 'before Monday\'s close: Friday');
  assert.equal(sessionDay(at('2026-07-06T21:00:00Z')), '2026-07-06', 'summer');
  assert.equal(sessionDay(at('2026-07-06T20:59:00Z')), '2026-07-03');
  assert.equal(sessionDay(at('2026-12-08T02:43:00Z')), '2026-12-07', 'a run late after midnight still covers Monday');
  assert.equal(sessionDay(at('2026-12-05T12:00:00Z')), '2026-12-04', 'Saturday: Friday');
  assert.equal(sessionDay(at('2026-12-06T23:00:00Z')), '2026-12-04', 'Sunday night: Friday');
});

test('the market holidays: New Year, Good Friday and Christmas', () => {
  assert.equal(easter(2026), '2026-04-05');
  assert.equal(easter(2027), '2027-03-28');
  assert.equal(marketClosed('2026-04-03'), true);
  assert.equal(marketClosed('2026-12-25'), true);
  assert.equal(marketClosed('2027-01-01'), true);
  assert.equal(marketClosed('2026-11-26'), false, 'gold trades on Thanksgiving');
  assert.deepEqual(daysBefore('2026-12-28', 3), ['2026-12-24', '2026-12-23', '2026-12-22']);
});

test('the plan says whether to write, and which recent days were missed', () => {
  const why = { date: '2026-12-04' };
  assert.deepEqual(plan(at('2026-12-07T22:05:00Z'), why, { lines: [] }), { day: '2026-12-07', action: 'write', missed: [] });
  assert.equal(plan(at('2026-12-07T23:00:00Z'), { date: '2026-12-07' }, null).action, 'done');
  assert.equal(plan(at('2026-12-25T22:00:00Z'), why, null).action, 'closed');
  // two days without a line: both are named, oldest first
  assert.deepEqual(plan(at('2026-12-09T22:05:00Z'), why, { lines: [{ date: '2026-12-04' }] }).missed, ['2026-12-07', '2026-12-08']);
});

test('a good line has no faults, and its file layout is checked', () => {
  assert.deepEqual(lineFaults(good, { day: '2026-12-07', text: `${JSON.stringify(good, null, 2)}\n` }), []);
  assert.match(lineFaults(good, { text: JSON.stringify(good) }).join(), /two-space/);
  assert.match(lineFaults(good, { day: '2026-12-08' }).join(), /for 2026-12-08/);
});

test('each broken rule is named', () => {
  const faults = (extra) => lineFaults({ ...good, ...extra }).join(' | ');
  assert.match(faults({ date: '2026-12-05' }), /weekend/);
  assert.match(faults({ date: '2026-12-25' }), /holiday/);
  assert.match(faults({ en: `Gold fell ${'very '.repeat(25)}much.` }), /words/);
  assert.match(faults({ en: 'Prices fell today.' }), /start with "Gold"/);
  assert.match(faults({ en: 'Gold was steady today.' }), /which way/);
  assert.match(faults({ en: 'Gold fell, so it is a good time to buy.' }), /advice/);
  assert.match(faults({ ar: 'تراجع الذهب مع ارتفاع الدولار بعد بيانات CPI.' }), /Latin/);
  assert.match(faults({ ar: 'تراجع الذهب إلى ٣٦٥٠ دولارًا.' }), /0-9/);
  assert.match(faults({ ar: 'تراجع السعر.' }), /الذهب/);
  assert.match(faults({ source: 'CoinDesk' }), /not one of/);
  assert.match(faults({ url: 'https://www.marketscreener.com/news/x' }), /not on the site of CNBC/);
  assert.match(faults({ url: 'http://www.cnbc.com/x' }), /https/);
  assert.match(lineFaults({ ...good, extra: 1 }).join(), /exactly/);
  assert.match(lineFaults([]).join(), /one JSON object/);
});

test('the published line follows every rule', () => {
  const text = readFileSync(new URL('../app/data/why.json', import.meta.url), 'utf8');
  assert.deepEqual(lineFaults(JSON.parse(text), { text }), []);
});

test('listing pages give the day\'s article links once each', () => {
  const cnbc = '<a href="/2026/12/07/gold-prices-fed.html">x</a><a href="https://www.cnbc.com/2026/12/07/gold-prices-fed.html">y</a><a href="/2026/12/04/old.html">z</a>';
  assert.deepEqual(listingLinks(cnbc, 'cnbc', '2026-12-07'), ['https://www.cnbc.com/2026/12/07/gold-prices-fed.html']);
  const kitco = '<a href="/news/article/2026-12-07/gold-slips-as-dollar-firms">a</a><a href="/news/article/2026-12-06/weekend">b</a>';
  assert.deepEqual(listingLinks(kitco, 'kitco', '2026-12-07'), ['https://www.kitco.com/news/article/2026-12-07/gold-slips-as-dollar-firms']);
});

test('an article is read from its JSON-LD, or from its meta tags', () => {
  const ld = `<script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"NewsArticle","headline":"Gold slips &amp; dollar firms","datePublished":"2026-12-07T19:30:00+0000","description":"Spot gold fell 0.5%.","articleBody":"Gold prices fell on Monday as the dollar rose."}]}</script>`;
  const a = parseArticle(ld, 'https://www.cnbc.com/2026/12/07/x.html');
  assert.equal(a.title, 'Gold slips & dollar firms');
  assert.equal(a.published, '2026-12-07T19:30:00.000Z');
  assert.equal(a.text, 'Gold prices fell on Monday as the dollar rose.');
  const plain = '<meta property="og:title" content="Gold climbs"><meta property="article:published_time" content="2026-12-07T15:00:00Z"><p>Gold climbed on Monday as Treasury yields eased after weaker economic data from the US.</p>';
  const b = parseArticle(plain, 'https://www.cnbc.com/2026/12/07/x.html');
  assert.equal(b.title, 'Gold climbs');
  assert.match(b.text, /Treasury yields eased/);
  assert.equal(aboutGold(b), true);
  const menu = parseArticle('<meta property="og:title" content="Gold climbs"><p>Markets Quotes Gold Silver Platinum Palladium Copper News Mining About Gold climbs By Kitco NewsWire. Gold climbed on Monday as yields eased.</p>', 'https://www.cnbc.com/x');
  assert.match(menu.text, /^By Kitco NewsWire/, 'the menus before the headline are dropped');
  assert.equal(aboutGold({ title: 'Oil rises', url: 'https://x/oil' }), false);
  assert.equal(decode('&#8217;&#x2019;&quot;'), '’’"');
});

test('RSS items give title, link, time and outlet', () => {
  const xml = '<rss><channel><item><title>Gold falls as dollar rises - Reuters</title><link>https://news.google.com/rss/articles/abc</link><pubDate>Mon, 07 Dec 2026 18:02:00 GMT</pubDate><source url="https://www.reuters.com">Reuters</source></item></channel></rss>';
  assert.deepEqual(parseRss(xml), [{ title: 'Gold falls as dollar rises - Reuters', link: 'https://news.google.com/rss/articles/abc', published: '2026-12-07T18:02:00.000Z', source: 'Reuters' }]);
});

test('closePair says whether the saved close before a day is the session just before it', () => {
  const daily = [{ d: '2026-12-10', c: 3692.97 }, { d: '2026-12-11', c: 3720.35 }, { d: '2026-12-15', c: 3702.82 }, { d: '2026-12-16', c: 3658.55 }];
  assert.deepEqual(closePair(daily, '2026-12-16'), { day: '2026-12-16', close: 3658.55, previousDay: '2026-12-15', previous: 3702.82, consecutive: true, live: null, liveAtClose: false });
  // 2026-12-14's close is missing, so Tuesday's close is compared with Friday's
  assert.deepEqual(closePair(daily, '2026-12-15'), { day: '2026-12-15', close: 3702.82, previousDay: '2026-12-11', previous: 3720.35, consecutive: false, live: null, liveAtClose: false });
  // Monday against Friday is consecutive
  assert.equal(closePair(daily, '2026-12-14').consecutive, true);
  assert.equal(closePair(daily, '2026-12-14').close, null);
  // across a holiday (Christmas 2026 is a Friday): Monday 28 against Thursday 24
  assert.equal(closePair([{ d: '2026-12-24', c: 1 }], '2026-12-28').consecutive, true);
  assert.deepEqual(closePair([], '2026-12-16'), { day: '2026-12-16', close: null, previousDay: null, previous: null, consecutive: false, live: null, liveAtClose: false });
});

test('closePair trusts the live price as the close only in the hour after New York closes, between consecutive sessions', () => {
  const daily = [{ d: '2026-12-11', c: 3720.35 }, { d: '2026-12-15', c: 3702.82 }];
  const live = (iso) => ({ usd: 3660, at: iso });
  assert.equal(closePair([{ d: '2026-07-14', c: 4100 }], '2026-07-15', live('2026-07-15T21:20:00Z')).liveAtClose, true, 'summer: New York closed at 21:00 UTC');
  assert.equal(closePair(daily, '2026-12-16', live('2026-12-16T22:06:00Z')).liveAtClose, true, 'winter: New York closed at 22:00 UTC');
  assert.equal(closePair(daily, '2026-12-16', live('2026-12-16T23:01:00Z')).liveAtClose, false, 'trading has started again');
  assert.equal(closePair(daily, '2026-12-16', live('2026-12-16T21:59:00Z')).liveAtClose, false, 'before the close');
  assert.equal(closePair(daily, '2026-12-16', live('2026-12-17T01:49:06Z')).liveAtClose, false, 'next morning');
  // 2026-12-15's file: Friday's close against a price from the next morning
  assert.equal(closePair(daily, '2026-12-15', live('2026-12-16T09:33:05Z')).liveAtClose, false);
  assert.equal(closePair(daily, '2026-12-15', live('2026-12-15T22:10:00Z')).liveAtClose, false, 'not consecutive');
  assert.equal(closePair(daily, '2026-12-16', { usd: null, at: '2026-12-16T22:20:00Z' }).liveAtClose, false);
});

test('2026-12-23, 22:05 UTC: the live price confirms that gold rose, so that night\'s line could have been written', () => {
  const daily = [{ d: '2026-12-22', c: 3599.94 }];
  const pair = closePair(daily, '2026-12-23', { usd: 3625.790039, at: '2026-12-23T22:05:39Z' });
  assert.equal(pair.liveAtClose, true);
  assert.ok(pair.live.usd > pair.previous);
});

test("Kitco's end-of-day report is kept first, however many articles the day has", () => {
  const a = (title, published) => ({ title, published, url: `https://x/${published}` });
  const many = Array.from({ length: 12 }, (_, i) => a(`Gold story ${i}`, `2026-12-17T${String(6 + i).padStart(2, '0')}:00:00.000Z`));
  const pm = a('Gold and silver rebound as dollar slips – Kitco PM Report', '2026-12-17T22:20:00.000Z'), am = a('Gold and silver recover – Kitco AM Report', '2026-12-17T14:13:00.000Z');
  const kept = mostUseful([...many, pm, am]);
  assert.equal(kept.length, 8);
  assert.equal(kept[0], pm);
  assert.equal(kept[1], am);
  assert.equal(kept[2].title, 'Gold story 11', 'then the latest');
});

test('the end-of-day report is waited for until an hour and twenty minutes after the close', () => {
  assert.equal(new Date(reportDue('2026-12-24')).toISOString(), '2026-12-24T23:20:00.000Z');
  assert.equal(new Date(reportDue('2026-07-15')).toISOString(), '2026-07-15T22:20:00.000Z');
});

test('a Kitco page gives the story, not the menus around its icons', () => {
  const url = 'https://www.kitco.com/news/article/2026-12-24/gold-gains';
  const menu = '<header><svg viewBox="0 0 8 8"><path d="M0 0h8v8z"/></svg><div>Buy Gold &amp; Silver Great Deals Cool and Collectible Gold Coins Gold Bars Silver Coins</div></header>';
  const lead = '(Kitco NewsWire) - Spot gold and silver prices are higher in afternoon U.S. trading Thursday.';
  const head = '<meta property="og:title" content="Gold and silver gain"><meta property="og:description" content="(Kitco NewsWire) – Spot gold and silver prices are higher in afternoon">';
  const a = parseArticle(`${head}${menu}<p class="by">By Kitco NewsWire, whose articles are drafted by software and reviewed by editors.</p><p>${lead}</p>`, url);
  assert.equal(a.text, lead);
  assert.equal(a.textMissing, undefined);
  // a <path> outside an <svg>, or a <param>, is not a paragraph either
  assert.equal(parseArticle(`${head}<path d="M0"><div>Menu</div><param name="x"><p>${lead}</p>`, url).text, lead);
  // no story to be found: nothing, and said so, rather than the page's other words
  const none = parseArticle(`${head}<p>Buy Gold &amp; Silver Great Deals Cool and Collectible Gold Coins Gold Bars Silver Coins</p>`, url);
  assert.equal(none.text, '');
  assert.equal(none.textMissing, true);
});
