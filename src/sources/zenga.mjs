import { SOURCES, TOWNS } from '../config.mjs';
import { absUrl, day, isStreet, normType, num } from '../util.mjs';

const TYPE = { 1: 'családi ház', 2: 'ikerház', 82: 'sorház', 5: 'házrész', 3: 'kúria', 4: 'villa', 6: 'egyéb ház', 55: 'tanya' };
export function map(a, eur) {
  const [town, ...rest] = a.address.split(',').map(s => s.trim());
  const cur = a.currency === 'HUF' ? 1 : a.currency === 'EUR' ? eur : null;
  return {
    id: String(a.advertId), ref: null, url: `${SOURCES.zenga.home}/ingatlan/${encodeURIComponent(a.urlSlug)}/${a.advertId}`,
    title: null, town, district: rest.find(s => !isStreet(s)) || null, street: rest.find(s => isStreet(s)) || null,
    price: cur && num(a.price) ? Math.round(a.price * cur) : null, area: num(a.floorAreaSize), plot: num(a.plotAreaSize),
    rooms: (a.numberOfRooms || 0) + (a.numberOfHalfRooms || 0) || null, type: normType(TYPE[a.type]), condition: null, heating: null,
    energy: a.energyRating || null, year: num(a.yearOfConstruction), lat: num(a.addressMapParams?.lat), lon: num(a.addressMapParams?.long),
    photos: (a.thumbnails ?? [a.picture]).filter(u => absUrl(u)).map(u => [u, u.replace(/-[a-z]\d\.webp$/, '-k6.webp')]), text: '', created: day(a.createDate),
  };
}
/** A keresési találatban nincs leírás, az adatlap JSON-jában van. */
export const pageUrl = (url, id) => `${SOURCES.zenga.home}/api/rels/v1/adverts/${id}`;
export const body = json => JSON.parse(json).description ?? '';
export async function run(c) {
  const H = SOURCES.zenga.home, all = new Map(); let total = 0;
  const eur = (await c.json(H + '/api/rels/v1/adverts/params')).exchangeRates?.find(r => r.currency === 'EUR')?.rate ?? null;
  for (let page = 1, max = 1; page <= max && page <= 40; page++) {
    const { result: r } = await c.json(H + '/api/rels/v1/adverts/search', {
      pageSize: 100, page, agency: null, textSearch: '', ppcAdvertId: null,
      searchObject: { saleType: 'SALE', category: 'haz', cities: TOWNS.map(t => t.slug), keywords: [] },
    });
    if (page === 1) { max = r.totalPage; total = r.totalCount; }
    for (const a of r.items) if (a.jsonSubType === 'AdvertCard' && a.status === 'ACTIVE') all.set(a.advertId, map(a, eur));
  }
  return { items: [...all.values()], total };
}
