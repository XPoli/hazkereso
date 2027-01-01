import { SOURCES, TOWN_BY_SLUG } from '../config.mjs';
import { absUrl, firstInt, normType, parsePrice, slug, text } from '../util.mjs';

export function parse(html) {
  const items = [];
  for (const m of html.matchAll(/<a href='(\/Elado_((?:csaladi_haz|ikerhaz|sorhaz|hazresz)[a-z_]*)_([^/']+)\/(\d+)\/)'[^>]*>([\s\S]*?)<\/a>/g)) {
    const [, link, type, town, id, b] = m, t = TOWN_BY_SLUG.get(slug(town));
    if (!t) continue;
    const field = n => b.match(new RegExp(`${n}:</label>\\s*<h5>([\\s\\S]*?)</h5>`))?.[1];
    items.push({
      id, ref: null, url: absUrl(link, SOURCES.hp.home), title: null, town: t.name, street: null,
      district: text(b.match(/<span style='color:#AAA;'>[^<]*<div[^>]*>([^<]*)/)?.[1]) || null,
      price: parsePrice(text(b.match(/<h4[^>]*><b>([\d.,\s]+)<\/b><\/h4>/)?.[1]) + ' millió'), area: firstInt(field('Méret')), plot: null, rooms: firstInt(field('Szobák')),
      type: normType(type), condition: null, heating: null, energy: null, year: null, lat: null, lon: null,
      photos: [absUrl(b.match(/background-image:url\(([^)]+)\)/)?.[1] ?? '')].filter(Boolean).map(u => [u, u.replace('/tn_', '/')]), photoCount: 0, text: '', created: null,
    });
  }
  return items;
}
export const gallery = (html, id) => [...new Set(html.match(new RegExp(`https://[\\w.]+/IngatlanKepek/\\d+/${id}/\\d+\\.jpg`, 'g')) ?? [])];
export const body = html => html.match(/<div id="Leiras">([\s\S]*?)<\/div>/)?.[1] ?? '';
export async function run(c) {
  const items = parse(await c.html(SOURCES.hp.home + '/ingatlanok/?reset=1'));
  return { items, total: items.length };
}
