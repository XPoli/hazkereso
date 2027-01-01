import { SOURCES, TOWN_BY_SLUG } from '../config.mjs';
import { absUrl, firstInt, normCondition, normHeating, normType, parsePrice, text, typeFromText } from '../util.mjs';
import { addDetails, blank, field, yearOf } from './office.mjs';

export function parseList(html) {
  const items = [];
  for (const b of html.split(/<div class="item-list make-grid"/).slice(1)) {
    const m = b.match(/href="(https:\/\/kompaktingatlan\.hu\/([a-z0-9-]+)-elado-haz\/(\d+)\/)"/), t = m && TOWN_BY_SLUG.get(m[2]); if (!t) continue;
    const cell = n => firstInt(b.match(new RegExp(`<div>${n}</div>\\s*<div>([\\d\\s]+)`))?.[1]), pic = b.match(/src=(https:\/\/kompaktingatlan\.hu\/uploads\/[^&"]+)/)?.[1];
    items.push(blank('kompakt', { id: m[3], url: m[1], town: t.name, type: null, price: parsePrice(b.match(/item-price"><span>([\d.\s]+)/)?.[1]), area: cell('(?:Netto|Bruttó?)'), plot: cell('Telek'), rooms: cell('Szoba'),
      photos: absUrl(pic ?? '') ? [[pic, pic]] : [] }));
  }
  return items;
}
export function parseDetail(html, i) {
  // Az ajánlott házak képei is az oldalon vannak: a sajátokat az első képével egy időben töltötték fel.
  const no = u => +(u.match(/ingatlan-(\d{10})/)?.[1] ?? 0), at = no(i.photos[0]?.[0] ?? ''), pics = [...new Set(html.match(/https:\/\/kompaktingatlan\.hu\/uploads\/[^"'&\s]+\.(?:jpe?g|png|webp)/gi) ?? [])].filter(u => at && Math.abs(no(u) - at) < 120);
  const body = html.match(/<h2 class="title-2">Leírás<\/h2>([\s\S]*?)<\/div>/)?.[1] ?? '';
  i.type = normType(field(html, 'Ingatlan altípusa')) ?? typeFromText(body) ?? 'Családi ház';
  return { text: body, plot: firstInt(field(html, 'Telek terület')), year: yearOf(field(html, 'Építés éve')), condition: normCondition(field(html, 'Állapot')), heating: normHeating(field(html, 'Fűtés(?: típusa| módja)?')), photos: pics.map(u => [u, u]) };
}
export async function run(c, { old } = {}) {
  const all = new Map(), seen = new Set();
  for (let p = 1; p <= 40; p++) {
    const h = await c.html(`${SOURCES.kompakt.home}/ingatlan-kereses/?kereses=1&tipus_multi[0]=2&lap=${p}`), n = seen.size;
    for (const m of h.matchAll(/-(?:elado|kiado)-haz\/(\d+)\//g)) seen.add(m[1]);
    for (const i of parseList(h)) all.set(i.id, i);
    if (seen.size === n) break;
  }
  const was = new Map((old ?? []).map(i => [i.id, i.type])), items = await addDetails(c, [...all.values()], old, parseDetail);
  for (const i of items) i.type ??= was.get(i.id) ?? null;
  return { items, total: items.length };
}
