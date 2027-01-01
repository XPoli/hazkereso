// Az ingatlan.com értesítő leveleiből (Hirdetésfigyelő, Árfigyelő) frissíti a src/sources/ingatlancom.json fájlt.
// Használat: node tools/ertesitok.mjs [--since ÉÉÉÉ-HH-NN] [--dry] <JSON- vagy JSONL-fájl a levelekkel>…
// A levelekből csak a ház adatai, a kép címe és a hirdetés száma kerül át; név, e-mail-cím és követőkódos link soha.
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { TOWN_BY_SLUG } from '../src/config.mjs';
import { slug, text } from '../src/util.mjs';

const FEED = new URL('../src/sources/ingatlancom.json', import.meta.url);
const IMG = /^https:\/\/ip\.ingatlancdn\.com\/resize\/(?:office|magan)\/(\d+)x\d+\/[0-9a-f]{64}\/[\w=+-]+$/;
const SENDERS = ['ujhirdetesek@ingatlan.com', 'arfigyelo@ingatlan.com'];

/** A levelek bármilyen mélyen lehetnek a fájlban, akár szövegként beágyazott JSON-ban is. */
export function collect(src) {
  const mails = new Map();
  const walk = o => {
    if (typeof o === 'string') { if (/^\s*[{[]/.test(o) && o.includes('ingatlan.com')) try { walk(JSON.parse(o)); } catch { /* nem JSON */ } return; }
    if (!o || typeof o !== 'object') return;
    if (o.id && o.date && o.htmlBody && SENDERS.includes(o.sender)) mails.set(o.id, { date: o.date, sender: o.sender, html: o.htmlBody });
    else for (const v of Object.values(o)) walk(v);
  };
  try { walk(JSON.parse(src)); } catch { for (const l of src.split('\n')) if (l.includes('ingatlan.com')) try { walk(JSON.parse(l)); } catch { /* csonka sor */ } }
  return [...mails.values()].sort((a, b) => a.date.localeCompare(b.date));
}
const n = s => +String(s).replace(/\s/g, '').replace(',', '.');
const rooms = s => s.split('+').reduce((a, x) => a + (parseInt(x) || 0), 0) || undefined;
export function parseMail({ date, sender, html }) {
  const day = new Date(date).toLocaleDateString('sv-SE', { timeZone: 'Europe/Budapest' }), price = sender.startsWith('arfigyelo'), ads = new Map(), ids = new Set();
  // A hirdetés linkjéből csak a szám marad, a képből a cím; a cellák határát ¦ jelzi, a félkövér számjegyek egybeíródnak.
  const t = text(html.replace(/<\/?(?:b|strong)\b[^>]*>/g, '').replace(/<\/(?:a|td|tr|p|div)>/g, ' ¦ ')
    .replace(/<a\b[^>]*href="https:\/\/ingatlan\.com\/(\d+)(?:\?[^"]*)?"[^>]*>/g, (_, id) => { ids.add(id); return ` §${id}§ `; })
    .replace(/<img\b[^>]*src="(https:\/\/ip\.ingatlancdn\.com\/[^"]+)"[^>]*>/g, ' ¤$1¤ '));
  for (const b of t.split(/(?=§\d+§ ¤)/)) {
    const c = b.split('¦').map(x => x.trim()).filter(Boolean), pick = re => c.map(x => x.match(re)?.[1]).filter(Boolean);
    const id = b.match(/^§(\d+)§/)?.[1], at = pick(/megye, (.+)$/)[0]?.match(/^([^(,]+?)(?: \(([^)]+)\))?(?:, (.+))?$/), town = at && TOWN_BY_SLUG.get(slug(at[1]))?.name;
    const p = price ? c.findIndex(x => x.startsWith('Új ár')) : 0, sum = c.findIndex((x, i) => i >= p && p >= 0 && /[\d,.]+ M Ft$/.test(x));
    const now = c[sum]?.match(/([\d ,.]+) M Ft$/)?.[1], m2 = pick(/^(\d[\d ]*) m²$/).map(n), r = pick(/^(\d+(?: \+ \d+(?: fél)?)?)(?: szoba)?$/)[0];
    if (!id || !town || !now || !m2.length) continue;
    const type = price ? '' : c[sum + 1] ?? '', img = b.match(/¤([^¤]+)¤/)?.[1].trim();
    ads.set(id, { id: +id, ...(!price && { first: day }), last: day, price: n(now), area: m2[0], ...(!price && m2[1] && { plot: m2[1] }), rooms: r && rooms(r), type, town,
      ...(at[2] && { district: at[2] }), ...(at[3] && { street: at[3] }), ...(IMG.test(img ?? '') && { img }) });
  }
  return { ads: [...ads.values()], missed: [...ids].filter(i => !ads.has(i)) };
}
const width = u => +(u?.match(IMG)?.[1] ?? 0);
/** Új hirdetés felvétele, ismertnél az ár és a dátum frissítése. Kézzel megadott mezőt (same, alive, gone) nem bánt. */
export function merge(feed, ads) {
  const by = new Map(feed.items.map(i => [i.id, i])), skip = new Set(feed.skip ?? []), out = { added: [], changed: [] };
  for (const a of ads) {
    if (skip.has(a.id)) continue;
    const o = by.get(a.id);
    if (!o) { by.set(a.id, a); out.added.push(a); continue; }
    if (width(a.img) > width(o.img)) o.img = a.img;
    if (a.last < o.last) continue;
    if (a.price !== o.price) out.changed.push({ ...o, was: o.price, price: a.price });
    o.price = a.price; o.last = a.last; for (const k of ['plot', 'rooms', 'type', 'district', 'street']) o[k] ||= a[k];
  }
  feed.items = [...by.values()].sort((a, b) => b.last.localeCompare(a.last) || b.id - a.id);
  return out;
}
export const dump = f => `{"updated":${JSON.stringify(f.updated)},"skip":${JSON.stringify(f.skip ?? [])},"items":[\n${f.items.map(i => JSON.stringify(i)).join(',\n')}\n]}\n`;

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), k = args.indexOf('--since'), since = k >= 0 ? args.splice(k, 2)[1] : null, dry = args.includes('--dry'), files = args.filter(a => a !== '--dry');
  const feed = JSON.parse(await readFile(FEED, 'utf8')), from = since ?? new Date(new Date(feed.updated) - 2 * 864e5).toISOString().slice(0, 10);
  const mails = (await Promise.all(files.map(f => readFile(f, 'utf8')))).flatMap(collect).filter(m => m.date.slice(0, 10) >= from);
  const all = mails.map(parseMail), res = merge(feed, all.flatMap(r => r.ads)), line = i => `  ${i.id} ${i.town}${i.district ? ' (' + i.district + ')' : ''} ${i.price} M Ft${i.was ? ` (volt ${i.was})` : ''} ${i.area} m² telek ${i.plot ?? '?'} szoba ${i.rooms ?? '?'}`;
  console.log(`Levél ${from} óta: ${mails.length}, hirdetés: ${all.reduce((s, r) => s + r.ads.length, 0)}, nem értelmezett: ${all.flatMap(r => r.missed).join(' ') || 'nincs'}`);
  console.log(`Új: ${res.added.length}\n${res.added.map(line).join('\n')}\nÁrváltozás: ${res.changed.length}\n${res.changed.map(line).join('\n')}`);
  feed.updated = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Budapest' });
  if (!dry) await writeFile(FEED, dump(feed));
}
