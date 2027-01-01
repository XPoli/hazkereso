import { SOURCES, TOWN_BY_SLUG } from '../config.mjs';
import { absUrl, firstInt, normType, parsePrice, slug, text } from '../util.mjs';
import { addDetails, blank, districtOf, field } from './office.mjs';

export function parseList(html) {
  const items = [], H = SOURCES.edesotthon.home + '/';
  for (const b of html.split(/<div class="grid hthree/).slice(1)) {
    const m = b.match(/href="(ingatlan\/(\d+)\/([^"/]+)\/)"/), title = text(b.match(/<h3>([\s\S]*?)<\/h3>/)?.[1]), [town, ...rest] = text(b.match(/<small>([\s\S]*?)<\/small>/)?.[1]).split(','), t = TOWN_BY_SLUG.get(slug(town));
    if (!m || !t || !/haz(?!on|rol|resz-kiado)/.test(m[3]) || /lakas|tarsashaz|telek|kiado/.test(m[3])) continue;
    const cell = n => b.match(new RegExp(`<span>${n}</span>\\s*<strong>([\\s\\S]*?)</strong>`))?.[1], pic = absUrl(b.match(/<img src="([^"]+)"/)?.[1] ?? '', H);
    items.push(blank('edesotthon', { id: m[2], url: absUrl(m[1], H), title, town: t.name, district: t.name === 'Győr' ? districtOf(rest.join(' ')) : null, type: normType(m[3]) ?? 'Egyéb ház', price: parsePrice(b.match(/<article>\s*<span>([^<]+)/)?.[1]),
      area: firstInt(cell('Alapterület')), rooms: firstInt(cell('Szobák')), photos: pic ? [[pic, pic.replace('/t_', '/WM_')]] : [] }));
  }
  return items;
}
export function parseDetail(html) {
  const pics = [...new Set(html.match(/uploads\/img\/realestate\/WM_[^"')]+/g) ?? [])].map(u => absUrl(u, SOURCES.edesotthon.home + '/'));
  return { text: html.match(/<article class="tiny">([\s\S]*?)(?:<script|<\/article>)/)?.[1] ?? '', plot: firstInt(field(html, 'Telek')), condition: field(html, 'Új/használt') === 'Új' ? 'Új építésű' : null, photos: pics.map((u, k) => [k ? u : u.replace('/WM_', '/t_'), u]) };
}
export async function run(c, { old } = {}) {
  const all = new Map();
  for (let p = 1; p <= 10; p++) { const h = await c.html(`${SOURCES.edesotthon.home}/ingatlanok/?oldal=${p}`); for (const i of parseList(h)) all.set(i.id, i); if (!h.includes(`?oldal=${p + 1}"`)) break; }
  const items = await addDetails(c, [...all.values()], old, parseDetail);
  return { items, total: items.length };
}
