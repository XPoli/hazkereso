import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { REFRESH_HOURS } from './src/config.mjs';
import { absUrl } from './src/util.mjs';
import { Client } from './src/http.mjs';
import { DATA, refresh } from './src/refresh.mjs';

const PORT = +process.env.PORT || 3000, HOST = process.env.HOST || '127.0.0.1';
const PAGE = fileURLToPath(new URL('./public/index.html', import.meta.url));
let running = null, lastError = null;
const start = () => running ??= refresh().then(() => { lastError = null; }, e => { lastError = e.message; console.error(e); }).finally(() => { running = null; });
const meta = async () => { try { return JSON.parse(await readFile(DATA + 'meta.json', 'utf8')); } catch { return null; } };

// Képsorok. Ahol a lista csak egy vagy kis képet ad, az adatlapot egyszer, a képnéző megnyitásakor kérjük le.
const LAZY = new Set(['ingatlannet', 'dh', 'gdn', 'hp']), full = new Map(), clients = new Map();
let store = { at: 0, photos: {}, items: new Map() };
async function photos(id) {
  const m = await meta();
  if (m && store.at !== m.updated) {
    const [p, l] = await Promise.all(['photos.json', 'listings.json'].map(f => readFile(DATA + f, 'utf8').then(JSON.parse)));
    store = { at: m.updated, photos: p, items: new Map(l.map(i => [i.id, i])) }; full.clear();
  }
  const item = store.items.get(id), base = store.photos[id] ?? [];
  if (!item) return null;
  const [s] = item.photoKey.split(':'), src = item.sources.find(x => x.key === item.photoKey);
  if (!LAZY.has(s) || !src) return base;
  if (!full.has(id)) full.set(id, (async () => {
    if (!clients.has(s)) clients.set(s, new Client());
    const { gallery } = await import(`./src/sources/${s}.mjs`), big = gallery(await clients.get(s).html(src.url), item.photoKey.slice(s.length + 1)).filter(u => absUrl(u));
    return big.length >= base.length ? big.map(u => [u, u]) : base;
  })().catch(e => { console.error('képek:', e.message); full.delete(id); return base; }));
  return full.get(id);
}

const texts = async id => JSON.parse(await readFile(DATA + 'texts.json', 'utf8'))[id] ?? null;

createServer(async (q, r) => {
  const send = (code, type, body) => r.writeHead(code, { 'Content-Type': type + '; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' }).end(body);
  try {
    const path = q.url.split('?')[0];
    if (q.method === 'POST' && path === '/refresh') {
      // Más weboldal ne indíthasson frissítést a böngésződből.
      if (q.headers.origin && new URL(q.headers.origin).host !== q.headers.host) return send(403, 'text/plain', 'Tiltva');
      start(); return send(202, 'application/json', '{}');
    }
    if (q.method !== 'GET') return send(405, 'text/plain', 'Nem támogatott');
    if (path === '/') return send(200, 'text/html', await readFile(PAGE));
    if (path === '/meta.json') return send(200, 'application/json', JSON.stringify({ sources: {}, ...await meta(), live: true, running: !!running, lastError }));
    if (path === '/listings.json') return send(200, 'application/json', await readFile(DATA + 'listings.json').catch(() => '[]'));
    if (path === '/photos') { const p = await photos(new URL(q.url, 'http://x').searchParams.get('id')); return p ? send(200, 'application/json', JSON.stringify(p)) : send(404, 'text/plain', 'Nincs ilyen ház'); }
    if (path === '/text') { const t = await texts(new URL(q.url, 'http://x').searchParams.get('id')); return t === null ? send(404, 'text/plain', 'Nincs ilyen ház') : send(200, 'application/json', JSON.stringify(t)); }
    if (/^\/lists\/[a-z0-9-]+\.json$/.test(path)) return send(200, 'application/json', await readFile(new URL('./public' + path, import.meta.url)).catch(() => '{"items":[]}'));
    send(404, 'text/plain', 'Nincs ilyen oldal');
  } catch (e) { console.error(e); if (!r.headersSent) send(500, 'text/plain', 'Hiba'); }
}).listen(PORT, HOST, () => console.log(`Házkereső: http://localhost:${PORT}`));

const due = async () => { const m = await meta(); if (!m || Date.now() - Date.parse(m.updated) > REFRESH_HOURS * 36e5) start(); };
due(); setInterval(due, 6e5);
