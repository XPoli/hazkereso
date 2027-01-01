import { IB_SUBREGION, SOURCES, TOWNS } from '../config.mjs';
import { absUrl, day, normCondition, normHeating, normType, num } from '../util.mjs';

export function map(h) {
  const [lat, lon] = String(h.coordinate ?? '').split(',').map(Number);
  return {
    id: h.propertyId, ref: h.agencyInternalId || null, url: absUrl(h.seoUrl, SOURCES.ingatlanbazar.home),
    title: h.userTitle || null, town: h.settlement, district: h.quarter || null, street: h.street || null,
    price: num(h.priceHUF), area: num(h.area), plot: num(h.buildingSiteArea), rooms: num(h.sumRooms) ?? num(h.rooms),
    type: normType(h['3']?.[0]), condition: normCondition(h['4']?.[0]), heating: normHeating(h['5']?.[0]),
    energy: h['23']?.[0] || null, year: num(h.buildDate), lat: num(lat), lon: num(lon),
    photos: (h.renderPictures ?? []).filter(u => absUrl(u)).map(u => [u + '_485x354.jpg', u + '_1024x768b.jpg']), text: h.description, agency: h.ownProperty ? null : h.ownerName || null,
    created: day(h.originCreatedAt),
  };
}
export async function run(c) {
  // A kistérség egy lekérdezés; ami kívül esik rajta, azt településenként kérjük.
  const all = new Map(); let total = 0;
  const load = async loc => {
    for (let page = 1, max = 1; page <= max && page <= 40; page++) {
      const d = await c.json(`${SOURCES.ingatlanbazar.home}/api/property-search?property_location=${loc}&property__2=2&limit=100&page=${page}`);
      if (page === 1) { max = Math.ceil(d.count / 100); total += d.count; }
      for (const h of d.hits) all.set(h.propertyId, map(h));
      if (!d.hits.length) break;
    }
  };
  await load(IB_SUBREGION);
  const seen = new Set([...all.values()].map(x => x.town));
  for (const t of TOWNS) if (t.ib && !seen.has(t.name)) await load(t.ib);
  return { items: [...all.values()], total };
}
