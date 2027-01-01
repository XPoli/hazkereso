// Szerver nélküli változat: lekérés után kész, statikus oldalt ír a site/ mappába.
//   node src/site.mjs              lekérés és összeállítás
//   node src/site.mjs --no-fetch   csak összeállítás a meglévő adatokból
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { Client } from './http.mjs';
import { excerpt, fullText } from './merge.mjs';
import { DATA, refresh } from './refresh.mjs';
import { absUrl } from './util.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url)), SITE = ROOT + 'site/';
const PER_FILE = 20, MAX_NEW = 80, SHORT = 400;
// Ezeknél a lista csak egy vagy kis képet ad; a teljes képsor az adatlapon van.
export const LAZY = ['ingatlannet', 'dh', 'gdn', 'hp'];
// Ezeknél a listában nincs leírás, vagy csak az eleje.
const BODY = ['zenga', 'ingatlannet', 'gdn', 'hp'];
const HEAD = `<meta name="robots" content="noindex,nofollow">
<link rel="manifest" href="manifest.webmanifest"><link rel="icon" href="icon-512.png"><link rel="apple-touch-icon" href="icon-180.png">
<meta name="apple-mobile-web-app-title" content="Házkereső">`;

/** A képsorok és a teljes szövegek húszasával egy fájlba kerülnek, így megnyitáskor csak néhány kB töltődik le. */
export function shard(items, photos, texts = {}, per = PER_FILE) {
  const files = [], textFiles = [];
  const list = items.map((x, i) => { const p = Math.floor(i / per); const t = texts[x.id] ?? '';
    (files[p] ??= {})[x.id] = photos[x.id] ?? []; (textFiles[p] ??= {})[x.id] = t;
    return { ...x, p, long: more(x, t) };
  });
  return { list, files, textFiles };
}
/** Van-e a kártyán láthatónál több szöveg. */
export const more = (x, full) => (full && (x.title || x.text.endsWith('…')) ? true : undefined);
export const page = html => html.replace(/(<title>)/, HEAD + '\n$1');

/**
 * Ami a listákból hiányzik (teljes képsor, leírás), az adatlapról jön. Egy hirdetést egyszer kérünk le,
 * az eredményt megőrizzük a következő futásokra. Futásonként és oldalanként legfeljebb MAX_NEW új adatlap, a legfrissebbekkel
 * kezdve: a Zenga kb. 100 kérés után már nem adja a leírást, a többi a következő futásokra marad.
 */
async function details(items, photos, texts, old, log, fetchNew) {
  const keep = { galleries: {}, texts: {} }, jobs = {};
  const when = x => x.date ?? x.seen ?? '';
  for (const x of [...items].sort((a, b) => when(b).localeCompare(when(a)))) {
    const job = s => src => { const j = (jobs[s] ??= new Map()).get(src.key) ?? { x, src }; jobs[s].set(src.key, j); return j; };
    const ps = x.photoKey.split(':')[0], photo = x.sources.find(y => y.key === x.photoKey);
    if (LAZY.includes(ps) && photo) job(ps)(photo).gallery = true;
    if ((texts[x.id] ?? '').length < SHORT) {
      const src = x.sources.find(y => y.key in old.texts) ?? (photo && BODY.includes(ps) ? photo : x.sources.find(y => BODY.includes(y.s)));
      if (src) job(src.s)(src).body = true;
    }
  }
  await Promise.all(Object.entries(jobs).map(async ([s, list]) => {
    const c = new Client(), m = await import(`./sources/${s}.mjs`); let n = 0, bad = 0, empty = [];
    for (const { x, src, gallery, body } of list.values()) {
      const id = src.key.slice(s.length + 1); let g = old.galleries[src.key], t = old.texts[src.key];
      if (((gallery && !g) || (body && t === undefined)) && fetchNew && n < MAX_NEW && bad < 3 && empty.length < 3) {
        n++;
        try {
          const html = await c.html(m.pageUrl?.(src.url, id) ?? src.url);
          if (gallery) g = m.gallery(html, id).filter(u => absUrl(u));
          if (body) {
            t = fullText(m.body(html));
            // Az üres leírás csak akkor biztos, ha utána más hirdetésé megjön; különben az oldal korlátoz, később újra kérjük.
            if (t) { for (const k of empty) keep.texts[k] = ''; empty = []; } else { empty.push(src.key); t = undefined; }
          }
        } catch (e) {
          // Az időközben levett hirdetés nem hiba, csak a többi maradjon sorra véve.
          if (e.status !== 404 && e.status !== 410) bad++;
          log(`adatlap, ${s}: ${e.message}`);
        }
      }
      if (gallery && g) {
        keep.galleries[src.key] = g;
        if (g.length && g.length >= (photos[x.id] ?? []).length) { photos[x.id] = g.map(u => [u, u]); x.photoCount = g.length; delete x.more; }
      }
      if (body && t !== undefined) {
        keep.texts[src.key] = t = fullText(t);
        if (t.length > (texts[x.id] ?? '').length) { texts[x.id] = t; x.text = excerpt(t); }
      }
    }
    if (n) log(`adatlapok, ${s}: ${n}${bad ? `, ${bad} hiba` : ''}${empty.length > 2 ? ', az oldal nem ad több leírást' : ''}`);
  }));
  return keep;
}

export async function site({ fetchNew = true, log = console.log } = {}) {
  const json = (f, d) => readFile(DATA + f, 'utf8').then(JSON.parse, e => { if (d !== undefined && e.code === 'ENOENT') return d; throw e; });
  const meta = fetchNew ? await refresh(log) : await json('meta.json');
  // Ha egyetlen forrás sem felelt, a korábban közzétett oldal maradjon érintetlen.
  if (!meta.count || !Object.values(meta.sources).some(s => s.ok)) throw new Error('egyik forrás sem adott friss adatot');
  const [items, photos, texts, oldG, oldT] = await Promise.all([json('listings.json'), json('photos.json'), json('texts.json'), json('galleries.json', {}), json('bodies.json', {})]);
  const keep = await details(items, photos, texts, { galleries: oldG, texts: oldT }, log, fetchNew);
  await writeFile(DATA + 'galleries.json', JSON.stringify(keep.galleries)); await writeFile(DATA + 'bodies.json', JSON.stringify(keep.texts));
  const { list, files, textFiles } = shard(items, photos, texts);
  await rm(SITE, { recursive: true, force: true }); await mkdir(SITE + 'photos', { recursive: true }); await mkdir(SITE + 'texts');
  await cp(ROOT + 'public/', SITE, { recursive: true });
  await writeFile(SITE + 'index.html', page(await readFile(ROOT + 'public/index.html', 'utf8')));
  await writeFile(SITE + 'listings.json', JSON.stringify(list));
  await writeFile(SITE + 'meta.json', JSON.stringify({ ...meta, static: true }));
  await writeFile(SITE + '.nojekyll', '');
  await Promise.all(files.map((f, i) => writeFile(`${SITE}photos/${i}.json`, JSON.stringify(f))));
  await Promise.all(textFiles.map((f, i) => writeFile(`${SITE}texts/${i}.json`, JSON.stringify(f))));
  // A következő futás innen folytatja az ártörténetet és a képsorokat.
  await mkdir(SITE + 'state'); for (const f of ['history.json', 'galleries.json', 'bodies.json', 'meta.json']) await cp(DATA + f, `${SITE}state/${f}`);
  log(`Kész: site/ (${list.length} ház, ${files.length} képfájl, ${list.filter(x => texts[x.id]).length} leírás)`);
}
if (process.argv[1] === fileURLToPath(import.meta.url)) await site({ fetchNew: !process.argv.includes('--no-fetch') }).catch(e => { console.error('Hiba:', e.message); process.exit(1); });
