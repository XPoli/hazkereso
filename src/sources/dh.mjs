import { SOURCES, TOWNS } from '../config.mjs';
import { absUrl, isStreet, num, plotFromText, text, typeFromText } from '../util.mjs';

export function parse(html) {
  for (const m of html.matchAll(/'[0-9a-f]{32}':\s*("(?:[^"\\]|\\.)*")/g)) {
    let d; try { d = JSON.parse(JSON.parse(m[1])); } catch { continue; }
    if (Array.isArray(d.items) && 'count' in d) {
      const geo = new Map((d.markerData ?? []).map(k => [k.url, k.coordinates]));
      return { total: +d.count || 0, items: d.items.filter(i => i.contractTypeName === 'Eladó' && !i.isSold).map(i => map(i, geo.get(i.link))) };
    }
  }
  throw new Error('megváltozott az oldal szerkezete');
}
function map(i, geo) {
  // A cím mezőben irányítószám + település áll, utána gyakran szlogen vagy „X utca közelében”.
  const addr = text(i.address), town = TOWNS.map(t => t.name).sort((a, b) => b.length - a.length).find(n => addr.replace(/^\d{4}\s+/, '').startsWith(n));
  const tail = town ? addr.replace(/^\d{4}\s+/, '').slice(town.length).trim() : '', street = tail.length < 45 && !/[!?]/.test(tail) && (/közelében$/.test(tail) || isStreet(tail));
  const plot = plotFromText(i.description);
  return {
    id: i.referenceNumber, ref: i.referenceNumber, url: absUrl(i.link, SOURCES.dh.home), title: tail && !street ? tail : null,
    town: town ?? addr, district: null, street: street ? tail : null, price: num(i.priceNumeric), area: num(i.area), plot, plotGuess: !!plot,
    rooms: num(i.rooms), type: typeFromText(tail + ' ' + i.description), condition: null, heating: null, energy: null, year: null,
    lat: num(geo?.[1]), lon: num(geo?.[0]), photos: (i.images ?? []).filter(u => absUrl(u)).map(u => [u, u]), text: i.description, created: null, dropped: !!i.isPriceDrop,
  };
}
/** A lista csak kis képet ad; a nagyok az adatlapon vannak. */
export const gallery = html => [...new Set(html.match(/https:\/\/cdn\d+\.fs2\.matrixhu\.com\/[\w/]*fileVersionID\/propertyPageImagePortalNoCrop\/[\w/]*/g) ?? [])];
export async function run(c) {
  const all = new Map(); let total = 0;
  for (const t of TOWNS) for (let page = 1, max = 1; page <= max && page <= 30; page++) {
    let d;
    try { d = parse(await c.html(`${SOURCES.dh.home}/elado-ingatlan/haz/gyor-moson-sopron-megye/${t.slug}${page > 1 ? '?page=' + page : ''}`)); }
    catch (e) { if (e.status === 404) break; throw e; }
    const own = d.items.filter(i => i.town === t.name);
    if (page === 1) { max = own.length ? Math.ceil(d.total / 16) : 1; total += own.length ? d.total : 0; }
    for (const i of own) all.set(i.id, i);
  }
  return { items: [...all.values()], total };
}
