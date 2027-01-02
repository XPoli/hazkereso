import test from 'node:test'; import assert from 'node:assert/strict';
import { normCondition, normHeating, normType, parsePrice, plotFromText, isStreet, absUrl } from '../src/util.mjs';
import { allowed, parseRobots } from '../src/http.mjs';
import { parse as oc } from '../src/sources/oc.mjs'; import { parse as dh } from '../src/sources/dh.mjs';
import { parse as net } from '../src/sources/ingatlannet.mjs'; import { gallery as netG } from '../src/sources/ingatlannet.mjs'; import { gallery as dhG } from '../src/sources/dh.mjs'; import { gallery as gdnG } from '../src/sources/gdn.mjs';
import { parse as gdn } from '../src/sources/gdn.mjs'; import { parse as hp } from '../src/sources/hp.mjs';
import { map as zenga } from '../src/sources/zenga.mjs'; import { clean, firstSeen } from '../src/refresh.mjs';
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

test('irodai oldalak: lista és adatlap', async () => {
  const { parseList: forras, parseDetail: forrasD } = await import('../src/sources/ingatlanforras.mjs');
  const [a] = forras(`<a href='/Elado_csaladi_haz_Gyor/165902590/'><div style='background-image:url(https://if9.ingatlanforras.hu/IngatlanKepek/1659/165902590/tn_1.jpg)'></div><h4><b>79.9</b></h4><label>Méret:</label><h5>160 m2</h5><label>Szobák:</label> <h5>5</h5></a><a href="/Elado_teglalakas_Gyor/165902591/">x</a>`, 'eralak');
  assert.deepEqual([a.id, a.price, a.area, a.rooms, a.type, a.agency, a.url], ['165902590', 79.9e6, 160, 5, 'Családi ház', 'EraLak', 'https://eralak.hu/Elado_csaladi_haz_Gyor/165902590/']);
  const d = forrasD(`<label>Telekméret:</label><div>920  m<sup>2</sup></div><div>Állapot:</div><div>Átlagos</div><div id="Leiras"><p>Tágas ház</p></div><img src='https://if9.ingatlanforras.hu/IngatlanKepek/1659/165902590/tn_2.jpg'>`, a);
  assert.deepEqual([d.plot, d.condition, d.photos[0][1]], [920, 'Átlagos', 'https://if9.ingatlanforras.hu/IngatlanKepek/1659/165902590/vizjeles_2.jpg']);

  // A keresőűrlap azonos feliratai nem számítanak.
  const oh = (await import('../src/sources/openhouse.mjs')).parseDetail(`<strong>Ingatlan állapota</strong><label>Kiváló</label><div class="params"><div><span>Ingatlan állapota:</span> Jó</div><div><span>Telek mérete:</span> 2926 m<sup>2</sup></div><div><span>Építés éve:</span> 1981</div></div><div class="side_left"><p><strong>Cím</strong></p><div class="desc"><p>Szöveg</p></div>`);
  assert.deepEqual([oh.condition, oh.plot, oh.year, oh.title], ['Jó állapotú', 2926, 1981, 'Cím']);

  const { map, readJson } = await import('../src/sources/otp.mjs');
  const o = map({ comissionId: 'M1', city: 'Győr', address: 'Győr- Szabadhegy', priceHuf: 9e7, area: 100, siteArea: 500, numberOfRooms: 4, numberOfHalfRooms: 0, yearOfConstruction: 2024, lat: 47.6, lng: 17.6, hasHiddenAddress: true, url: '/ingatlan/M1/elado-ikerhaz-9028-gyor?m=M1', images: [{ url: '/static/a.jpg' }] });
  assert.deepEqual([o.district, o.type, o.plot, o.year, o.lat, o.url], ['Szabadhegy', 'Ikerház', 500, 2024, null, 'https://www.otpip.hu/ingatlan/M1/elado-ikerhaz-9028-gyor']);
  assert.deepEqual(await readJson(new Response('{"hits":1}')), { hits: 1 });
  await assert.rejects(readJson(new Response('{"hits":{"a":"x')), /félbeszakadt/);

  const v = (await import('../src/sources/varosi.mjs')).parseList(`<article class="x"><a href="https://varos.hu/ingatlan/szep-haz"></a><h2><a title="Szép ház">x</a></h2><div class="g-color-gray-dark-v5">Győr Kisbácsa</div><div class="">Eladó családi ház, <strong>165 m<sup>2</sup></strong></div><div class="h4">99 900 000 Ft 110 000 000 Ft</div></article><article><a href="https://varos.hu/ingatlan/l"></a><div class="g-color-gray-dark-v5">Győr</div><div class="">Eladó panel lakás, <strong>5 m</strong></div></article>`, { name: 'Győr' });
  assert.deepEqual([v.length, v[0].district, v[0].price, v[0].area], [1, 'Kisbácsa', 99.9e6, 165]);
  assert.equal(oh.title && (await import('../src/util.mjs')).text('&Uacute;j &eacute;p&iacute;t&eacute;s&#369; &ndash; 90 m&sup2;'), 'Új építésű – 90 m²');
});
test('irodai adatlap: egyszer kérjük le, árváltozáskor újra', async () => {
  const { addDetails, districtOf, districtFromText } = await import('../src/sources/office.mjs'); let n = 0;
  const go = (price, old) => addDetails(null, [{ id: '1', town: 'Győr', price, photos: [] }], old, () => ({ plot: 500, text: 'Győr-Gyirmóton eladó' }), async () => { n++; return ''; });
  const a = await go(5e7), b = await go(5e7, a), c = await go(4e7, b);
  assert.deepEqual([n, b[0].plot, b[0].district, c[0].price], [2, 500, 'Gyirmót', 4e7]);
  assert.deepEqual([districtOf('Kisbácsa'), districtOf('Bácsa'), districtOf('Szentiván'), districtFromText('Révfalu közelében'), districtFromText('Győr Révfalu és Győr Likócs')], ['Kisbácsa', 'Bácsa', 'Győrszentiván', null, null]);
});
test('újonnan bekötött forrás első napja nem feladási dátum', () => {
  const x = { seen: '2027-01-01', sources: [{ s: 'otp', key: 'otp:1' }] }, h = { 'otp:1': { first: '2027-01-01' } };
  assert.deepEqual([firstSeen([x], h, { otp: '2027-01-01' })[0].seen, firstSeen([x], h, { otp: '2026-12-20' })[0].seen], [null, '2027-01-01']);
});
test('OTP: a kimaradt települést a végén újra lekérjük', async () => {
  const { run } = await import('../src/sources/otp.mjs'); let bad = 5;
  const ad = { comissionId: 'M1', city: 'Győr', address: 'Likócs', priceHuf: 9e7, area: 100, url: '/ingatlan/M1/elado-csaladi-haz', images: [] };
  const get = async u => { const t = new URL(u).searchParams.get('location'); if (t === 'Győr' && bad-- > 0) return new Response('{"hits":'); return new Response(JSON.stringify({ hits: { content: t === 'Győr' ? [ad] : [], totalPages: 1 } })); };
  const r = await run({ get }, {}); assert.deepEqual([r.items.length, r.items[0].district], [1, 'Likócs']);
  bad = 99; assert.equal((await run({ get }, { old: [{ id: 'régi', town: 'Győr' }] })).items[0].id, 'régi');
});
test('ingatlan.com értesítő levelek: adatok, kép, személyes adat nélkül', async () => {
  const { collect, parseMail, merge, dump } = await import('../tools/ertesitok.mjs');
  const img = w => `https://ip.ingatlancdn.com/resize/office/${w}/${'a'.repeat(64)}/eyJr`, a = (id, x) => `<a href="https://ingatlan.com/${id}?mbpid=77&utm_term=titok" target="_blank">${x}</a>`;
  const row = (id, loc, rest) => `<tr><td>${a(id, `<img src="${img('80x60')}" alt="Részletek">`)}</td><td>${a(id, 'Győr-Moson-Sopron megye, ' + loc)} - ${a(id, 'térkép')}</td></tr><tr>${rest.map(x => `<td>${x}</td>`).join('')}</tr>`;
  const mail = (id, sender, date, htmlBody) => JSON.stringify({ content: JSON.stringify({ id, sender, date, htmlBody }) });
  const src = [mail('m1', 'ujhirdetesek@ingatlan.com', '2027-01-02T17:10:00Z', '<p>Kedves Teszt Elek!</p>' + row(1, 'Győr (Ménfőcsanak), Szellő utca', ['<b>129.9</b> M Ft', 'családi ház', '<b>120</b> m²', '<b>1 220</b> m²', '<b>4</b>']) + row(2, 'Abda', ['<b>95</b> M Ft', 'ikerház', '<b>97</b> m²', '<b>374</b> m²', '<b>3 + 1</b>']) + row(3, 'Sopron', ['<b>95</b> M Ft', 'ikerház', '<b>97</b> m²', '<b>374</b> m²', '<b>3</b>'])),
    mail('m2', 'arfigyelo@ingatlan.com', '2027-01-03T09:00:00Z', `<table><tr><td>${a(1, `<img src="${img('560x420')}">`)}</td><td>${a(1, 'Győr-Moson-Sopron megye, Győr (Ménfőcsanak)')}</td></tr><tr><td>4 szoba</td></tr><tr><td><b>1</b><b>2</b><b>0</b> m²</td></tr></table><p>Régi ár</p><p>129,9 M Ft</p><p>Új ár</p><p><b>1</b><b>1</b><b>9</b>,<b>5</b> M Ft</p>`),
    mail('m3', 'mas@example.com', '2027-01-03T09:00:00Z', row(9, 'Győr', ['1 M Ft', 'ház', '1 m²', '1']))].join('\n');
  const mails = collect(src); assert.equal(mails.length, 2);
  const got = mails.map(parseMail); assert.deepEqual(got[0].missed, ['3']);
  assert.deepEqual(got[0].ads[0], { id: 1, first: '2027-01-02', last: '2027-01-02', price: 129.9, area: 120, plot: 1220, rooms: 4, type: 'családi ház', town: 'Győr', district: 'Ménfőcsanak', street: 'Szellő utca', img: img('80x60') });
  assert.equal(got[0].ads[1].rooms, 4);
  const feed = { updated: '2027-01-03', skip: [2], items: [] }, r = merge(feed, got.flatMap(x => x.ads));
  assert.deepEqual([r.added.length, r.changed.length, feed.items.length], [1, 1, 1]);
  const i = feed.items[0]; assert.deepEqual([i.price, i.plot, i.last, i.first, i.img], [119.5, 1220, '2027-01-03', '2027-01-02', img('560x420')]);
  assert.doesNotMatch(dump(feed), /Elek|utm_|mbpid|@/); JSON.parse(dump(feed));
});
test('saját találatok: lejárat, megszűnt hirdetés, üres fájl', async () => {
  const { parse, run } = await import('../src/sources/sajat.mjs'), i = { id: 'fb1', url: 'https://www.facebook.com/marketplace/item/1', where: 'Facebook Marketplace', added: '2027-01-02', town: 'Győr', price: 89.9, area: 100, plot: 500, rooms: 4, type: 'családi ház', text: 'Új ház.' };
  const [a] = parse({ items: [i, { ...i, id: 'fb2', gone: '2027-01-03' }] }, new Date('2027-01-10'));
  assert.deepEqual([a.id, a.price, a.plot, a.type], ['fb1', 89900000, 500, 'Családi ház']); assert.match(a.note, /^Új ház\. Te küldted/);
  assert.equal(parse({ items: [i] }, new Date('2027-04-01')).length, 0); assert.ok(Array.isArray((await run()).items));
});
test('listák: egy azonosító listánként csak egyszer, a kérdéses házak nincsenek a fő listában', async () => {
  const { readFile } = await import('node:fs/promises'), k = async n => JSON.parse(await readFile(new URL(`../public/lists/${n}.json`, import.meta.url), 'utf8')).items.flatMap(i => i.k);
  const [f, h, q, v] = await Promise.all(['hazak-2012-ota', 'hamar-koltozheto', 'telek-kerdeses', 'legjobb-vetelek'].map(k));
  for (const l of [f, h, q, v]) assert.equal(new Set(l).size, l.length);
  assert.deepEqual(q.filter(x => f.includes(x) || h.includes(x)), []);
  assert.deepEqual(v.filter(x => !f.includes(x)), []);
});
