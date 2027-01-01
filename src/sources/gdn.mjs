import { SOURCES, TOWNS } from '../config.mjs';
import { absUrl, decode, firstInt, normType, parsePrice, plotFromText, text } from '../util.mjs';

export function parse(html, town) {
  const items = [];
  for (const b of html.split(/<div class="panel [^"]*list-view-item"/).slice(1)) {
    const link = b.match(/href="(\/ingatlan-adatlap\/[^"]+-(\d+)\/)"/);
    if (!link || !/-elado-/.test(link[1]) || !/csaladi-haz|ikerhaz|sorhaz|hazresz|tanya|kastely/.test(link[1])) continue;
    const field = n => b.match(new RegExp(`<strong>${n}:\\s*</strong>([\\s\\S]*?)</li>`))?.[1];
    const body = text(b.match(/<p class="item-text">([\s\S]*?)<\/p>/)?.[1]), plot = plotFromText(body);
    const street = text(b.match(/<\/h3>\s*<p>([\s\S]*?)<\/p>/)?.[1]);
    items.push({
      id: link[2], ref: null, url: absUrl(link[1], SOURCES.gdn.home), title: null, town, district: null, street: street || null,
      price: parsePrice(field('Ár')), area: firstInt(field('Méret')), plot, plotGuess: !!plot, rooms: firstInt(field('Szoba')),
      type: normType(link[1]), condition: null, heating: null, energy: null, year: null, lat: null, lon: null,
      photos: [absUrl(decode(b.match(/<img src="([^"]+)"/)?.[1] ?? ''))].filter(Boolean).map(u => [u, u.split('?')[0]]), photoCount: 0, text: body, created: null,
    });
  }
  return items;
}
export const gallery = (html, id) => [...new Set(html.match(new RegExp(`https://cdn\\.gdn-ingatlan\\.hu/nagy_kep/[\\w/-]*gdn-ingatlan-${id}-[\\w.-]*\\.jpg`, 'g')) ?? [])];
export const body = html => html.match(/Részletes leírás[\s\S]*?<div class="panel-body">([\s\S]*?)<\/div>/)?.[1] ?? '';
export async function run(c) {
  const all = new Map();
  for (const t of TOWNS) {
    let h; try { h = await c.html(`${SOURCES.gdn.home}/elado-ingatlanok/${t.slug}/`); } catch (e) { if (e.status === 404) continue; throw e; }
    // A link elején a település áll: így a máshonnan ajánlott házak kiesnek.
    for (const i of parse(h, t.name)) if (i.url.includes(`/ingatlan-adatlap/${t.slug}-elado-`)) all.set(i.id, i);
  }
  return { items: [...all.values()], total: all.size };
}
