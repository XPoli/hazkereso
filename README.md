# Győri házkereső

Eladó házak Győrben és 43 környező településen, több hirdetési oldalról egy közös, szűrhető listában.

## Szerver nélkül, GitHubon

A `.github/workflows/frissites.yml` naponta háromszor lekéri a hirdetéseket, és kész, statikus oldalt tesz a `gh-pages` ágra. Azonnali frissítés: Actions → Frissítés → Run workflow.

Egyszeri beállítás: Settings → Pages → Source: „Deploy from a branch”, ág: `gh-pages`, mappa: `/ (root)`.

- Az ártörténet, a már lekért képsorok és leírások a `gh-pages` ág `state/` mappájában maradnak meg két futás között.
- Ha egy forrás nem felel, a legutóbbi jó adata marad; ha egyik sem, az oldal változatlan marad.
- Az oldal nyilvános, de `noindex` jelzéssel kéri a keresőket, hogy ne listázzák.
- Helyi próba: `npm run site`, majd a `site/` mappa kiszolgálása bármilyen statikus szerverrel.

## Indítás saját gépen

Node.js 20 vagy újabb kell hozzá, mást nem kell telepíteni.

    npm start

Ezután nyisd meg: http://localhost:3000. Az első lekérés kb. másfél-két perc. Amíg az alkalmazás fut, 6 óránként magától frissít; a „Frissítés most” gombbal bármikor kérhetsz újat.

- Más port: `PORT=8080 npm start`
- Csak lekérés, felület nélkül: `npm run refresh`, egy-egy forrásra: `node src/refresh.mjs dh oc`
- Tesztek: `npm test`

## Források

| Oldal | Módszer | Megjegyzés |
|---|---|---|
| Ingatlanbazár, Zenga | az oldal saját keresőjének JSON-válasza | a legtöbb hirdetés, telek és koordináta is van |
| Ingatlannet, Duna House | listaoldalak, településenként | |
| Otthon Centrum | listaoldalak | oldalanként csak az első 12 ház; Győrt városrészenként is lekérjük |
| GDN, HP Ingatlan | listaoldalak | kevés helyi hirdetés |
| New Life, Best Of, Raab Haus, EraLak, IC Partner | listaoldalak és adatlapok | közös rendszer (Ingatlanforrás), egy beolvasó: `ingatlanforras.mjs` |
| OTP Ingatlanpont | az oldal saját keresőjének JSON-válasza | a szerver néha félbehagyja a választ, ezért ismétlünk |
| Openhouse, Városi, Kompakt, Panoráma, Édes Otthon | listaoldalak és adatlapok | |

Az irodai adatlapokat hirdetésenként egyszer kérjük le, árváltozáskor vagy 30 nap után újra (`office.mjs`). Az **Ingatlan 4 You**, a **Stone House**, a **Tradíció**, az **Alpha Home**, az **Onix**, a **Komplex** és a **Lido Home** oldala elutasítja a gépi lekérdezést (403), ezért kimaradnak; hirdetéseik egy része a nagy oldalakon megvan.

Az **ingatlan.com**, a **Jófogás** és a **Housiko** elutasítja a gépi lekérdezést (403/429). Ezt az app nem kerüli meg, csak linket ad hozzájuk. Tartós megoldás az ő hivatalos adatkapcsolatuk vagy engedélyük lenne.

A Facebookon talált, a felhasználó által küldött házak a `src/sources/sajat.json` fájlba kerülnek kézzel (mezők: `sajat.mjs`), a hirdető neve, telefonszáma és képei nélkül. 60 nap után maguktól kikerülnek.

Az ingatlan.com házai a felhasználónak küldött hirdetésfigyelő levelekből kerülnek be: az alapadatok és a link a `src/sources/ingatlancom.json` fájlban vannak. Az oldalról semmit nem töltünk le. A `same` mező egy már meglévő hirdetés kulcsa, ha kézzel egyeztettük a két hirdetést. Az utolsó értesítő vagy ellenőrzés (`alive`) után 90 nappal a hirdetés kiesik. A `gone` mező napján a hirdetés már nem volt meg, ezért nem jelenik meg, amíg későbbi értesítő nem jön róla. Az `img` a levélben kapott kép címe változatlanul; a robot nem tölti le, csak a néző böngészője jeleníti meg. A fájlba személyes adat és követőkódos link nem kerülhet, mert a repó nyilvános. Az új levelekből `node tools/ertesitok.mjs <levelek.json>` veszi át az adatokat, naponta ütemezve.

A lekérő minden oldalnál betartja a `robots.txt`-et, és oldalanként egyszerre egy kérést küld, 0,7 mp szünettel. A lista saját használatra készült; ha nyilvánosan közzétennéd, előbb nézd meg az oldalak felhasználási feltételeit és a fotók jogait.

## Hogyan működik

- `src/config.mjs`: települések, források, frissítési idő
- `src/sources/*.mjs`: oldalanként egy adapter, mind ugyanazt az adatszerkezetet adja vissza
- `src/merge.mjs`: ismétlődő hirdetések összevonása. Biztos egyezés a közös referenciaszám; ennek híján ár, méret, telek, szobaszám, hely és szöveg alapján pontoz
- `src/refresh.mjs`: lekérés, tisztítás, ártörténet, mentés a `data/` mappába
- `src/site.mjs`: statikus oldal a `site/` mappába
- `server.mjs`, `public/index.html`: helyi szerver és felület

Ha egy oldal hibázik vagy megváltozik, a többi attól még frissül; a hibásnál a legutóbbi jó adat marad, és a lap alján látszik a hiba.

## Fotók

A kártyákon nyilakkal lehet lapozni, a képre kattintva teljes képernyős néző nyílik (nyilak, billentyűzet, ujjhúzás). A képek közvetlenül a hirdetési oldalról töltődnek be, az app nem tárolja őket. Az Ingatlannet, a Duna House, a GDN és a HP listája csak egy vagy kis képet ad, ezért ezeknél a teljes képsor az adatlapról jön: a GitHubos változatban előre, hirdetésenként egyszer, a helyi szervernél az első lapozáskor.

## Leírások

A kártyán a hirdetés eleje látszik, a „Több” felirat nyitja le a teljes szöveget (`texts/`, húsz házanként egy fájl). A telefonszámokat és e-mail-címeket kivesszük belőle. A Zenga, az Ingatlannet, a GDN és a HP listája nem ad teljes leírást, ezért az az adatlapról jön, hirdetésenként egyszer, futásonként és oldalanként legfeljebb 80 darab. Új hirdetésnél ezért néha csak a következő frissítéskor jelenik meg.

## Válogatás linkkel

A cím végére írt `#hazak=zenga:123,dh:HZ1` csak a felsorolt hirdetések házait mutatja, a megadott sorrendben. Hosszabb listát a `public/lists/<név>.json` fájlba lehet tenni, ezt a `?lista=<név>` nyitja meg. A `lists/index.json` listái a főoldalról is megnyithatók; az `order` mezős lista a saját sorrendjében indul.

## Új forrás

Hozz létre egy `src/sources/nev.mjs` fájlt, amely exportál egy `run(client)` függvényt (`{ items, total }` a visszatérési érték; a fotók `photos: [[kis kép, nagy kép], …]` alakban), és vedd fel a `SOURCES` listába.
