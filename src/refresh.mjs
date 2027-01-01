import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { LINK_ONLY, SOURCES, TOWNS } from './config.mjs';
import { Client } from './http.mjs';
import { build } from './merge.mjs';

export const DATA = fileURLToPath(new URL('../data/', import.meta.url));
const read = async (f, d) => { try { return JSON.parse(await readFile(DATA + f, 'utf8')); } catch (e) { if (e.code === 'ENOENT') return d; throw e; } };
const write = async (f, s) => { await writeFile(DATA + f + '.tmp', s); await rename(DATA + f + '.tmp', DATA + f); };
const lines = a => '[\n' + a.map(x => JSON.stringify(x)).join(',\n') + '\n]\n';
const names = new Set(TOWNS.map(t => t.name));

/** Nyilvánvalóan hibás adatok kiszűrése, hogy ne torzítsák a rendezést. */
export function clean(i) {
  const ok = (v, a, b) => (v >= a && v <= b ? v : null);
  // Zártkertnél több oldal a telek méretét írja alapterületnek.
  if (i.type === 'Zártkerti, nyaraló' && i.area > 300 && (!i.plot || i.plot === i.area)) i = { ...i, plot: i.area, plotGuess: false, area: null };
  // A telekként megismételt alapterület elírás: inkább ne legyen adat, mint hamis.
  else if (i.plot && i.plot === i.area) i = { ...i, plot: null, plotGuess: false };
  if (i.district === i.town || /^nincs/i.test(i.district ?? '')) i = { ...i, district: null };
  return { ...i, price: ok(i.price, 1e6, 5e9), area: ok(i.area, 15, 3000), plot: ok(i.plot, 30, 500000), rooms: ok(i.rooms, 1, 40), year: ok(i.year, 1700, 2035) };
}

/** Egy forrás bekötésének napján minden hirdetése „most látott”: ez nem jelenti, hogy aznap adták fel. */
export function firstSeen(items, history, since) {
  return items.map(x => (x.seen && x.sources.every(s => (history[s.key]?.first ?? '') <= (since[s.s] ?? '')) ? { ...x, seen: null } : x));
}

export async function refresh(log = console.log, only = null) {
  await mkdir(DATA, { recursive: true });
  const [raw, history, oldMeta] = await Promise.all([read('raw.json', {}), read('history.json', {}), read('meta.json', { sources: {} })]);
  const now = new Date().toISOString(), today = new Date().toLocaleDateString('sv-SE'), status = {};
  await Promise.all(Object.keys(SOURCES).map(async s => {
    const old = oldMeta.sources[s] ?? {};
    if (only && !only.includes(s)) { status[s] = old; return; }
    const t = Date.now(), c = new Client();
    try {
      const { run } = await import(`./sources/${SOURCES[s].via ?? s}.mjs`), { items, total, at } = await run(c, { s, old: raw[s] });
      const good = items.filter(i => i.id && i.url && names.has(i.town)).map(i => clean({ ...i, key: `${s}:${i.id}`, source: s, text: String(i.text ?? '').slice(0, 12000) }));
      // Ha eddig volt találat, és most hirtelen nulla: valószínűbb az oldal változása, mint hogy minden elkelt.
      if (!good.length && raw[s]?.length) throw new Error('üres választ adott');
      raw[s] = good; status[s] = { ok: true, count: good.length, total: Math.max(total, good.length), at: at ?? now };
      log(`✓ ${SOURCES[s].name}: ${good.length} ház, ${c.count} kérés, ${Math.round((Date.now() - t) / 1000)} mp`);
    } catch (e) {
      // Hiba esetén a legutóbbi jó adat marad, és a felület jelzi, hogy régi.
      status[s] = { ok: false, error: e.cause || e.name === 'TimeoutError' ? 'nem érhető el' : e.message, count: raw[s]?.length ?? 0, total: old.total ?? 0, at: old.at ?? null };
      log(`✗ ${SOURCES[s].name}: ${e.message}`);
    }
  }));
  const all = Object.keys(SOURCES).flatMap(s => raw[s] ?? []);
  for (const i of all) {
    const h = history[i.key] ??= { first: today, prices: [] };
    if (i.price && h.prices.at(-1)?.[1] !== i.price) h.prices.push([today, i.price]);
  }
  const start = oldMeta.since ?? today, since = Object.fromEntries(Object.keys(SOURCES).map(s => [s, oldMeta.sources[s]?.since ?? (oldMeta.sources[s]?.count ? start : today)]));
  const items = firstSeen(build(all, history), history, since);
  const meta = { updated: now, raw: all.length, count: items.length, since: start, linkOnly: LINK_ONLY,
    sources: Object.fromEntries(Object.keys(SOURCES).map(s => [s, { name: SOURCES[s].name, home: SOURCES[s].home, ...status[s], since: since[s] }])) };
  await write('raw.json', JSON.stringify(raw)); await write('history.json', JSON.stringify(history));
  // A képsorok külön fájlba kerülnek, a lista így kicsi marad; a felület csak lapozáskor kéri le őket.
  await write('photos.json', JSON.stringify(Object.fromEntries(items.map(i => [i.id, i.photos]))));
  await write('texts.json', JSON.stringify(Object.fromEntries(items.map(i => [i.id, i.full]))));
  await write('listings.json', lines(items.map(({ photos, full, ...i }) => ({ ...i, image: photos[0]?.[0] ?? null })))); await write('meta.json', JSON.stringify(meta, null, 1));
  log(`Összesen ${all.length} hirdetés → ${items.length} ház`);
  return meta;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) await refresh(console.log, process.argv.length > 2 ? process.argv.slice(2) : null);
