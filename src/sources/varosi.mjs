import { SOURCES, TOWNS } from '../config.mjs';
import { absUrl, firstInt, normCondition, normHeating, normType, parsePrice, text } from '../util.mjs';
import { addDetails, blank, districtOf, field, yearOf } from './office.mjs';

export function parseList(html, t) {
  const items = [];
  for (const b of html.split('<article ').slice(1)) {
    const link = b.match(/href="(https:\/\/varos\.hu\/ingatlan\/([^"]+))"/), kind = text(b.match(/<div class="">Eladó ([^<]+)/)?.[1]).replace(/,$/, '').trim(), at = text(b.match(/gray-dark-v5">([^<]+)</)?.[1]);
    if (!link || !/ház(rész)?$|villa|tanya|nyaraló/i.test(kind) || /társasház|gyógy|vendégház|raktár/i.test(kind) || !(at === t.name || at.startsWith(t.name + ' '))) continue;
    const pic = b.match(/url\((https:\/\/varos\.hu\/storage\/listings[^)]+)\)/)?.[1];
    // Akciós árnál két összeg szerepel, az érvényes az alacsonyabb.
    const prices = [...text(b.replace(/<sup>2<\/sup>/g, '')).matchAll(/(\d{1,3}(?: \d{3}){2,}) Ft/g)].map(m => parsePrice(m[1]));
    items.push(blank('varosi', { id: link[2], url: link[1], title: text(b.match(/title="([^"]+)"/)?.[1]) || null, town: t.name, district: t.name === 'Győr' ? districtOf(at.slice(5)) : null, type: normType(kind) ?? 'Egyéb ház',
      price: prices.length ? Math.min(...prices) : null, area: firstInt(b.match(/<strong>([\d\s]+) ?m/)?.[1]), rooms: null, photos: absUrl(pic ?? '') ? [[pic, pic.replace(/_t(\.\w+)$/, '$1')]] : [] }));
  }
  return items;
}
export function parseDetail(html, i) {
  const dir = i.photos[0]?.[1].match(/^.*\/listings\/\d+\/\d+\/\d+\//)?.[0], pics = [...new Set(html.match(/https:\/\/varos\.hu\/storage\/listings\/[^"')\s]+/g) ?? [])].filter(u => dir && u.startsWith(dir) && !/_t\.\w+$/.test(u));
  return { text: html.match(/<p class="h5 mb-0 g-font-weight-300 text-justify">([\s\S]*?)<\/p>\s*<\/div>/)?.[1] ?? '', plot: firstInt(field(html, 'Telek méret')),
    rooms: (firstInt(field(html, 'Hálószobák száma')) ?? 0) + (firstInt(field(html, 'Nappalik száma')) ?? 0) || null, year: yearOf(field(html, 'Építés éve')), condition: normCondition(field(html, 'Állapot')),
    heating: normHeating(field(html, 'Fűtés')), photos: pics.map(u => [u.replace(/(\.\w+)$/, '_t$1'), u]) };
}
export async function run(c, { old } = {}) {
  const all = new Map();
  for (const t of TOWNS) for (let p = 1; p <= 15; p++) {
    let h; try { h = await c.html(`${SOURCES.varosi.home}/terulet/${t.slug}${p > 1 ? '?page=' + p : ''}`); } catch (e) { if (e.status === 404) break; throw e; }
    for (const i of parseList(h, t)) all.set(i.id, i);
    if (!h.includes(`page=${p + 1}"`)) break;
  }
  const items = await addDetails(c, [...all.values()], old, parseDetail);
  return { items, total: items.length };
}
