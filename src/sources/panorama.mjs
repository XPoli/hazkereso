import { SOURCES, TOWN_BY_SLUG } from '../config.mjs';
import { absUrl, firstInt, normCondition, normHeating, normType, parsePrice, slug, text } from '../util.mjs';
import { addDetails, blank, districtOf, field, yearOf } from './office.mjs';

const H = SOURCES.panorama.home + '/', page = (c, u) => c.get(u).then(r => r.arrayBuffer()).then(b => new TextDecoder('iso-8859-2').decode(b));
export function parseList(html) {
  const items = [];
  for (const b of html.split(/<div class="propertyBox\b/).slice(1)) {
    const id = b.match(/kod=(\d+)&amp;modul=ingatlanok/)?.[1], h = b.match(/<h5>([\s\S]*?)<\/h5>/)?.[1] ?? '', kind = text(h.split('<small')[0]), place = text(h.match(/<small>([\s\S]*?)(?:<em|<\/small)/)?.[1]);
    const [town, ...rest] = place.split(/\s*[-–,(]\s*/), t = TOWN_BY_SLUG.get(slug(town));
    if (!id || !t || !normType(kind) || !/Eladási ár/.test(b)) continue;
    const pic = absUrl(b.match(/<div class="pic">[\s\S]*?<img src="([^"]+)"/)?.[1] ?? '', H);
    items.push(blank('panorama', { id, url: `${H}index.php?kod=${id}&modul=ingatlanok`, town: t.name, district: t.name === 'Győr' ? districtOf(rest.join(' ')) : null, type: normType(kind),
      price: parsePrice(b.match(/Eladási ár:<\/small>\s*([\d\s]+)/)?.[1]), area: firstInt(b.match(/<li>Méret: ([\d\s]+)/)?.[1]), rooms: firstInt(b.match(/<li>Szobák: (\d+)/)?.[1]), photos: pic ? [[pic, pic.replace(/_\d+x\d+t\d_/, '_0x0t0_')]] : [] }));
  }
  return items;
}
export function parseDetail(html, i) {
  const pics = [...new Set(html.match(new RegExp(`kepek/ingatlanok/${i.id}/[^"']+_0x0t0_ic\\.jpg`, 'g')) ?? [])].map(u => absUrl(u, H));
  return { text: html.match(/<div class="fck justify[^>]*>([\s\S]*?)<\/div>/)?.[1] ?? '', plot: firstInt(field(html, 'Saját telek mérete')), year: yearOf(field(html, 'Építés[^<:]*')), condition: normCondition(field(html, '(?:Épület|Helyiség) állag')),
    heating: normHeating(field(html, 'Fűtés[^<:]*')), photos: pics.map(u => [u.replace('_0x0t0_', '_320x225t2_'), u]) };
}
export async function run(c, { old } = {}) {
  const all = new Map(), seen = new Set();
  for (let k = 0; k <= 630; k += 21) {
    const h = await page(c, `${H}index.php?${k ? `kezd=${k}&` : ''}modul=ingatlanok`), n = seen.size;
    for (const m of h.matchAll(/kod=(\d+)/g)) seen.add(m[1]);
    for (const i of parseList(h)) all.set(i.id, i);
    if (seen.size === n || !h.includes(`kezd=${k + 21}&`)) break;
  }
  const items = await addDetails(c, [...all.values()], old, parseDetail, i => page(c, i.url));
  return { items, total: items.length };
}
