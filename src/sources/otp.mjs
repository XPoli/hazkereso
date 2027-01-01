import { SOURCES, TOWNS } from '../config.mjs';
import { absUrl, normType, num } from '../util.mjs';
import { blank, districtFromText, districtOf } from './office.mjs';

export function map(a) {
  const H = SOURCES.otp.home, town = a.city, pics = (a.images ?? []).filter(x => !x.isLayout).concat((a.images ?? []).filter(x => x.isLayout)).map(x => absUrl(x.url, H)).filter(Boolean);
  return blank('otp', { id: a.comissionId, url: absUrl(a.url.split('?')[0], H), town, district: town === 'Győr' ? districtOf(a.address) ?? districtFromText(a.description) : null,
    price: num(a.priceHuf), area: num(a.area), plot: num(a.siteArea), rooms: (a.numberOfRooms || 0) + (a.numberOfHalfRooms || 0) || null,
    type: normType(a.url.split('/')[3]), year: num(a.yearOfConstruction), text: a.description ?? '', photos: pics.map(u => [u, u]),
    // Rejtett címnél az oldal minden lekéréskor kicsit máshova teszi a pontot, ezért azt nem használjuk.
    lat: a.hasHiddenAddress ? null : num(a.lat), lon: a.hasHiddenAddress ? null : num(a.lng) });
}
/** A szerver néha hibás hosszt közöl vagy félbehagyja a választ: addig olvassuk, amíg a JSON teljes, különben újrakérjük. */
export async function readJson(r, idle = 5000) {
  const rd = r.body.getReader(), dec = new TextDecoder(); let t = '';
  try {
    for (;;) {
      let tm; const x = await Promise.race([rd.read(), new Promise((_, no) => { tm = setTimeout(() => no(new Error('félbeszakadt válasz')), idle); })]).finally(() => clearTimeout(tm));
      if (x.value) t += dec.decode(x.value, { stream: true });
      if (/\}\s*$/.test(t)) try { return JSON.parse(t); } catch { /* még nem teljes */ }
      if (x.done) throw new Error('félbeszakadt válasz');
    }
  } finally { rd.cancel().catch(() => {}); }
}
export async function run(c, { old } = {}) {
  const all = new Map(), lost = new Set();
  const load = async q => {
    const u = SOURCES.otp.home + '/public/properties/search?' + new URLSearchParams(q);
    for (let k = 0; ; k++) try { return (await readJson(await c.get(u, { headers: { Accept: 'application/json' } }))).hits; } catch (e) { if (e.status || k > 4) throw e; }
  };
  const town = async t => {
    for (let page = 0, max = 1; page < max && page < 40; page++) {
      const h = await load({ comissionType: 'toSell', type: 'house', location: t.name, locationTypes: 'CITY', page, pageSize: 10 });
      const own = h.content.filter(a => a.city === t.name); if (!own.length) break;
      max = h.totalPages; for (const a of own) if (a.active !== false) all.set(a.comissionId, map(a));
    }
  };
  for (const t of TOWNS) try { await town(t); } catch (e) { lost.add(t.name); if (lost.size > 6) throw e; }
  // A kimaradt településeket a végén még egyszer megpróbáljuk.
  for (const t of TOWNS.filter(t => lost.has(t.name))) try { await town(t); lost.delete(t.name); } catch { /* marad a korábbi adat */ }
  // Ha egy település nem jött meg, a korábbi hirdetései maradnak.
  for (const i of old ?? []) if (lost.has(i.town) && !all.has(i.id)) all.set(i.id, i);
  return { items: [...all.values()], total: all.size };
}
