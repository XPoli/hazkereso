export const slug = s => String(s ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', aacute: 'á', eacute: 'é', iacute: 'í', oacute: 'ó', uacute: 'ú', ouml: 'ö', uuml: 'ü', odblac: 'ő', udblac: 'ű',
  Aacute: 'Á', Eacute: 'É', Iacute: 'Í', Oacute: 'Ó', Uacute: 'Ú', Ouml: 'Ö', Uuml: 'Ü', Odblac: 'Ő', Udblac: 'Ű', auml: 'ä', szlig: 'ß', ndash: '–', mdash: '—', hellip: '…', bull: '•', middot: '·',
  bdquo: '„', ldquo: '“', rdquo: '”', lsquo: '‘', rsquo: '’', laquo: '«', raquo: '»', sup2: '²', sup3: '³', deg: '°', euro: '€', frac12: '½', times: '×', plusmn: '±', shy: '' };
export const decode = s => String(s ?? '').replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]*);/gi, (m, e) => {
  if (e[0] !== '#') return ENT[e] ?? ENT[e.toLowerCase()] ?? m;
  const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : +e.slice(1);
  return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '';
});
export const text = s => decode(String(s ?? '').replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]*>/g, ' '))
  .replace(/\s+/g, ' ').trim();

/** Ugyanaz, de a bekezdéseket sortöréssel megtartja. */
const lines = s => {
  let t = String(s ?? '').replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ');
  if (/<(br|p|div|li)\b/i.test(t)) t = t.replace(/\s*\r?\n\s*/g, ' ').replace(/<br\s*\/?>|<\/(p|div|li|ul|h\d)>/gi, '\n');
  return decode(t.replace(/<[^>]*>/g, ' '));
};
export const para = s => lines(lines(s)).replace(/[^\S\n]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();

/** „114 990 000 Ft”, „62M Ft”, „55.87 millió”, „84,9M Ft” → forint */
export function parsePrice(s) {
  const t = text(s).toLowerCase();
  const m = t.match(/(\d[\d\s.,]*)\s*(mrd|milliárd|m\b|millió)?/);
  if (!m) return null;
  if (m[2]) return Math.round(parseFloat(m[1].replace(/\s/g, '').replace(',', '.')) * (/^mrd|milliárd/.test(m[2]) ? 1e9 : 1e6));
  return num(m[1].replace(/[\s.,]/g, ''));
}
export const num = v => { if (v === null || v === undefined || v === '') return null; const n = Number(v); return Number.isFinite(n) && n > 0 ? n : null; };
export const firstInt = s => num((text(s).match(/\d[\d\s]*/)?.[0] ?? '').replace(/\s/g, ''));

/** Telekméret a hirdetés szövegéből. Csak egyértelmű alakot fogad el: „2900 m²-es telek”, „telek: 620 m2”. */
export function plotFromText(s) {
  const t = text(s).toLowerCase();
  const n = '(\\d{1,3}(?:[ .]\\d{3})+|\\d{2,5})', u = '\\s*(?:m2|m²|m 2|nm|négyzetméter)';
  const m = t.match(new RegExp(`(?<![\\d.,])${n}${u}(?:[- ]?e?s)?,?\\s+(?:[a-záéíóöőúüű]+\\s+){0,2}?(?:sarok)?(?:telek|telk)`)) ||
    t.match(new RegExp(`(?:telek|telek ?méret|telekterület|telek területe|telek mérete)\\s*[:=]?\\s*${n}${u}`));
  const v = m && num(m[1].replace(/[ .]/g, ''));
  return v >= 80 && v <= 60000 ? v : null;
}

export const TYPES = ['Családi ház', 'Ikerház', 'Sorház', 'Házrész', 'Villa, kúria', 'Tanya', 'Zártkerti, nyaraló', 'Egyéb ház'];
export function normType(s) {
  const t = slug(s);
  if (!t) return null;
  if (/iker/.test(t)) return 'Ikerház';
  if (/sorhaz/.test(t)) return 'Sorház';
  if (/hazresz/.test(t)) return 'Házrész';
  if (/villa|kuria|kastely/.test(t)) return 'Villa, kúria';
  if (/tanya/.test(t)) return 'Tanya';
  if (/zartkert|nyaralo|hetvegi|udulo/.test(t)) return 'Zártkerti, nyaraló';
  if (/csaladi/.test(t)) return 'Családi ház';
  return /egyeb/.test(t) ? 'Egyéb ház' : null;
}
/** Ha az oldal nem adja meg a típust, a szöveg elejéből következtetünk; ha nem egyértelmű, üres marad. */
export const typeFromText = s => normType((text(s).slice(0, 260).match(/ikerház|sorház|házrész|családi ház|tanya/i) ?? [''])[0]);

export const CONDITIONS = ['Új építésű', 'Újszerű', 'Felújított', 'Jó állapotú', 'Átlagos', 'Felújítandó', 'Építés alatt'];
export function normCondition(s) {
  const t = slug(s);
  if (!t) return null;
  if (/epites-alatt|szerkezetkesz/.test(t)) return 'Építés alatt';
  if (/ujszeru|kivalo/.test(t)) return 'Újszerű';
  if (/felujitott/.test(t)) return 'Felújított';
  if (/felujita|felujitasra/.test(t)) return 'Felújítandó';
  if (/^uj/.test(t)) return 'Új építésű';
  if (/^jo/.test(t)) return 'Jó állapotú';
  return /atlagos|kozepes/.test(t) ? 'Átlagos' : null;
}
export const HEATINGS = ['Gáz', 'Hőszivattyú, megújuló', 'Elektromos', 'Szilárd, vegyes', 'Egyéb'];
export function normHeating(s) {
  const t = slug(s);
  if (!t || /nincs/.test(t)) return null;
  if (/hoszivattyu|geoterm|megujulo/.test(t)) return 'Hőszivattyú, megújuló';
  if (/gaz|cirko|konvektor/.test(t)) return 'Gáz';
  if (/elektromos/.test(t)) return 'Elektromos';
  if (/szen|fa-|vegyes|kalyha|kandallo/.test(t)) return 'Szilárd, vegyes';
  return 'Egyéb';
}

export function distanceKm(a, b) {
  const r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLon = (b.lon - a.lon) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}
export const day = s => /^\d{4}-\d\d-\d\d/.test(s ?? '') ? s.slice(0, 10) : null;
/** Csak http(s) link mehet tovább a felületre. */
export function absUrl(u, base) { try { const x = new URL(u, base); return /^https?:$/.test(x.protocol) ? x.href : null; } catch { return null; } }
/** Utcanévnek látszik-e (a \b nem jó ékezetes szóhatárra). */
export const isStreet = s => /\d/.test(s) || /(^|[\s-])(utca|út|tér|köz|sor|dűlő|sétány|körút|liget)(?=$|[\s.,])/i.test(s);
