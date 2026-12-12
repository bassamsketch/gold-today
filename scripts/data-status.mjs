// Report each optional feed independently. An ageing file should not block publication of a fresh price.
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

export function statusOf(date, now = Date.now()) {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date))) return 'missing date';
  const today = new Date(now + 4 * 3600e3).toISOString().slice(0, 10);
  const age = (Date.parse(today) - Date.parse(date)) / 864e5;
  // Allow the weekend and a holiday, while surfacing a feed that stopped updating.
  return age < 0 ? 'future date' : age > 3 ? 'update overdue' : 'ok';
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const name of ['rates', 'shoprates', 'news', 'why']) {
    const path = `app/data/${name}.json`;
    const file = await readFile(path, 'utf8').then(JSON.parse).catch(() => null);
    const date = file?.asOf ?? file?.date ?? file?.lines?.at(-1)?.date;
    const status = statusOf(date);
    const label = status === 'ok' ? '' : `::warning file=${path}::`;
    const display = status === 'missing date' ? 'unavailable' : date;
    console.log(`${label}${name} · ${display} · ${status}`);
  }
}
