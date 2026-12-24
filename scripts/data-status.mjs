// Says how old each data file is. In the daily job it only warns: an ageing file must not hold back a fresh price.
// The workflow "Data check" runs it once a day with --alarm: it then fails when a feed has stopped, so GitHub e-mails
// the owner. Until 24 December 2026 nobody was told when the news, the forecasts or the shop rates stopped arriving.
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { muscatDate, daysMissed } from '../app/js/history.js';

const DAY = 864e5;
const YMD = /^\d{4}-\d{2}-\d{2}$/;
const real = (d) => typeof d === 'string' && YMD.test(d) && Number.isFinite(Date.parse(d));

export function statusOf(date, now = Date.now()) {
  if (!real(date)) return 'missing date';
  const age = (Date.parse(muscatDate(now)) - Date.parse(date)) / DAY;
  // Allow the weekend and a holiday, while surfacing a feed that stopped updating.
  return age < 0 ? 'future date' : age > 3 ? 'update overdue' : 'ok';
}

// How long each feed may stand still before the owner is told. Shop and exchange rates: days. News: trading days
// without a line. Forecasts: days, as their job runs on the 1st of each month.
const LIMITS = { rates: 5, shoprates: 5, news: 3, forecasts: 40 };
const WHAT = {
  rates: 'The euro and pound rates have',
  shoprates: "The Oman shops' gram rates have",
  news: 'The daily news line has',
  forecasts: 'The bank forecasts have',
};

/** One plain sentence for each feed that has stopped, given each feed's latest date; [] when all is well. */
export function alarms(dates, now = Date.now()) {
  const today = muscatDate(now);
  return Object.entries(LIMITS).flatMap(([name, limit]) => {
    const date = dates[name];
    if (!real(date)) return [`${WHAT[name]} no usable date: app/data/${name}.json cannot be read.`];
    const age = name === 'news' ? daysMissed(date, today) : (Date.parse(today) - Date.parse(date)) / DAY;
    return age > limit ? [`${WHAT[name]} not been updated since ${date}.`] : [];
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dates = {};
  for (const name of ['rates', 'shoprates', 'news', 'why', 'forecasts']) {
    const path = `app/data/${name}.json`;
    const file = await readFile(path, 'utf8').then(JSON.parse).catch(() => null);
    dates[name] = file?.asOf ?? file?.date ?? file?.lines?.at(-1)?.date;
  }
  if (process.argv.includes('--alarm')) {
    const stopped = alarms(dates);
    for (const line of stopped) console.log(`::error title=Gold Today::${line}`);
    if (!stopped.length) console.log('every feed is up to date');
    process.exit(stopped.length ? 1 : 0);
  }
  for (const [name, date] of Object.entries(dates)) {
    if (name === 'forecasts') continue; // refreshed once a month: its own limit is in --alarm
    const status = statusOf(date);
    console.log(`${status === 'ok' ? '' : `::warning file=app/data/${name}.json::`}${name} · ${status === 'missing date' ? 'unavailable' : date} · ${status}`);
  }
}
