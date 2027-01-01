// Ugyanaz a ház több oldalon is fent lehet. Itt lesz belőlük egy tétel, forráslistával.
import { CENTER, SOURCES } from './config.mjs';
import { distanceKm, para, slug, text } from './util.mjs';

/** A Duna House és az Otthon Centrum közös számozást használ; az OC a DH-s tételek elé „D”-t tesz. */
export const refKey = r => { const m = String(r ?? '').toUpperCase().match(/^D?([A-Z]{1,3}\d{6,7})$/); return m ? m[1] : null; };

const near = (a, b, p) => a && b && Math.abs(a - b) <= Math.max(a, b) * p;
export const words = t => {
  const w = slug(text(t)).split('-').filter(Boolean), s = new Set();
  for (let i = 0; i + 3 < w.length && s.size < 400; i++) s.add(w.slice(i, i + 4).join(' '));
  return s;
};
function similar(a, b) {
  if (a.size < 15 || b.size < 15) return null;
  let n = 0; for (const x of a) if (b.has(x)) n++;
  return n / Math.min(a.size, b.size);
}

/** Pontozás; 5 ponttól ugyanaz a ház. Ellentmondó adat (telek, városrész, távoli koordináta) kizáró. */
export function score(a, b) {
  if (a.town !== b.town || !a.price || !b.price || !a.area || !b.area) return 0;
  if (!near(a.price, b.price, 0.08) || !(near(a.area, b.area, 0.03) || Math.abs(a.area - b.area) <= 2)) return 0;
  let s = near(a.price, b.price, 0.002) ? 2 : near(a.price, b.price, 0.02) ? 1 : 0;
  s += Math.abs(a.area - b.area) < 1 ? 2 : 1;
  if (a.plot && b.plot) {
    if (near(a.plot, b.plot, 0.01)) s += 3;
    else if (!near(a.plot, b.plot, 0.06) && !a.plotGuess && !b.plotGuess) return 0;
    else s -= 1;
  }
  if (a.rooms && b.rooms) s += a.rooms === b.rooms ? 1 : Math.abs(a.rooms - b.rooms) > 1 ? -1 : 0;
  if (a.district && b.district) { if (slug(a.district) !== slug(b.district)) s -= 2; else s += 1; }
  if (a.lat && b.lat && !a.rough && !b.rough) { const d = distanceKm(a, b); if (d < 0.1) s += 2; else if (d > 4) s -= 2; }
  const t = similar(a.words, b.words);
  if (t !== null) s += t > 0.5 ? 4 : t < 0.05 ? -1 : 0;
  return s;
}

/** Ugyanazon az oldalon kétszer feladott ház: minden szám egyezik, és a telek vagy a szöveg is. */
export function repeat(a, b) {
  if (a.town !== b.town || !a.price || a.price !== b.price || !a.area || !b.area || Math.abs(a.area - b.area) > 1 || a.rooms !== b.rooms) return false;
  if (a.plot && b.plot && a.plot !== b.plot) return false;
  const t = similar(a.words, b.words);
  return t === null ? !!(a.plot && b.plot) : t > 0.8;
}

export function cluster(items) {
  const rank = Object.keys(SOURCES), groups = [], byRef = new Map(), byTown = new Map();
  for (const it of items) it.words = words(it.text?.slice(0, 3000));
  const sorted = [...items].sort((a, b) => rank.indexOf(a.source) - rank.indexOf(b.source) || (a.key < b.key ? -1 : 1));
  for (const it of sorted) {
    const rk = refKey(it.ref); let g = rk && byRef.get(rk);
    if (g?.some(x => x.source === it.source)) g = null;   // projekt: egy szám alatt több ház
    if (!g && it.same) g = groups.find(c => c.some(x => x.key === it.same)) ?? null;   // kézzel egyeztetett pár
    if (!g) {
      let best = 4.5;
      for (const c of byTown.get(it.town) ?? []) {
        // Egy oldalon belül csak a minden adatában azonos hirdetést tekintjük ismétlésnek.
        const same = c.filter(x => x.source === it.source);
        if (same.length && !same.every(x => repeat(x, it))) continue;
        const s = Math.max(...c.map(x => score(x, it)));
        if (s > best) { best = s; g = c; }
      }
    }
    if (g) g.push(it);
    else { g = [it]; groups.push(g); if (!byTown.has(it.town)) byTown.set(it.town, []); byTown.get(it.town).push(g); }
    if (rk) byRef.set(rk, g);
  }
  return groups;
}

/** Elérhetőséget nem másolunk át: az az eredeti hirdetésben van. */
export const noContact = s => s.replace(/(?:\+\s?36|\b06)[\s\d()\/.-]{7,}\d/g, '…').replace(/(?<![\d.,])(?:20|30|31|50|70)[\s/.-]{0,3}\d{3}[\s/.-]?\d{2}[\s/.-]?\d{2}(?!\d)/g, '…').replace(/\S+@\S+\.\w+/g, '…').replace(/\*\*+/g, '');
/** Csak résztulajdon eladó („1/2 arányú tulajdoni hányad”). */
export const partial = s => /\d\s*\/\s*\d+[^\s.]*\s+(?:arányú\s+|részarányú\s+)?tulajdoni\s+(?:hányad|rész|illetőség)/i.test(text(s));

/** A teljes szöveg elérhetőségek nélkül, és a kártyán látszó kivonata. */
export const fullText = s => noContact(para(s)).slice(0, 12000);
export function excerpt(full) {
  const t = full.replace(/\s+/g, ' ');
  return t.length > 220 ? t.slice(0, 220).replace(/\s\S*$/, '') + '…' : t;
}

const median = a => a.sort((x, y) => x - y)[a.length >> 1];
export function townCenters(items) {
  const m = new Map();
  for (const i of items) if (i.lat > 47 && i.lat < 48.2 && i.lon > 16.8 && i.lon < 18.5) (m.get(i.town) ?? m.set(i.town, []).get(i.town)).push(i);
  return new Map([...m].map(([t, a]) => [t, { lat: median(a.map(i => i.lat)), lon: median(a.map(i => i.lon)) }]));
}

/** Pontos cím híján az oldalak a település vagy városrész közepét adják meg: ezt a sokszor ismétlődő pontokról ismerjük fel. */
export function markRough(items) {
  const k = i => [i.source, i.town, i.lat?.toFixed(4), i.lon?.toFixed(4)].join('|'), n = new Map();
  for (const i of items) if (i.lat) n.set(k(i), (n.get(k(i)) ?? 0) + 1);
  for (const i of items) i.rough = !!i.lat && n.get(k(i)) >= 5;
}

export function build(items, history) {
  const centers = townCenters(items);
  // Néhány hirdetés koordinátája egészen máshova mutat; ezeket eldobjuk.
  items = items.map(i => (i.lat && centers.has(i.town) && distanceKm(i, centers.get(i.town)) > 10 ? { ...i, lat: null, lon: null } : i));
  markRough(items);
  return cluster(items).map(g => {
    const pick = k => g.find(i => i[k] !== null && i[k] !== undefined && i[k] !== '')?.[k] ?? null;
    // Az értesítőből ismert ár régi lehet: csak akkor számít, ha máshonnan nincs adat.
    const live = g.filter(i => !i.note), prices = (live.length ? live : g).map(i => i.price).filter(Boolean), price = prices.length ? Math.min(...prices) : null, area = pick('area');
    const sure = g.find(i => i.plot && !i.plotGuess), plot = sure?.plot ?? pick('plot');
    // Győr nagy: ott a „város közepe” félrevezető távolság lenne, inkább nem írunk semmit.
    const at = g.find(i => i.lat && !i.rough) ?? g.find(i => i.rough && i.district) ?? (g[0].town === 'Győr' ? null : centers.get(g[0].town)), dates = g.map(i => i.created).filter(Boolean).sort();
    // Árcsökkenés: a saját ártörténetünkből, illetve ha a forrás jelzi.
    const drops = g.map(i => history[i.key]?.prices).filter(p => p?.length > 1 && p.at(-1)[1] < p.at(-2)[1]);
    const full = fullText(g.reduce((b, i) => ((i.text?.length ?? 0) > b.length ? i.text : b), '') || (live.length ? '' : g[0].note));
    // Egyetlen hirdetés képsorát vesszük át (a legtöbb fotóval bírót), mert az oldalak közt ugyanazok a képek ismétlődnek.
    const ph = g.reduce((b, i) => ((i.photos?.length ?? 0) > (b.photos?.length ?? 0) ? i : b), g[0]);
    return {
      id: g[0].key, town: g[0].town, district: pick('district'), street: pick('street'), title: pick('title') && noContact(text(text(pick('title')))).slice(0, 120),
      share: g.some(i => partial(i.title + ' ' + i.text)),
      price, m2: price && area ? Math.round(price / area) : null, area, plot, plotGuess: !!plot && !sure, rooms: pick('rooms'),
      type: pick('type'), condition: pick('condition'), heating: pick('heating'), energy: pick('energy'), year: pick('year'),
      km: at ? Math.round(distanceKm(CENTER, at) * 10) / 10 : null, photos: ph.photos ?? [], mini: ph.photos?.length ? undefined : g.find(i => i.mini)?.mini, photoKey: ph.key, photoCount: Math.max(ph.photos?.length ?? 0, ph.photoCount ?? 0), more: ph.photoCount === 0 || undefined, agency: pick('agency'),
      text: excerpt(full), full,
      date: dates[0] ?? null, seen: live.map(i => history[i.key]?.first).filter(Boolean).sort()[0] ?? null,
      drop: drops.length ? { from: drops[0].at(-2)[1], on: drops[0].at(-1)[0] } : g.some(i => i.dropped) ? {} : null,
      sources: g.map(i => ({ s: i.source, url: i.url, price: i.price, key: i.key })),
    };
  });
}
