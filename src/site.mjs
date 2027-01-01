// Szerver nélküli változat: lekérés után kész, statikus oldalt ír a site/ mappába.
//   node src/site.mjs              lekérés és összeállítás
//   node src/site.mjs --no-fetch   csak összeállítás a meglévő adatokból
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { Client } from './http.mjs';
import { DATA, refresh } from './refresh.mjs';
import { absUrl } from './util.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url)), SITE = ROOT + 'site/';
const PER_FILE = 20, MAX_NEW = 60;
// Ezeknél a lista csak egy vagy kis képet ad; a teljes képsor az adatlapon van.
export const LAZY = ['ingatlannet', 'dh', 'gdn', 'hp'];
const HEAD = `<meta name="robots" content="noindex,nofollow">
<link rel="manifest" href="manifest.webmanifest"><link rel="icon" href="icon-512.png"><link rel="apple-touch-icon" href="icon-180.png">
<meta name="apple-mobile-web-app-title" content="Házkereső">`;

/** A házak képsorai húszasával egy fájlba kerülnek, így lapozáskor csak néhány kB töltődik le. */
export function shard(items, photos, per = PER_FILE) {
  const files = [];
  const list = items.map((x, i) => { const p = Math.floor(i / per); (files[p] ??= {})[x.id] = photos[x.id] ?? []; return { ...x, p }; });
  return { list, files };
}
export const page = html => html.replace(/(<title>)/, HEAD + '\n$1');

/** Teljes képsorok az adatlapokról. Egy hirdetést egyszer kérünk le, az eredményt megőrizzük a következő futásokra. */
async function galleries(items, photos, old, log, fetchNew) {
  const keep = {};
  await Promise.all(LAZY.map(async s => {
    const c = new Client(), { gallery } = await import(`./sources/${s}.mjs`); let n = 0, bad = 0;
    for (const x of items.filter(i => i.photoKey.startsWith(s + ':'))) {
      const src = x.sources.find(y => y.key === x.photoKey), base = photos[x.id] ?? [];
      let g = old[x.photoKey];
      if (!g && src && fetchNew && n < MAX_NEW && bad < 3) {
        n++;
        try { g = gallery(await c.html(src.url), x.photoKey.slice(s.length + 1)).filter(u => absUrl(u)); } catch (e) { bad++; log(`képek, ${s}: ${e.message}`); }
      }
      if (!g) continue;
      keep[x.photoKey] = g;
      if (g.length && g.length >= base.length) { photos[x.id] = g.map(u => [u, u]); x.photoCount = g.length; delete x.more; }
    }
    if (n) log(`képsorok, ${s}: ${n} adatlap${bad ? `, ${bad} hiba` : ''}`);
  }));
  return keep;
}

export async function site({ fetchNew = true, log = console.log } = {}) {
  const json = (f, d) => readFile(DATA + f, 'utf8').then(JSON.parse, e => { if (d !== undefined && e.code === 'ENOENT') return d; throw e; });
  const meta = fetchNew ? await refresh(log) : await json('meta.json');
  // Ha egyetlen forrás sem felelt, a korábban közzétett oldal maradjon érintetlen.
  if (!meta.count || !Object.values(meta.sources).some(s => s.ok)) throw new Error('egyik forrás sem adott friss adatot');
  const [items, photos, old] = await Promise.all([json('listings.json'), json('photos.json'), json('galleries.json', {})]);
  const keep = await galleries(items, photos, old, log, fetchNew);
  await writeFile(DATA + 'galleries.json', JSON.stringify(keep));
  const { list, files } = shard(items, photos);
  await rm(SITE, { recursive: true, force: true }); await mkdir(SITE + 'photos', { recursive: true });
  await cp(ROOT + 'public/', SITE, { recursive: true });
  await writeFile(SITE + 'index.html', page(await readFile(ROOT + 'public/index.html', 'utf8')));
  await writeFile(SITE + 'listings.json', JSON.stringify(list));
  await writeFile(SITE + 'meta.json', JSON.stringify({ ...meta, static: true }));
  await writeFile(SITE + '.nojekyll', '');
  await Promise.all(files.map((f, i) => writeFile(`${SITE}photos/${i}.json`, JSON.stringify(f))));
  // A következő futás innen folytatja az ártörténetet és a képsorokat.
  await mkdir(SITE + 'state'); for (const f of ['history.json', 'galleries.json', 'meta.json']) await cp(DATA + f, `${SITE}state/${f}`);
  log(`Kész: site/ (${list.length} ház, ${files.length} képfájl)`);
}
if (process.argv[1] === fileURLToPath(import.meta.url)) await site({ fetchNew: !process.argv.includes('--no-fetch') }).catch(e => { console.error('Hiba:', e.message); process.exit(1); });
