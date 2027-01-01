import test from 'node:test'; import assert from 'node:assert/strict';
import { build, cluster, refKey } from '../src/merge.mjs';
let n = 0; const L = (source, o = {}) => ({ source, key: `${source}:${++n}`, url: 'https://x/' + n, town: 'Győr', price: 80e6, area: 100, plot: 500, rooms: 4, text: '', ...o });
const sizes = a => cluster(a).map(g => g.length).sort().join();

test('azonos ház két oldalon', () => assert.equal(sizes([L('ingatlanbazar'), L('zenga')]), '2'));
test('más település vagy ár: külön', () => assert.equal(sizes([L('ingatlanbazar'), L('zenga', { town: 'Abda' }), L('dh', { price: 95e6 })]), '1,1,1'));
test('eltérő telek kizáró', () => assert.equal(sizes([L('ingatlanbazar'), L('zenga', { plot: 900 })]), '1,1'));
test('eltérő városrész, telek nélkül: külön', () => assert.equal(sizes([L('ingatlanbazar', { district: 'Révfalu' }), L('oc', { plot: null, district: 'Likócs' })]), '1,1'));
test('DH és OC közös referenciaszám, eltérő árral is', () => {
  assert.equal(refKey('DHZ023328'), 'HZ023328'); assert.equal(refKey('H525965'), 'H525965'); assert.equal(refKey('698106'), null);
  assert.equal(sizes([L('dh', { ref: 'HZ023328' }), L('oc', { ref: 'DHZ023328', price: 60e6 })]), '2');
});
test('egy oldalon belül csak a teljes egyezés ismétlés', () => {
  assert.equal(sizes([L('zenga'), L('zenga')]), '2'); assert.equal(sizes([L('zenga'), L('zenga', { price: 81e6 })]), '1,1');
  assert.equal(sizes([L('zenga', { plot: null }), L('zenga', { plot: null })]), '1,1');
});
test('összevonás: legolcsóbb ár, pótolt adat, árcsökkenés', () => {
  const a = L('ingatlanbazar', { condition: null, created: '2026-05-02' }), b = L('zenga', { price: 79.9e6, condition: 'Újszerű', created: '2026-04-01' });
  const [x] = build([a, b], { [b.key]: { first: '2026-05-01', prices: [['2026-05-01', 85e6], ['2026-05-09', 79.9e6]] } });
  assert.deepEqual([x.price, x.condition, x.date, x.drop.from, x.sources.length], [79.9e6, 'Újszerű', '2026-04-01', 85e6, 2]);
});
test('elérhetőség kiszedve, tulajdoni hányad felismerve', () => {
  const [x] = build([L('ingatlanbazar', { text: 'Eladó 1/2 arányú tulajdoni hányad. Hívjon: +36 30 123 4567, a@b.hu' })], {});
  assert.equal(x.share, true); assert.ok(!/4567|@/.test(x.text));
  assert.equal(build([L('zenga', { text: 'Teljes ház 1/1 tulajdon' })], {})[0].share, false);
});
test('városközépre tett hirdetés: nincs hamis távolság', () => {
  const mid = Array.from({ length: 6 }, (_, k) => L('zenga', { price: 5e7 + k * 1e7, lat: 47.6875, lon: 17.6504 })), exact = L('zenga', { price: 2e8, lat: 47.72, lon: 17.65 });
  const r = build([...mid, exact], {}); assert.ok(r.filter(x => x.price < 2e8).every(x => x.km === null)); assert.ok(r.find(x => x.price === 2e8).km > 3);
});
test('egy oldalon 1 m² eltérés még ismétlés, 2 már nem', () => {
  assert.equal(sizes([L('zenga', { area: 181 }), L('zenga', { area: 182 })]), '2'); assert.equal(sizes([L('zenga', { area: 181 }), L('zenga', { area: 183 })]), '1,1');
});

import { page, shard } from '../src/site.mjs';
test('statikus oldal: képsorok darabolása', () => {
  const { list, files, textFiles } = shard([{ id: 'a', text: '' }, { id: 'b', title: 'Cím', text: 'Leírás' }, { id: 'c', text: '' }], { a: [['k', 'n']], c: [['x', 'y']] }, { b: 'Leírás' }, 2);
  assert.deepEqual(list.map(x => x.p), [0, 0, 1]);
  assert.deepEqual(files, [{ a: [['k', 'n']], b: [] }, { c: [['x', 'y']] }]);
  assert.deepEqual(textFiles, [{ a: '', b: 'Leírás' }, { c: '' }]); assert.deepEqual(list.map(x => !!x.long), [false, true, false]);
  assert.match(page('<head><title>T</title>'), /noindex.*[\s\S]*<title>T/);
});

import { excerpt, fullText } from '../src/merge.mjs';
test('teljes szöveg: bekezdések megmaradnak, elérhetőség nem', () => {
  assert.equal(fullText('<p>Első&nbsp;sor<br />\nmásodik</p>\n<p>Hívjon: +36 30 123 4567, a@b.hu</p>'), 'Első sor\nmásodik\nHívjon: …, …');
  assert.equal(fullText('Hívjon! 20/2777237 vagy 30 123 45 67. Ár: 70 000 000 Ft, 30 000 000 Ft/telek'), 'Hívjon! … vagy …. Ár: 70 000 000 Ft, 30 000 000 Ft/telek');
  assert.equal(fullText('Sima\n\n\n\nszöveg'), 'Sima\n\nszöveg');
  assert.ok(excerpt('szó '.repeat(100)).length <= 221); assert.equal(excerpt('a\nb'), 'a b');
});

import { parse as icom } from '../src/sources/ingatlancom.mjs';
test('ingatlan.com értesítők: összevonás, megjegyzés, lejárat', () => {
  const ad = (o = {}) => ({ id: 1, first: '2026-10-01', last: '2026-10-03', price: 60, area: 100, plot: 700, rooms: 4, type: 'családi ház', town: 'Győr', ...o });
  const load = (...a) => icom({ items: a }, new Date('2026-12-20')).map(i => ({ ...i, key: `ingatlancom:${i.id}`, source: 'ingatlancom' }));
  assert.equal(load(ad({ last: '2026-05-04' })).length, 0);
  assert.deepEqual([load(ad({ gone: '2026-12-01' })).length, load(ad({ gone: '2026-10-02' })).length], [0, 1]);
  assert.deepEqual([load(ad({ last: '2026-09-01' })).length, load(ad({ last: '2026-09-01', alive: '2026-12-10' })).length], [0, 1]);
  const [own] = build(load(ad()), {}); assert.equal(own.price, 6e7); assert.match(own.text, /Utolsó értesítő: 2026\. 10\. 03\./); assert.equal(own.sources[0].url, 'https://ingatlan.com/1');
  // Nagyobb kép rendes fotó, a bélyegkép külön mezőben; más forrás fotója mellett egyik sem kell.
  const u = w => `https://ip.ingatlancdn.com/resize/office/${w}/ab/cd=`, pic = (w, ...o) => build([...o, ...load(ad({ img: u(w), same: o[0]?.key }))], {})[0];
  assert.deepEqual([pic('560x420').photos, pic('560x420').mini], [[[u('560x420'), u('560x420')]], undefined]);
  assert.deepEqual([pic('80x60').photos, pic('80x60').mini], [[], u('80x60')]);
  assert.equal(pic('80x60', L('zenga', { price: 7e7, area: 104, plot: 700, photos: [['a', 'b']] })).mini, undefined);
  // Kézzel megadott párnál az eltérő ár nem akadály, és a saját megjegyzés nem írja felül a hiányzó leírást.
  const z = L('zenga', { price: 7e7, area: 104, plot: 700, text: '' }), r = build([z, ...load(ad({ same: z.key }))], {});
  assert.equal(r.length, 1); assert.equal(r[0].id, z.key); assert.equal(r[0].price, 7e7); assert.equal(r[0].text, '');
});
