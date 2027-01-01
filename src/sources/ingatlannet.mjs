import { SOURCES, TOWNS } from '../config.mjs';
import { absUrl, day, normCondition, normHeating, normType, num } from '../util.mjs';

const COND = { 10: 'új', 20: 'újszerű', 30: 'jó', 40: 'felújított', 50: 'átlagos', 60: 'felújítandó' };
const HEAT = { 1: 'gáz', 2: 'gáz (cirkó)', 3: 'konvektor', 4: 'padlófűtés', 5: 'távfűtés', 6: 'szén-fa', 7: 'szén-fa', 8: 'elektromos', 9: 'olaj', 10: 'egyéb', 12: 'központi', 13: 'házközponti', 14: 'cserépkályha', 15: 'cirkó', 16: 'geotermikus' };
const TYPE = { 1: 'családi ház', 4: 'sorház', 5: 'nyaraló', 15: 'ikerház', 18: 'házrész' };
export function parse(html) {
  const m = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  if (!m) throw new Error('megváltozott az oldal szerkezete');
  const p = JSON.parse(m[1]).props.pageProps;
  return { pages: p.page?.pageCount ?? 1, total: p.page?.totalCount ?? 0, items: (p.serverEstates ?? []).filter(e => e.status === 1).map(map) };
}
function map(e) {
  return {
    id: String(e.id), ref: null, url: absUrl(e.url, SOURCES.ingatlannet.home), title: null, town: e.address.split(',')[0].trim(),
    district: null, street: null, price: num(e.price), area: num(e.buildingAreaSize), plot: num(e.plotSize) ?? num(e.areaSize),
    rooms: num(e.rooms), type: normType(TYPE[e.estateType]), condition: normCondition(COND[e.condition]), heating: normHeating(HEAT[e.heating]),
    energy: null, year: num(e.buildYear), lat: null, lon: null, photos: [absUrl(e.mainPicture?.variants?.['1']?.url)].filter(Boolean).map(u => [u, u]), photoCount: num(e.picturesCount), text: '', created: day(e.createdAt),
  };
}
/** Az adatlapról az összes fotó; csak akkor kérjük le, ha valaki megnyitja a képnézőt. */
export const gallery = html => {
  const m = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  return (m && JSON.parse(m[1]).props.pageProps.data?.data?.pictures || []).filter(u => typeof u === 'string');
};
export const body = html => {
  const m = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  return (m && JSON.parse(m[1]).props.pageProps.data?.data?.description?.aboutTheProperty) || '';
};
export async function run(c) {
  const all = new Map(); let total = 0;
  for (const t of TOWNS) for (let page = 1, max = 1; page <= max && page <= 30; page++) {
    let d;
    try { d = parse(await c.html(`${SOURCES.ingatlannet.home}/elado-haz-${t.slug}${page > 1 ? '?page=' + page : ''}`)); }
    catch (e) { if (e.status === 404) break; throw e; }
    // Ahol nincs találat, az oldal máshonnan ajánlhat házakat: csak a kért település marad.
    const own = d.items.filter(i => i.town === t.name);
    if (page === 1) { max = own.length ? d.pages : 1; total += own.length ? d.total : 0; }
    for (const i of own) all.set(i.id, i);
  }
  return { items: [...all.values()], total };
}
