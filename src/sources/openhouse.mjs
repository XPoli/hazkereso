import { SOURCES, TOWNS } from '../config.mjs';
import { absUrl, firstInt, normCondition, normHeating, normType, parsePrice, text } from '../util.mjs';
import { addDetails, blank, districtOf, field, yearOf } from './office.mjs';

const HOUSE = ['csaladi-haz', 'ikerhaz', 'sorhaz', 'hazresz', 'tanya', 'nyaralo', 'villa', 'kuria', 'kastely'];
export function parseList(html, t) {
  const items = [];
  for (const b of html.split(/<div class="item\b/).slice(1)) {
    const m = b.match(/href="(\/ingatlanok\/reszletek\/(\d+)-([a-z0-9-]+)-elado-([a-z-]+))"/);
    if (!m || m[3] !== t.slug || !HOUSE.includes(m[4])) continue;
    const pic = b.match(/<img src="(https:\/\/images\.oh\.hu\/[^"]+)"/)?.[1], d = b.slice(b.indexOf('property-data'));
    items.push(blank('openhouse', { id: m[2], url: absUrl(m[1], SOURCES.openhouse.home), town: t.name, type: normType(m[4]), price: parsePrice(b.match(/<strong>([\d\s]+Ft)<\/strong>/)?.[1]),
      area: firstInt(d.match(/<span>([\d\s]+) m<sup>/)?.[1]), rooms: firstInt(d.match(/szobák: (\d+)/)?.[1]), photos: pic ? [[pic, pic.replace('/330x212/', '/1920x1080/')]] : [] }));
  }
  return items;
}
export function parseDetail(html) {
  // A lap tetején lévő kereső ugyanezeket a feliratokat használja, ezért csak az adatblokkot nézzük.
  const d = html.match(/<div class="params">([\s\S]*?)<div class="side_left">/)?.[1] ?? '';
  const pics = [...new Set(html.match(/https:\/\/images\.oh\.hu\/images\/properties\/1920x1080\/[^"')\s]+/g) ?? [])], side = html.match(/<div class="side_left">([\s\S]*?)<div class="desc">([\s\S]*?)<\/div>/);
  return { title: text(side?.[1]), text: (side?.[2] ?? '').replace(/<p>Az <b>Openhouse[\s\S]*?<\/p>/, ''), plot: firstInt(field(d, 'Telek mérete')), year: yearOf(field(d, 'Építés éve')),
    condition: normCondition(field(d, 'Ingatlan állapota')), heating: normHeating(field(d, 'Fűtési mód')),
    district: districtOf(html.match(/Település: Győr - ([^|"]+)/)?.[1]), photos: pics.map(u => [u.replace('/1920x1080/', '/330x212/'), u]) };
}
export async function run(c, { old } = {}) {
  const H = SOURCES.openhouse.home + '/ingatlanok/elado/', all = new Map();
  const load = async (path, t) => {
    let h; try { h = await c.html(H + path); } catch (e) { if (e.status === 404) return true; throw e; }
    for (const i of parseList(h, t)) all.set(i.id, i);
    return (firstInt(text(h).match(/(\d+) találat/)?.[1]) ?? 0) <= new Set(h.match(/reszletek\/\d+/g) ?? []).size;
  };
  // Egy lap legfeljebb 48 hirdetést mutat; ahol több van, ott háztípusonként kérjük le.
  for (const t of TOWNS) if (!await load(t.slug + '/', t)) for (const k of HOUSE) await load(`${k}/${t.slug}/`, t);
  const items = await addDetails(c, [...all.values()], old, parseDetail);
  return { items, total: items.length };
}
