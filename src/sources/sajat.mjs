// A felhasználó által küldött hirdetések (Facebook-csoport, Marketplace, ismerős). Kézzel kerülnek a sajat.json fájlba,
// az oldalakról semmit nem töltünk le. Nyilvános oldal: a hirdető neve, telefonszáma, fényképe nem kerülhet bele.
import { readFile } from 'node:fs/promises';
import { normType } from '../util.mjs';

/** Nem tudjuk ellenőrizni, él-e még a hirdetés, ezért ennyi nap után kivesszük. „alive”: ekkor még élt, „gone”: már nincs meg. */
export const KEEP_DAYS = 60;
const day = s => s.replace(/(\d+)-(\d+)-(\d+)/, '$1. $2. $3.');

/** Mezők: id, url, where (hol találtuk), added, town, price (M Ft), és ami ismert: district, street, area, plot, rooms, type, condition, year, heating, text. */
export function parse(feed, now = new Date()) {
  return feed.items.filter(i => !i.gone && now - new Date(i.alive ?? i.added) < KEEP_DAYS * 864e5).map(i => ({
    id: String(i.id), ref: null, url: i.url, title: i.title ?? null, town: i.town, district: i.district ?? null, street: i.street ?? null,
    price: i.price ? Math.round(i.price * 1e6) : null, area: i.area ?? null, plot: i.plot ?? null, rooms: i.rooms ?? null, type: normType(i.type ?? ''),
    condition: i.condition ?? null, heating: i.heating ?? null, energy: null, year: i.year ?? null, lat: null, lon: null, photos: [], photoCount: null,
    text: '', created: i.added, note: `${i.text ? i.text + ' ' : ''}Te küldted, innen: ${i.where}, ${day(i.added)} A képek az eredeti hirdetésben vannak.`,
  }));
}
export async function run() {
  const feed = JSON.parse(await readFile(new URL('./sajat.json', import.meta.url), 'utf8')), items = parse(feed);
  return { items, total: items.length, at: new Date(feed.updated).toISOString() };
}
