import test from 'node:test'; import assert from 'node:assert/strict';
import { normCondition, normHeating, normType, parsePrice, plotFromText, isStreet, absUrl } from '../src/util.mjs';
import { allowed, parseRobots } from '../src/http.mjs';
import { parse as oc } from '../src/sources/oc.mjs'; import { parse as dh } from '../src/sources/dh.mjs';
import { parse as net } from '../src/sources/ingatlannet.mjs'; import { gallery as netG } from '../src/sources/ingatlannet.mjs'; import { gallery as dhG } from '../src/sources/dh.mjs'; import { gallery as gdnG } from '../src/sources/gdn.mjs';
import { parse as gdn } from '../src/sources/gdn.mjs'; import { parse as hp } from '../src/sources/hp.mjs';
import { map as zenga } from '../src/sources/zenga.mjs'; import { clean } from '../src/refresh.mjs';
const esc = o => JSON.stringify(o).replace(/&/g, '&amp;').replace(/"/g, '&quot;');

test('ár', () => {
  assert.equal(parsePrice('114 990 000 Ft'), 114990000); assert.equal(parsePrice('62M Ft'), 62e6); assert.equal(parsePrice('84,9M Ft'), 84.9e6);
  assert.equal(parsePrice('55.87 millió'), 55870000); assert.equal(parsePrice('1,2 milliárd Ft'), 1.2e9); assert.equal(parsePrice('Ár egyeztetés'), null);
});
test('telek a szövegből', () => {
  assert.equal(plotFromText('A 2900 m²-es telek sík'), 2900); assert.equal(plotFromText('családi ház, 2900 m²-es telekkel!'), 2900);
  assert.equal(plotFromText('Telek: 620 m2'), 620); assert.equal(plotFromText('876 m²-es saroktelken'), 876); assert.equal(plotFromText('1 200 nm-es saját telken'), 1200);
  assert.equal(plotFromText('90 m²-es ház nagy kerttel'), null);
});
test('besorolás', () => {
  assert.equal(normCondition('Felújításra szorul'), 'Felújítandó'); assert.equal(normCondition('Felújított'), 'Felújított'); assert.equal(normCondition('Újépítésű'), 'Új építésű');
  assert.equal(normCondition('Kiváló'), 'Újszerű'); assert.equal(normHeating('Hőszivattyús fűtés'), 'Hőszivattyú, megújuló'); assert.equal(normHeating('Cirkó'), 'Gáz');
  assert.equal(normType('elado-ikerhaz'), 'Ikerház'); assert.ok(isStreet('Sport utca 51/B')); assert.ok(isStreet('Tatai út')); assert.ok(!isStreet('Likócs'));
});
test('csak http link', () => { assert.equal(absUrl('javascript:alert(1)', 'https://a.hu'), null); assert.equal(absUrl('/x', 'https://a.hu'), 'https://a.hu/x'); });
test('robots.txt', () => {
  const r = parseRobots('User-agent: GPTBot\nDisallow: /\n\nUser-agent: *\nAllow: /config/\nDisallow: /ingatlanok/kereses\nDisallow: /*+ar-\nDisallow: /x$');
  assert.ok(!allowed(r, '/ingatlanok/kereses/chunk')); assert.ok(allowed(r, '/elado/haz/gyor')); assert.ok(!allowed(r, '/gyor+elado+haz+ar-10')); assert.ok(!allowed(r, '/x')); assert.ok(allowed(r, '/xy'));
});
test('Otthon Centrum', () => {
  const rec = { reg_nr: 'H528585', rooms: '2 + 1 szoba', size: '90m²', price: '62M Ft', location: 'Győr', district: 'Ménfőcsanak', realestate_count: false, description: 'x', slogen: 'Családi ház, 2900 m²-es telekkel!', url: '/ingatlanok/H528585' };
  const d = oc(`<h1>x</h1> 73 ingatlan <i data-live-props-value="${esc({ record: rec })}"></i><a href="/ingatlanok/H528585"><img data-src="https://h/x_530x390_crop.jpg"><img data-src="https://h/y_530x390_crop.jpg"></a>`);
  assert.equal(d.total, 73); const i = d.items[0];
  assert.deepEqual([i.price, i.area, i.plot, i.rooms, i.photos.length, i.photos[0][1], i.type], [62e6, 90, 2900, 3, 2, 'https://h/x_1024x768.jpg', 'Családi ház']);
});
test('Duna House', () => {
  const o = { items: [{ referenceNumber: 'HZ000001', contractTypeName: 'Eladó', address: '9081 Győrújbarát Mélykút utca közelében', priceNumeric: '79900000', area: '118', rooms: 4, link: '/ingatlan/HZ000001/x', description: 'ikerház', images: [] }], count: 19, markerData: [{ url: '/ingatlan/HZ000001/x', coordinates: [17.6, 47.6] }] };
  const d = dh(`'${'a'.repeat(32)}': ${JSON.stringify(JSON.stringify(o))}`), i = d.items[0];
  assert.deepEqual([d.total, i.town, i.street, i.price, i.lat, i.type], [19, 'Győrújbarát', 'Mélykút utca közelében', 79.9e6, 47.6, 'Ikerház']);
  assert.throws(() => dh('<html></html>'));
});
test('Ingatlannet', () => {
  const e = { id: 1, status: 1, price: 5e7, rooms: 3, condition: 60, heating: 2, estateType: 15, areaSize: 767, buildingAreaSize: 253, plotSize: '767', address: 'Győr', url: '/elado-haz-gyor/1', createdAt: '2026-05-29 04:35:54+02' };
  const i = net(`<script id="__NEXT_DATA__" type="application/json">${JSON.stringify({ props: { pageProps: { serverEstates: [e], page: { pageCount: 9, totalCount: 142 } } } })}</script>`).items[0];
  assert.deepEqual([i.area, i.plot, i.condition, i.heating, i.type, i.created], [253, 767, 'Felújítandó', 'Gáz', 'Ikerház', '2026-05-29']);
});
test('GDN: csak eladó ház', () => {
  const b = (l) => `<div class="panel panel-success list-view-item" id="p"><a href="${l}"><img src="https://c/x.jpg"></a><ul><li><strong>Ár: </strong>44 500 000 Ft</li><li><strong>Méret: </strong>61 m<sup>2</sup></li><li><strong>Szoba: </strong>2</li></ul></div>`;
  const r = gdn(b('/ingatlan-adatlap/gyor-elado-iroda-1/') + b('/ingatlan-adatlap/gyor-elado-csaladi-haz-2/'), 'Győr');
  assert.deepEqual(r.map(i => [i.id, i.price, i.area, i.rooms]), [['2', 44.5e6, 61, 2]]);
});
test('HP', () => {
  const r = hp(`<a href='/Elado_ikerhaz_Gyor/72/' ><h4 class='x' style='y'><b>55.87</b></h4><label>Szobák:</label><h5><b>3</b></h5><label style='z'>Méret:</label><h5><b>55 m<sup>2</sup></b></h5></a><a href='/Elado_panellakas_Gyor/73/' ></a>`);
  assert.deepEqual(r.map(i => [i.id, i.town, i.price, i.rooms, i.area]), [['72', 'Győr', 55.87e6, 3, 55]]);
});
test('Zenga: cím és euró', () => {
  const a = { advertId: 9, urlSlug: 'x', address: 'Győrújfalu, Sport utca 51/B', price: 100000, currency: 'EUR', type: 1, numberOfRooms: 3, numberOfHalfRooms: 1 };
  const i = zenga(a, 363); assert.deepEqual([i.town, i.street, i.district, i.price, i.rooms], ['Győrújfalu', 'Sport utca 51/B', null, 36.3e6, 4]);
});
test('zártkert: a telekméret nem alapterület', () => {
  const i = clean({ type: 'Zártkerti, nyaraló', area: 1770, plot: null, price: 2e7 }); assert.deepEqual([i.area, i.plot], [null, 1770]);
});
test('galéria az adatlapról', () => {
  assert.deepEqual(gdnG('<a href="https://cdn.gdn-ingatlan.hu/nagy_kep/a/gdn-ingatlan-5-1.2-watermark.jpg?class=x"><img src="https://cdn.gdn-ingatlan.hu/nagy_kep/a/gdn-ingatlan-6-1.2-watermark.jpg">', '5'), ['https://cdn.gdn-ingatlan.hu/nagy_kep/a/gdn-ingatlan-5-1.2-watermark.jpg']);
  assert.equal(dhG('"https://cdn2.fs2.matrixhu.com/s/fileID/a/fileVersionID/propertyPageImagePortalNoCrop/fileVersionForceKey/b" "https://cdn2.fs2.matrixhu.com/s/fileID/a/fileVersionID/propertyListCard/fileVersionForceKey/b"').length, 1);
});
test('Zenga: nagy kép', () => assert.deepEqual(zenga({ address: 'Győr', thumbnails: ['https://i/a-1-t1.webp'], urlSlug: 'x' }).photos, [['https://i/a-1-t1.webp', 'https://i/a-1-k6.webp']]));
test('Ingatlannet galéria', () => assert.deepEqual(netG(`<script id="__NEXT_DATA__">${JSON.stringify({ props: { pageProps: { data: { data: { pictures: ['https://p/1.jpg', 'https://p/2.jpg'] } } } } })}</script>`), ['https://p/1.jpg', 'https://p/2.jpg']));

import { body as zengaB } from '../src/sources/zenga.mjs'; import { body as gdnB } from '../src/sources/gdn.mjs'; import { body as hpB } from '../src/sources/hp.mjs'; import { body as netB } from '../src/sources/ingatlannet.mjs';
test('leírás az adatlapról', () => {
  assert.equal(zengaB('{"description":"Szép ház"}'), 'Szép ház'); assert.equal(zengaB('{}'), '');
  assert.equal(gdnB('<h4>Részletes leírás</h4><div class="panel-body">Szép<br />ház</div>'), 'Szép<br />ház');
  assert.equal(hpB('<div id="Leiras"><p>Szép ház</p></div>'), '<p>Szép ház</p>');
  assert.equal(netB(`<script id="__NEXT_DATA__">${JSON.stringify({ props: { pageProps: { data: { data: { description: { aboutTheProperty: 'Szép ház' } } } } } })}</script>`), 'Szép ház');
});
