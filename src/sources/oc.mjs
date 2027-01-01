import { OC_DISTRICTS, SOURCES, TOWNS } from '../config.mjs';
import { absUrl, decode, firstInt, parsePrice, plotFromText, text, typeFromText } from '../util.mjs';

export function parse(html) {
  const total = +(text(html).match(/(\d+) ingatlan\b/)?.[1] ?? 0), items = new Map();
  // A fotók a hirdetés linkje után, a következő hirdetés linkjéig állnak.
  const img = new Map();
  for (const b of html.split('href="/ingatlanok/').slice(1)) {
    const id = b.match(/^[A-Z]+\d+/)?.[0];
    if (id) img.set(id, [...new Set([...(img.get(id) ?? []), ...[...b.matchAll(/data-src="([^"]+_530x390_crop\.jpg)"/g)].map(m => decode(m[1]))])]);
  }
  for (const m of html.matchAll(/data-live-props-value="([^"]*)"/g)) {
    let r; try { r = JSON.parse(decode(m[1])).record; } catch { continue; }
    if (!r?.reg_nr || r.realestate_count) continue;   // projektlapok kihagyva
    const plot = plotFromText(r.slogen + '. ' + r.description);
    items.set(r.reg_nr, {
      id: r.reg_nr, ref: r.reg_nr, url: absUrl(r.url, SOURCES.oc.home), title: r.slogen || null, town: r.location, district: r.district || null, street: null,
      price: parsePrice(r.price), area: firstInt(String(r.size).replace(/m²/, '')), plot, plotGuess: !!plot, rooms: roomSum(r.rooms),
      type: typeFromText(r.slogen + ' ' + r.description), condition: null, heating: null, energy: null, year: null, lat: null, lon: null,
      photos: (img.get(r.reg_nr) ?? []).filter(u => absUrl(u)).map(u => [u, u.replace('_530x390_crop.', '_1024x768.')]), text: r.description, created: null,
    });
  }
  return { total, items: [...items.values()] };
}
const roomSum = s => (String(s ?? '').match(/\d+/g) ?? []).reduce((a, n) => a + +n, 0) || null;
export async function run(c) {
  const all = new Map(); let total = 0;
  for (const t of TOWNS) {
    const d = parse(await c.html(`${SOURCES.oc.home}/elado/haz/${t.slug}`));
    const own = d.items.filter(i => i.town === t.name);
    if (!own.length) continue;
    total += d.total; for (const i of own) all.set(i.id, i);
    if (t.name === 'Győr' && d.total > d.items.length)
      for (const k of OC_DISTRICTS) for (const i of parse(await c.html(`${SOURCES.oc.home}/elado/haz/gyor-${k}`)).items) if (i.town === 'Győr') all.set(i.id, i);
  }
  return { items: [...all.values()], total };
}
