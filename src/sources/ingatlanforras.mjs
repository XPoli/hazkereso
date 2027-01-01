// Az Ingatlanforrás rendszerére épülő irodai oldalak; a listájuk olyan, mint a HP Ingatlané.
import { SOURCES, TOWN_BY_SLUG } from '../config.mjs';
import { absUrl, firstInt, normCondition, normHeating, normType, parsePrice, plotFromText, slug, text } from '../util.mjs';
import { addDetails, blank, field, yearOf } from './office.mjs';

export function parseList(html, s) {
  const items = new Map(), cut = [...html.matchAll(/<a [^>]*href=["']\/?(Elado_((?:csaladi_haz|ikerhaz|sorhaz|hazresz)[a-z_]*)_([^/'"]+)\/(\d+)\/?)["'][^>]*>/g)];
  cut.forEach((m, k) => {
    const [, link, type, town, id] = m, t = TOWN_BY_SLUG.get(slug(town)); if (!t || items.has(id)) return;
    const next = cut.slice(k + 1).find(x => x[4] !== id)?.index ?? m.index + 6000, b = html.slice(m.index, Math.min(next, m.index + 6000));
    const f = n => b.match(new RegExp(`${n}:</label>\\s*<h5>([\\s\\S]*?)</h5>`))?.[1], price = b.match(/([\d.,]+)\s*(?:<\/b><\/h4>|millió)/)?.[1];
    const pic = b.match(/url\((https:[^)]+)\)/)?.[1] ?? '';
    items.set(id, blank(s, { id, url: absUrl('/' + link + (link.endsWith('/') ? '' : '/'), SOURCES[s].home), town: t.name, type: normType(type),
      district: text(b.match(/<span style='color:#AAA;'>[^<]*<div[^>]*>([^<]*)/)?.[1]) || null, price: price ? parsePrice(price + ' millió') : null,
      area: firstInt(f('Méret') ?? b.match(/>\s*(\d+) m<sup>/)?.[1]), rooms: firstInt(f('Szobák') ?? b.match(/>\s*(\d+) szoba/)?.[1]),
      photos: absUrl(pic) ? [[pic, pic.replace('/tn_', '/vizjeles_')]] : [] }));
  });
  return [...items.values()];
}
export function parseDetail(html, i) {
  const body = html.match(/<div id="Leiras">([\s\S]*?)<\/div>/)?.[1] ?? html.match(/<div class="properties-description[^>]*>([\s\S]*?)<!-- Properties description end/)?.[1] ?? '';
  // A nagy kép az irodák többségénél a vízjeles változat; azt mutatjuk, amit az oldal is.
  const names = [...html.matchAll(new RegExp(`(https://[\\w.]+/IngatlanKepek/\\d+/${i.id}/)(tn_|vizjeles_)?(\\d+\\.jpg)`, 'g'))], own = new Set(names.filter(m => !m[2]).map(m => m[3]));
  const pics = [...new Map(names.map(m => [m[3], [`${m[1]}tn_${m[3]}`, m[1] + (own.has(m[3]) ? '' : 'vizjeles_') + m[3]]])).values()], plot = firstInt(field(html, 'Telekméret')), guess = plot ? null : plotFromText(body);
  return { text: body, plot: plot ?? guess, plotGuess: !plot && !!guess, year: yearOf(field(html, 'Építés éve')), condition: normCondition(field(html, 'Állapot')),
    heating: normHeating(field(html, 'Fűtés')), photos: pics };
}
export async function run(c, { s, old }) {
  const H = SOURCES[s].home, all = new Map(), seen = new Set();
  // A lapozás a munkamenethez kötött, ezért az első válasz sütijét a továbbiaknál is elküldjük.
  const r = await c.get(H + '/ingatlanok/?reset=1'), cookie = (r.headers.getSetCookie?.() ?? []).map(x => x.split(';')[0]).join('; ');
  let html = await r.text();
  for (let pos = 0; pos <= 900; pos += 15) {
    if (pos) html = await c.get(`${H}/ingatlanok/?pos=${pos}`, { headers: { cookie } }).then(x => x.text());
    const n = seen.size; for (const m of html.matchAll(/(?:Elado|Kiado)_[^'"/]+\/(\d{6,})/g)) seen.add(m[1]);
    for (const i of parseList(html, s)) all.set(i.id, i);
    if (seen.size === n) break;
  }
  const items = await addDetails(c, [...all.values()], old, parseDetail);
  return { items, total: items.length };
}
