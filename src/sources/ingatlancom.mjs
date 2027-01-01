// Az ingatlan.com nem engedi a gépi lekérdezést, ezért innen semmit nem töltünk le. Az adatok a felhasználónak küldött
// hirdetésfigyelő levelekből valók (ár, méret, szobaszám, link), kézzel vagy ütemezett feladattal kerülnek az ingatlancom.json fájlba.
import { readFile } from 'node:fs/promises';
import { SOURCES } from '../config.mjs';
import { normType } from '../util.mjs';

/** A levélben kapott kép. Változatlan címmel, csak a néző telefonja tölti be; a 80 képpontos bélyegképet nem nagyítjuk fel. */
const picture = u => (!u ? {} : +u.match(/\/(\d+)x\d+\//)[1] >= 300 ? { photos: [[u, u]], photoCount: 1 } : { mini: u });

/** Nem tudjuk ellenőrizni, hogy él-e még a hirdetés, ezért ennyi nappal az utolsó értesítő után kivesszük. */
export const KEEP_DAYS = 183;   // „gone”: a hirdetés ezen a napon már nem volt meg; csak egy későbbi értesítő hozza vissza
const day = s => s.replace(/(\d+)-(\d+)-(\d+)/, '$1. $2. $3.');

export function parse(feed, now = new Date()) {
  return feed.items.filter(i => !(i.gone >= i.last) && now - new Date(i.last) < KEEP_DAYS * 864e5).map(i => ({
    id: String(i.id), ref: null, url: `${SOURCES.ingatlancom.home}/${i.id}`, title: null, town: i.town, district: i.district ?? null, street: i.street ?? null,
    price: Math.round(i.price * 1e6), area: i.area, plot: i.plot ?? null, rooms: i.rooms ?? null, type: normType(i.type), condition: null, heating: null, energy: null, year: null,
    lat: null, lon: null, photos: [], photoCount: null, ...picture(i.img), text: '', created: i.first ?? null,   // csak ha „új hirdetés” levélben jött; az árváltozásból nem derül ki
    same: i.same ?? null,
    note: `Csak az ingatlan.com-on találtuk, az értesítő levelük alapján. A többi fotó és a leírás az eredeti hirdetésben van. Utolsó értesítő: ${day(i.last)} Azóta az ára változhatott, vagy el is kelhetett.`,
  }));
}
export async function run() {
  const feed = JSON.parse(await readFile(new URL('./ingatlancom.json', import.meta.url), 'utf8')), items = parse(feed);
  return { items, total: items.length, at: new Date(feed.updated).toISOString() };
}
