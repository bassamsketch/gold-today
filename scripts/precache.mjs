// Run before every release (and after adding or removing files): rewrites the PRECACHE list in app/sw.js from the
// files in app/, and sets VERSION to the fingerprint of those files. The page and its code are served only from the
// cache named by VERSION, so a release under an old VERSION would never reach a phone; a test compares the two.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const app = fileURLToPath(new URL('../app/', import.meta.url));
const walk = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
const under = (dir, folders) => folders.flatMap((d) => walk(join(dir, d))).map((f) => relative(dir, f).split(sep).join('/'));
const TEXT = /\.(html|js|css|json|webmanifest|svg)$/;

/**
 * 'gold-today-' and 12 hex digits: the fingerprint of the page, its code, styles, fonts, photos and icons. The
 * data files are left out: they change every day without a release, and the worker fetches them from the network.
 */
export function releaseVersion(dir = app) {
  const hash = createHash('sha256');
  for (const p of ['index.html', 'manifest.webmanifest', ...under(dir, ['css', 'js', 'fonts', 'img', 'icons'])].sort()) {
    const raw = readFileSync(join(dir, p));
    // text is read with Unix line ends, so a Windows checkout gives the same fingerprint
    hash.update(p).update('\0').update(TEXT.test(p) ? raw.toString('utf8').replace(/\r\n/g, '\n') : raw).update('\0');
  }
  return `gold-today-${hash.digest('hex').slice(0, 12)}`;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const files = under(app, ['css', 'js', 'fonts', 'img', 'icons', 'data'])
    // phones show the 1200 photos; the small set loads only when asked for (QA35), and the picture for links never
    .filter((f) => !/-600\.webp$|^img\/preview\.jpg$/.test(f))
    .sort();
  const list = ['./', 'index.html', 'manifest.webmanifest', ...files].map((f) => `  '${f}',`).join('\n');
  const sw = join(app, 'sw.js');
  const version = releaseVersion();
  writeFileSync(sw, readFileSync(sw, 'utf8')
    .replace(/const PRECACHE = \[[\s\S]*?\];/, `const PRECACHE = [\n${list}\n];`)
    .replace(/const VERSION = '[^']*';/, `const VERSION = '${version}';`));
  console.log(`precache: ${files.length + 3} entries, version ${version}`);
}
