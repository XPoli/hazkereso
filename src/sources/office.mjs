// Ingatlanirodák saját oldalainak közös részei.
import { SOURCES } from '../config.mjs';
import { slug, text } from '../util.mjs';

const FIELDS = ['price', 'area', 'plot', 'plotGuess', 'rooms', 'year', 'condition', 'heating', 'energy', 'district', 'street', 'title', 'text', 'photos', 'photoCount'];
export const MAX_DETAILS = 200, KEEP_DAYS = 30;

/** Címkézett adat az adatlapról: „<strong>Telek:</strong> 548 m2”, „<label>Telek:</label><div>…</div>” és társaik. */
export function field(html, label) {
  const m = html.match(new RegExp(`>\\s*${label}\\s*:?\\s*</(?:label|strong|span|td|div)>\\s*(?:</td>\\s*)?(?:<(?:div|td|h5|span|strong)[^>]*>)?([\\s\\S]*?)</(?:div|td|h5|span|strong|li)>`, 'i'));
  return m ? text(m[1]) || null : null;
}
const year = s => +(String(s ?? '').match(/\b(1[789]\d\d|20[0-3]\d)\b/)?.[1] ?? 0) || null;
export { year as yearOf };

const DISTRICTS = ['Ménfőcsanak', 'Győrszentiván', 'Nádorváros', 'Révfalu', 'Kisbácsa', 'Bácsa', 'Likócs', 'Újváros', 'Gyárváros', 'Gyirmót', 'Szabadhegy',
  'Pinnyéd', 'Marcalváros', 'Adyváros', 'Belváros', 'Sziget', 'Kismegyer', 'Szitásdomb', 'Jancsifalu'];
/** Győri városrész egy rövid helymegjelölésből; ha több is szóba jön, üres marad. */
export function districtOf(s) {
  const t = '-' + slug(s).replace(/^gyor-(?=szentivan)/, 'gyor') + '-';
  const hit = DISTRICTS.filter(d => t.includes('-' + slug(d)));
  if (!hit.length && /-szentivan/.test(t)) return 'Győrszentiván';
  return hit.length === 1 ? hit[0] : null;
}
/** A leírásban csak a „Győr-Gyirmóton”, „Győr Révfalu” alakot fogadjuk el, a „Révfalu közelében” félrevezetne. */
export function districtFromText(s) {
  const found = new Set();
  for (const m of text(s).slice(0, 1500).matchAll(/Győr(?:ben)?\s?[-–,]?\s?([A-ZÁÉÍÓÖŐÚÜŰ][a-záéíóöőúüű]+)/g)) { const d = districtOf(m[1]); if (d) found.add(d); }
  return found.size === 1 ? [...found][0] : null;
}

export const blank = (s, o) => ({ ref: null, title: null, district: null, street: null, plot: null, condition: null, heating: null, energy: null, year: null,
  lat: null, lon: null, photos: [], text: '', agency: SOURCES[s].name, created: null, ...o });

/** Az adatlapot hirdetésenként egyszer kérjük le; az ár változásakor vagy 30 nap után újra. */
export async function addDetails(c, items, old, parse, get = i => c.html(i.url), now = Date.now()) {
  const prev = new Map((old ?? []).filter(i => i.det).map(i => [i.id, i])); let n = 0, bad = 0;
  const put = (i, d) => { for (const f of FIELDS) if (d[f] !== null && d[f] !== undefined && d[f] !== '' && !(Array.isArray(d[f]) && !d[f].length)) i[f] = d[f]; };
  const out = [];
  for (const i of items) {
    const p = prev.get(i.id);
    if (p && p.listPrice === i.price && now - p.det < KEEP_DAYS * 864e5) { const at = i.price; put(i, p); i.price = at ?? i.price; i.listPrice = p.listPrice; i.det = p.det; out.push(i); continue; }
    if (n < MAX_DETAILS && bad < 3) {
      n++;
      try { const lp = i.price, d = parse(await get(i), i); put(i, d); i.listPrice = lp; i.det = now; }
      catch (e) { if (e.status === 404 || e.status === 410) continue; bad++; if (p) { const at = i.price; put(i, p); i.price = at ?? i.price; } }
    }
    out.push(i);
  }
  for (const i of out) if (i.town === 'Győr' && !i.district) i.district = districtFromText((i.title ?? '') + ' ' + i.text);
  return out;
}
