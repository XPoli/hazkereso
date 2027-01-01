// Udvarias lekérő: oldalanként egy sorban, szünettel, a robots.txt betartásával.
import { DELAY_MS, USER_AGENT } from './config.mjs';

export function parseRobots(txt) {
  const groups = []; let cur = null, lastUA = false;
  for (const raw of txt.split(/\r?\n/)) {
    const m = raw.replace(/#.*/, '').trim().match(/^([a-z-]+)\s*:\s*(.*)$/i);
    if (!m) continue;
    const k = m[1].toLowerCase(), v = m[2].trim();
    if (k === 'user-agent') { if (!lastUA) groups.push(cur = { ua: [], rules: [] }); cur.ua.push(v.toLowerCase()); lastUA = true; continue; }
    lastUA = false;
    if (cur && v && (k === 'allow' || k === 'disallow')) cur.rules.push({ allow: k === 'allow', path: v });
  }
  const mine = groups.filter(g => g.ua.some(u => u !== '*' && USER_AGENT.toLowerCase().startsWith(u)));
  return (mine.length ? mine : groups.filter(g => g.ua.includes('*'))).flatMap(g => g.rules);
}
export function allowed(rules, path) {
  let best = { len: -1, allow: true };
  for (const r of rules) {
    const end = r.path.endsWith('$');
    const re = new RegExp('^' + r.path.replace(/\$$/, '').split('*').map(s => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*') + (end ? '$' : ''));
    if (re.test(path) && (r.path.length > best.len || (r.path.length === best.len && r.allow))) best = { len: r.path.length, allow: r.allow };
  }
  return best.allow;
}

const sleep = ms => new Promise(r => setTimeout(r, ms));
export class Client {
  constructor() { this.robots = new Map(); this.last = 0; this.count = 0; }
  async raw(url, opt = {}) {
    const wait = this.last + DELAY_MS - Date.now();
    if (wait > 0) await sleep(wait);
    try {
      this.count++;
      return await fetch(url, { ...opt, headers: { 'User-Agent': USER_AGENT, 'Accept-Language': 'hu', ...opt.headers }, signal: AbortSignal.timeout(40000) });
    } finally { this.last = Date.now(); }
  }
  async rules(origin) {
    if (!this.robots.has(origin)) {
      const r = await this.raw(origin + '/robots.txt');
      if (!r.ok && r.status !== 404) throw new Error(`robots.txt nem olvasható (HTTP ${r.status})`);
      this.robots.set(origin, r.ok ? parseRobots(await r.text()) : []);
    }
    return this.robots.get(origin);
  }
  async get(url, opt) {
    const u = new URL(url);
    if (!allowed(await this.rules(u.origin), u.pathname + u.search)) throw new Error('robots.txt tiltja: ' + u.pathname);
    for (let i = 0; ; i++) {
      let r;
      try { r = await this.raw(url, opt); } catch (e) { if (i < 1) { await sleep(2000); continue; } throw new Error('nem érhető el: ' + (e.cause?.code || e.message)); }
      if (r.ok) return r;
      // 403/429: az oldal nem kéri a látogatást, ezt tiszteletben tartjuk, nem próbálkozunk újra.
      if (r.status >= 500 && i < 1) { await sleep(2000); continue; }
      const e = new Error('HTTP ' + r.status); e.status = r.status; throw e;
    }
  }
  html(u) { return this.get(u).then(r => r.text()); }
  json(u, body) {
    return this.get(u, { headers: { Accept: 'application/json', ...(body && { 'Content-Type': 'application/json' }) }, ...(body && { method: 'POST', body: JSON.stringify(body) }) }).then(r => r.json());
  }
}
