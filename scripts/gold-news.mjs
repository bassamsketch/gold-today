// The daily news line's helpers (design 7.11, N11), for the scheduled Claude routine that writes app/data/why.json
// and for the GitHub Action that gathers the day's gold articles for it (owner, 2026-12-08).
//
// Why the Action exists: the routine runs in a cloud sandbox whose network may block news sites (on 2026-12-07 it
// could not resolve www.cnbc.com, and no line was written). GitHub's own machines can read CNBC and Kitco, so the
// Action "Gold news sources" fetches the day's articles there and pushes them to the branch news-feed, where the
// routine reads them with plain git. The routine starts the Action itself (workflow_dispatch starts at once,
// unlike GitHub's late schedules). See docs/news-routine.md for the routine's steps.
//
// Pure functions first (tested in tests/gold-news.test.js), then the fetchers, then the command line:
//   node scripts/gold-news.mjs day                 the trading day the routine should cover, or why it should stop
//   node scripts/gold-news.mjs fetch <day> <out>   (GitHub Action) write the day's articles to <out>
//   node scripts/gold-news.mjs sources <day> ...    (routine) start the Action, wait for its file, print it
//   node scripts/gold-news.mjs check [<day>]       check app/data/why.json against every rule; exits 1 on a fault
import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
import { lineDirection } from '../app/js/news.js';
import { easter, isHoliday as marketClosed, closeTime } from '../app/js/time.js';

const DAY_MS = 864e5;
const ymd = (t) => new Date(t).toISOString().slice(0, 10);

// ---------------------------------------------------------------------------------------------------- trading days

const weekday = (day) => { const w = new Date(`${day}T00:00:00Z`).getUTCDay(); return w !== 0 && w !== 6; };

/**
 * The last weekday whose close has passed by `now` (a holiday too: the routine then says so and stops). Gold's day
 * ends when New York closes: 21:00 UTC in summer, 22:00 UTC in winter (design D7).
 */
export function sessionDay(now) {
  let day = ymd(+now);
  while (!weekday(day) || closeTime(day) > +now) day = ymd(Date.parse(`${day}T00:00:00Z`) - DAY_MS);
  return day;
}

/** The trading days before `day`, newest first, going back `count` of them (holidays skipped). */
export function daysBefore(day, count) {
  const out = [];
  for (let t = Date.parse(`${day}T00:00:00Z`) - DAY_MS; out.length < count; t -= DAY_MS) {
    const d = ymd(t);
    if (weekday(d) && !marketClosed(d)) out.push(d);
  }
  return out;
}

/**
 * What the routine should do at `now`: { day, action } where action is 'write' (the day has no line yet),
 * 'done' (why.json already holds that day's line), or 'closed' (the market was shut that day). `missed` lists the
 * trading days of the past week before `day` that have no line in why.json or the archive, oldest first.
 */
export function plan(now, why, archive) {
  const day = sessionDay(now);
  const have = new Set([why?.date, ...(Array.isArray(archive?.lines) ? archive.lines.map((x) => x.date) : [])]);
  const missed = daysBefore(day, 5).filter((d) => !have.has(d) && d > (newest(have) ?? '')).reverse();
  const action = marketClosed(day) ? 'closed' : why?.date === day ? 'done' : 'write';
  return { day, action, missed: action === 'write' ? missed : [] };
}
export { easter, marketClosed };
const newest = (set) => [...set].filter(Boolean).sort().at(-1) ?? null;

// ------------------------------------------------------------------------------------------------- the line's rules

/** The outlets a line may cite, and the hosts each one's links may be on. */
export const OUTLETS = {
  'CNBC': ['cnbc.com'],
  'Reuters': ['reuters.com'],
  'Bloomberg': ['bloomberg.com'],
  'Financial Times': ['ft.com'],
  'The Wall Street Journal': ['wsj.com'],
  'Wall Street Journal': ['wsj.com'],
  'AP': ['apnews.com'],
  'Associated Press': ['apnews.com'],
  'Kitco News': ['kitco.com'],
  'Kitco': ['kitco.com'],
};
const FIELDS = ['date', 'ar', 'en', 'source', 'url'];
const MAX_WORDS = 22;
const words = (s) => s.trim().split(/\s+/).filter(Boolean).length;
const hostOf = (url) => { try { return new URL(url).hostname.toLowerCase(); } catch { return null; } };
const onHost = (host, base) => host === base || host.endsWith(`.${base}`);

// a few words that would make the line advice or a forecast, which the app never gives (N11)
const ADVICE_EN = /\b(should|buy now|sell now|good time|bad time|recommend|will (rise|fall|climb|drop)|expected to (rise|fall)|forecast)\b/i;
const ADVICE_AR = /(ينبغي|يجب|ننصح|نصيحة|وقت مناسب|الوقت المناسب|اشترِ|بِع |سيرتفع|سينخفض|سيتراجع)/;

/**
 * Every fault of a news line, as plain sentences; an empty list when it may be published. `day` (optional) is the
 * date it must carry. `text` (optional) is the file as written, to check its layout too.
 */
export function lineFaults(w, { day = null, text = null } = {}) {
  const f = [];
  if (!w || typeof w !== 'object' || Array.isArray(w)) return ['the file must hold one JSON object'];
  const keys = Object.keys(w);
  if (keys.join() !== FIELDS.join()) f.push(`the fields must be exactly ${FIELDS.join(', ')}, in that order (found ${keys.join(', ')})`);
  for (const k of FIELDS) if (typeof w[k] !== 'string' || !w[k].trim()) f.push(`${k} must be text`);
  if (f.length) return f;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(w.date) || ymd(Date.parse(`${w.date}T00:00:00Z`) || 0) !== w.date) f.push(`date ${w.date} is not a real YYYY-MM-DD date`);
  else {
    if (!weekday(w.date)) f.push(`date ${w.date} is a weekend: there was no session`);
    if (marketClosed(w.date)) f.push(`date ${w.date} is a market holiday`);
  }
  if (day && w.date !== day) f.push(`date is ${w.date}, but the line is for ${day}`);
  // English
  if (words(w.en) > MAX_WORDS) f.push(`the English sentence has ${words(w.en)} words; at most ${MAX_WORDS}`);
  if (!/^gold\b/i.test(w.en.trim())) f.push('the English sentence must start with "Gold"');
  if (!lineDirection(w.en)) f.push('the English sentence must say which way gold moved (rose, fell, ...)');
  if (/[؀-ۿ]/.test(w.en)) f.push('the English sentence has Arabic letters');
  if (ADVICE_EN.test(w.en)) f.push('the English sentence reads as advice or a forecast');
  // Arabic
  if (words(w.ar) > MAX_WORDS) f.push(`the Arabic sentence has ${words(w.ar)} words; at most ${MAX_WORDS}`);
  if (!/[؀-ۿ]/.test(w.ar)) f.push('the Arabic sentence has no Arabic letters');
  if (/[A-Za-z]/.test(w.ar)) f.push('the Arabic sentence has Latin letters; it must have no English words');
  if (/[٠-٩۰-۹]/.test(w.ar)) f.push('the Arabic sentence must use the digits 0-9, not ٠-٩');
  if (!w.ar.includes('الذهب')) f.push('the Arabic sentence must name gold (الذهب)');
  if (/(أنتَ|أنتِ|أنت |لكَ|لكِ)/.test(w.ar)) f.push('the Arabic sentence addresses the reader; use neutral forms');
  if (ADVICE_AR.test(w.ar)) f.push('the Arabic sentence reads as advice or a forecast');
  for (const [lang, s] of [['English', w.en], ['Arabic', w.ar]]) if (/\n/.test(s)) f.push(`the ${lang} sentence must be one line`);
  // source and link
  const hosts = OUTLETS[w.source];
  const host = hostOf(w.url);
  if (!hosts) f.push(`source "${w.source}" is not one of ${Object.keys(OUTLETS).join(', ')}`);
  if (!w.url.startsWith('https://') || !host) f.push('url must be an https link');
  else if (hosts && !hosts.some((b) => onHost(host, b))) f.push(`url is on ${host}, not on the site of ${w.source} (${hosts.join(' or ')})`);
  // layout of the file as written
  if (text !== null) {
    if (text.charCodeAt(0) === 0xfeff) f.push('the file must not start with a byte-order mark');
    if (text !== `${JSON.stringify(w, null, 2)}\n`) f.push('the file must be the object with two-space indentation and one final newline');
  }
  return f;
}

// -------------------------------------------------------------------------------------------------- page extraction

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', mdash: '—', ndash: '–', hellip: '…' };
export function decode(s) {
  return String(s ?? '')
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTITIES[n.toLowerCase()] ?? m);
}
const clean = (s) => decode(String(s ?? '').replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();

/** Links to one day's articles in a listing page: CNBC carries the date as /YYYY/MM/DD/, Kitco as /YYYY-MM-DD/. */
export function listingLinks(html, site, day) {
  const [y, m, d] = day.split('-');
  const re = site === 'cnbc'
    ? new RegExp(`(?:https://www\\.cnbc\\.com)?/${y}/${m}/${d}/[a-z0-9-]+\\.html`, 'g')
    : new RegExp(`(?:https://www\\.kitco\\.com)?/news/article/${day}/[a-z0-9-]+`, 'g');
  const base = site === 'cnbc' ? 'https://www.cnbc.com' : 'https://www.kitco.com';
  const out = [];
  for (const m0 of String(html).match(re) ?? []) {
    const url = m0.startsWith('http') ? m0 : base + m0;
    if (!out.includes(url)) out.push(url);
  }
  return out;
}

/** Every JSON-LD object of a page, flattened out of arrays and @graph lists. */
function jsonLd(html) {
  const out = [];
  const walk = (x) => {
    if (Array.isArray(x)) x.forEach(walk);
    else if (x && typeof x === 'object') { out.push(x); if (x['@graph']) walk(x['@graph']); }
  };
  for (const m of String(html).matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try { walk(JSON.parse(m[1].trim())); } catch { /* a broken block is skipped */ }
  }
  return out;
}

function meta(html, name) {
  const re = new RegExp(`<meta[^>]+(?:property|name|itemprop)=["']${name}["'][^>]*>`, 'i');
  const tag = String(html).match(re)?.[0];
  return tag ? decode(tag.match(/content=["']([^"']*)["']/i)?.[1] ?? '') : '';
}

/** An article's headline, publication time, summary and opening text, from its JSON-LD or its meta tags. */
export function parseArticle(html, url, maxText = 3000) {
  const ld = jsonLd(html).find((x) => /Article|NewsArticle|ReportageNewsArticle/.test([].concat(x['@type'] ?? []).join(' ')) && (x.headline || x.datePublished));
  const title = clean(ld?.headline || meta(html, 'og:title') || html.match(/<title>([\s\S]*?)<\/title>/i)?.[1]);
  const published = ld?.datePublished || meta(html, 'article:published_time') || meta(html, 'datePublished') || null;
  const description = clean(ld?.description || meta(html, 'og:description') || meta(html, 'description'));
  let text = clean(ld?.articleBody);
  if (!text) {
    // scripts, styles, icons and menus are dropped first; and "<p" must end there, or an icon's <path> opens a
    // "paragraph" that runs through the whole menu to the first real </p> (2026-12-24: every Kitco text was menu)
    const page = String(html).replace(/<!--[\s\S]*?-->/g, ' ').replace(/<(script|style|svg|noscript|nav)(?=[\s/>])(?:[^>]*\/>|[\s\S]*?<\/\1\s*>)/gi, ' ');
    const paras = [...page.matchAll(/<p(?=[\s/>])[^>]*>([\s\S]*?)<\/p>/gi)].map((m) => clean(m[1])).filter((p) => p.length > 60);
    text = paras.join(' ');
  }
  if (onHost(hostOf(url) ?? '', 'kitco.com')) text = fromStory(text, description);
  else {
    // some sites' text starts with the page's menus: the story begins after its own headline
    const at = title ? text.indexOf(title) : -1;
    if (at > 0) text = text.slice(at + title.length).trim();
  }
  return { url, title, published: published ? new Date(published).toISOString() : null, description, text: text.slice(0, maxText), ...(text ? {} : { textMissing: true }) };
}

/**
 * A Kitco story from its first words on: its dateline, "(Kitco News) -", or the opening of its summary, whichever
 * comes first. Empty when neither is there: whatever was read is then not known to be the story.
 */
function fromStory(text, description) {
  const plain = (s) => s.replace(/[–—]/g, '-');
  const hay = plain(text), lead = plain(description).slice(0, 50);
  const found = [hay.search(/\(Kitco News(?:Wire)?\) ?-/i), lead.length >= 30 ? hay.indexOf(lead) : -1].filter((i) => i >= 0);
  return found.length ? text.slice(Math.min(...found)) : '';
}

/** Items of an RSS feed: title, link, pubDate (ISO) and source name. */
export function parseRss(xml) {
  return [...String(xml).matchAll(/<item>([\s\S]*?)<\/item>/gi)].map((m) => {
    const it = m[1];
    const get = (tag) => clean(it.match(new RegExp(`<${tag}[^>]*>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?</${tag}>`, 'i'))?.[1]);
    const pub = Date.parse(get('pubDate'));
    return { title: get('title'), link: get('link'), published: Number.isFinite(pub) ? new Date(pub).toISOString() : null, source: get('source') };
  });
}

/**
 * Whether an article is about gold's price (not, say, a gold-mining company's deal). Kitco's end-of-day report is some
 * days headed "Precious metals ...": it counts when its text is about gold (2026-12-23: it was skipped, and no line
 * was written).
 */
export const aboutGold = (a) => /\bgold\b/i.test(`${a.title} ${a.url}`)
  || (/\bprecious[ -]metals\b/i.test(`${a.title} ${a.url}`) && /\bgold\b/i.test(`${a.description ?? ''} ${a.text ?? ''}`));

// ------------------------------------------------------------------------------------------------------- fetching

const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

async function get(url, tries = 3) {
  let err;
  for (let i = 1; i <= tries; i++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA, 'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8', 'Accept-Language': 'en-US,en;q=0.9' }, redirect: 'follow', signal: AbortSignal.timeout(25000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.text();
    } catch (e) {
      err = e;
      if (i < tries) await sleep(3000 * i);
    }
  }
  throw new Error(`${url}: ${err?.message ?? err}`);
}

const PM = /\bPM Report\b/i, AM = /\bAM Report\b/i;
/**
 * The articles the routine needs most, first: Kitco's end-of-day report, its morning report, then the latest ones.
 * The gathering used to stop at the first eight it opened, and on 2026-12-17 the end-of-day report was not among them.
 */
export function mostUseful(articles, max = 8) {
  const rank = (a) => (PM.test(a.title) ? 0 : AM.test(a.title) ? 1 : 2);
  return [...articles].sort((a, b) => rank(a) - rank(b) || (Date.parse(b.published ?? 0) || 0) - (Date.parse(a.published ?? 0) || 0)).slice(0, max);
}

/** One site's articles of `day` about gold, opened one by one; the most useful `max` are kept. */
async function siteArticles(site, listing, day, outlet, max = 8) {
  const links = listingLinks(await get(listing), site, day).slice(0, 25);
  const out = [], skipped = [];
  for (const url of links) {
    try {
      const a = parseArticle(await get(url, 2), url);
      if (aboutGold(a)) out.push({ source: outlet, ...a });
      else skipped.push(`${url}: not about gold (${a.title || 'no title'})`);
    } catch (e) { skipped.push(`${url}: ${e.message}`); }
  }
  return { links: links.length, articles: mostUseful(out, max), skipped };
}

const GOOGLE_OUTLETS = ['Reuters', 'Bloomberg', 'CNBC', 'Kitco NEWS', 'Kitco News', 'Financial Times', 'The Wall Street Journal', 'WSJ', 'Associated Press', 'AP News'];

/** Headlines about gold from the mainstream outlets, published on `day` (UTC), from Google News' feed. */
async function googleHeadlines(day) {
  const q = encodeURIComponent('gold price when:2d');
  const items = parseRss(await get(`https://news.google.com/rss/search?q=${q}&hl=en-US&gl=US&ceid=US:en`));
  return items.filter((x) => x.published?.startsWith(day) && GOOGLE_OUTLETS.some((o) => x.source.toLowerCase() === o.toLowerCase()) && /\bgold\b/i.test(x.title));
}

/** When Kitco's end-of-day report is surely out: an hour and twenty minutes after the close. */
export const reportDue = (day) => closeTime(day) + 80 * 60e3;

/** Everything the routine needs for `day`, gathered on GitHub's machines. Never throws: each source reports its own error. */
export async function gather(day, { history = null, live = null } = {}) {
  const feed = { day, fetchedAt: new Date().toISOString(), sources: {}, articles: [], headlines: [] };
  for (const [key, site, listing, outlet] of [
    ['cnbc', 'cnbc', 'https://www.cnbc.com/gold/', 'CNBC'],
    ['kitco', 'kitco', 'https://www.kitco.com/news/', 'Kitco News'],
    ['kitco-gold', 'kitco', 'https://www.kitco.com/news/category/commodities/gold', 'Kitco News'],
  ]) {
    try {
      const r = await siteArticles(site, listing, day, outlet);
      const fresh = r.articles.filter((a) => !feed.articles.some((b) => b.url === a.url));
      feed.articles.push(...fresh);
      feed.sources[key] = { ok: true, links: r.links, articles: fresh.length, ...(r.skipped.length ? { skipped: r.skipped } : {}) };
    } catch (e) { feed.sources[key] = { ok: false, error: e.message }; }
  }
  try {
    feed.headlines = await googleHeadlines(day);
    feed.sources.google = { ok: true, headlines: feed.headlines.length };
  } catch (e) { feed.sources.google = { ok: false, error: e.message }; }
  // whether Kitco's end-of-day report is here yet: it covers the whole session, and comes out between 21:50 and 23:15 UTC
  feed.pmReport = feed.articles.some((a) => PM.test(a.title));
  // the day's close and the one before it, so the routine can check the direction without the price service
  if (history) feed.close = closePair(history.daily ?? [], day, live);
  return feed;
}

/**
 * The close of `day`, the saved close before it, and the live price the workflow saw. `consecutive` is false when
 * that earlier close is not the session just before `day` (its close is missing from history.json, as 2026-12-14's
 * was): the two closes then span more than one session and do not show the day's own move. `liveAtClose` is true
 * only when the live price was read in the hour after New York closed that day, when it stands still, and
 * `consecutive` holds: it then stands in for a missing close. A price read later has moved on (2026-12-15's file held
 * one from the next morning, which made a day gold rose read as a fall).
 */
export function closePair(daily, day, live = null) {
  const close = daily.find((x) => x.d === day)?.c ?? null;
  const before = daily.filter((x) => x.d < day).at(-1) ?? null;
  const previousDay = before?.d ?? null;
  const consecutive = previousDay !== null && previousDay === daysBefore(day, 1)[0];
  const at = Date.parse(live?.at ?? ''), shut = closeTime(day);
  const liveAtClose = consecutive && Number.isFinite(live?.usd) && at >= shut && at < shut + 3600e3;
  return { day, close, previousDay, previous: before?.c ?? null, consecutive, live, liveAtClose };
}

// --------------------------------------------------------------------------------------------------- command line

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [cmd, a1, a2] = process.argv.slice(2);
  const read = (rel) => { try { return JSON.parse(readFileSync(new URL(rel, import.meta.url), 'utf8')); } catch { return null; } };
  if (cmd === 'day') {
    console.log(JSON.stringify(plan(new Date(), read('../app/data/why.json'), read('../app/data/news.json'))));
  } else if (cmd === 'fetch') {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(a1 ?? '') || !a2) { console.error('usage: gold-news.mjs fetch YYYY-MM-DD <out.json>'); process.exit(2); }
    let live = null;
    try {
      const res = await fetch('https://api.gold-api.com/price/XAU', { signal: AbortSignal.timeout(15000) });
      const j = await res.json();
      if (Number.isFinite(j?.price)) live = { usd: j.price, at: j.updatedAt ?? new Date().toISOString() };
    } catch { /* the live price is only a hint */ }
    const feed = await gather(a1, { history: read('../app/data/history.json'), live });
    writeFileSync(a2, `${JSON.stringify(feed, null, 2)}\n`);
    console.log(`${feed.articles.length} articles and ${feed.headlines.length} headlines for ${a1}`);
    for (const [k, v] of Object.entries(feed.sources)) console.log(`  ${k}: ${v.ok ? 'ok' : `failed (${v.error})`}`);
    for (const x of feed.articles) console.log(`  ${x.source} ${x.published} ${x.title}${x.textMissing ? ' (no article text found)' : ''}`);
  } else if (cmd === 'sources') {
    // (the routine) start the Action for the days given, wait for its file on the branch news-feed, and print it
    const days = process.argv.slice(3);
    if (!days.length || !days.every((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))) { console.error('usage: gold-news.mjs sources YYYY-MM-DD [...]'); process.exit(2); }
    const repo = process.env.GOLD_REPO || 'bassamsketch/gold-today';
    const sh = (bin, args) => spawnSync(bin, args, { encoding: 'utf8', cwd: new URL('..', import.meta.url).pathname });
    const started = Date.now();
    const start = (file, ...fields) => sh('gh', ['api', '-X', 'POST', `repos/${repo}/actions/workflows/${file}/dispatches`, '-f', 'ref=main', ...fields]);
    // In the hour after New York closes, the closing price can be read from the live feed: start that job too, as
    // GitHub's own schedule runs hours late. At other times it fills any close that is still missing.
    if (start('daily-close.yml').status !== 0) console.error('could not start the daily close job; GitHub runs it later on its own');
    const go = start('gold-news-sources.yml', '-f', `inputs[days]=${days.join(' ')}`);
    if (go.status !== 0) console.error(`could not start the workflow (${(go.stderr || go.stdout).trim()}); waiting for a file from an earlier run`);
    const fresh = {};
    for (let waited = 0; waited < 540e3 && days.some((d) => !fresh[d]); waited += 15e3) {
      await sleep(waited ? 15e3 : 20e3);
      if (sh('git', ['fetch', '-q', 'origin', 'news-feed']).status !== 0) continue;
      for (const d of days) {
        const r = sh('git', ['show', `FETCH_HEAD:days/${d}.json`]);
        if (r.status !== 0) continue;
        try {
          const j = JSON.parse(r.stdout);
          // a file from before this run counts only when the run could not be started
          if (go.status !== 0 || Date.parse(j.fetchedAt) >= started - 60e3) fresh[d] = j;
        } catch { /* half-written: try again */ }
      }
    }
    for (const d of days) {
      if (!fresh[d]) { console.log(`${d}: no gathered articles (the workflow did not finish in 9 minutes, or could not be started)`); continue; }
      console.log(JSON.stringify(fresh[d], null, 2));
      if (!fresh[d].pmReport && Date.now() < reportDue(d)) console.log(`${d}: Kitco's end-of-day report is not out yet. Wait ten minutes and run this command again, until it is here or it is past ${new Date(reportDue(d)).toISOString().slice(11, 16)} UTC.`);
    }
    if (days.some((d) => !fresh[d])) process.exit(1);
  } else if (cmd === 'check') {
    const file = new URL('../app/data/why.json', import.meta.url);
    let text, w;
    try { text = readFileSync(file, 'utf8'); w = JSON.parse(text); } catch (e) { console.error(`app/data/why.json cannot be read: ${e.message}`); process.exit(1); }
    const faults = lineFaults(w, { day: a1 ?? null, text });
    if (faults.length) { for (const x of faults) console.error(`- ${x}`); process.exit(1); }
    console.log(`app/data/why.json is ready (${w.date}, ${w.source})`);
  } else {
    console.error('usage: gold-news.mjs day | fetch <day> <out.json> | sources <day> ... | check [<day>]');
    process.exit(2);
  }
}
