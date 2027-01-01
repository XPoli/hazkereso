// Települések: név + az Ingatlanbazár belső azonosítója (ha van ilyen).
// Új település felvételéhez elég ide egy sort írni; az URL-részlet (slug) a névből készül.
import { slug } from './util.mjs';

const T = {
  'Győr': 1260, 'Abda': 1253, 'Bezi': 0, 'Bőny': 1254, 'Börcs': 1255, 'Dunaszeg': 1256, 'Dunaszentpál': 1257,
  'Écs': 1328, 'Enese': 1258, 'Fehértó': 1230, 'Felpéc': 1386, 'Gönyű': 1259, 'Győrasszonyfa': 0,
  'Győrladamér': 1261, 'Győrság': 1331, 'Győrsövényház': 0, 'Győrszemere': 1389, 'Győrújbarát': 1262,
  'Győrújfalu': 1263, 'Győrzámoly': 1264, 'Ikrény': 1265, 'Kajárpéc': 1390, 'Kisbajcs': 1266, 'Koroncó': 1267,
  'Kunsziget': 1268, 'Lébény': 1312, 'Mezőörs': 1269, 'Mosonszentmiklós': 1318, 'Nagybajcs': 1270,
  'Nagyszentjános': 1271, 'Nyúl': 1272, 'Öttevény': 1273, 'Pannonhalma': 1334, 'Pázmándfalu': 1335, 'Pér': 1274,
  'Rábapatona': 1275, 'Ravazd': 1336, 'Rétalap': 1276, 'Sokorópátka': 1398, 'Tényő': 1400, 'Tét': 1401,
  'Töltéstava': 1277, 'Vámosszabadi': 1278, 'Vének': 0,
};
export const TOWNS = Object.entries(T).map(([name, ib]) => ({ name, slug: slug(name), ib }));
export const TOWN_BY_SLUG = new Map(TOWNS.map(t => [t.slug, t]));
export const IB_SUBREGION = 83;                         // „Győri kistérség” az Ingatlanbazáron
export const CENTER = { lat: 47.6875, lon: 17.6344 };   // Győr, belváros

// Az Otthon Centrum listaoldala csak az első 12 találatot adja, ezért Győrt városrészenként is lekérjük.
export const OC_DISTRICTS = ['menfocsanak', 'gyorszentivan', 'nadorvaros', 'revfalu', 'bacsa', 'kisbacsa', 'likocs',
  'ujvaros', 'gyarvaros', 'gyirmot', 'szabadhegy', 'pinnyed'];

export const REFRESH_HOURS = 6;
export const DELAY_MS = 700;                            // szünet két kérés között, oldalanként
export const USER_AGENT = 'HazkeresoBot/0.1 (personal house search)';

// Sorrend = elsőbbség: összevont hirdetésnél a hiányzó adatot ebben a sorrendben pótoljuk.
export const SOURCES = {
  ingatlanbazar: { name: 'Ingatlanbazár', home: 'https://ingatlanbazar.hu' },
  zenga: { name: 'Zenga', home: 'https://www.zenga.hu' },
  ingatlannet: { name: 'Ingatlannet', home: 'https://www.ingatlannet.hu' },
  dh: { name: 'Duna House', home: 'https://www.dh.hu' },
  oc: { name: 'Otthon Centrum', home: 'https://www.oc.hu' },
  gdn: { name: 'GDN Ingatlan', home: 'https://www.gdn-ingatlan.hu' },
  hp: { name: 'HP Ingatlan', home: 'https://hp-ingatlan.hu' },
  // Irodák saját oldalai. A „via” a közös beolvasó neve.
  newlife: { name: 'New Life', home: 'https://newlifegyor.hu', via: 'ingatlanforras' },
  bestof: { name: 'Best Of', home: 'https://bestofgyor.hu', via: 'ingatlanforras' },
  raabhaus: { name: 'Raab Haus', home: 'https://raabhaus.hu', via: 'ingatlanforras' },
  eralak: { name: 'EraLak', home: 'https://eralak.hu', via: 'ingatlanforras' },
  icpartner: { name: 'IC Partner', home: 'https://icgyor.ingatlan.hu', via: 'ingatlanforras' },
  otp: { name: 'OTP Ingatlanpont', home: 'https://www.otpip.hu' },
  openhouse: { name: 'Openhouse', home: 'https://oh.hu' },
  varosi: { name: 'Városi Ingatlaniroda', home: 'https://varos.hu' },
  kompakt: { name: 'Kompakt Ingatlan', home: 'https://kompaktingatlan.hu' },
  panorama: { name: 'Panoráma Ingatlan', home: 'https://www.panorama-ingatlan.hu' },
  edesotthon: { name: 'Édes Otthon', home: 'https://www.edesotthongyor.hu' },
  sajat: { name: 'Facebook, saját találat', home: 'https://www.facebook.com' },   // a felhasználó által küldött hirdetések
  ingatlancom: { name: 'ingatlan.com', home: 'https://ingatlan.com' },   // csak az értesítő levelekből
};

// Ezek elutasítják a gépi lekérdezést, ezért csak link készül hozzájuk.
export const LINK_ONLY = [
  { name: 'ingatlan.com', url: 'https://ingatlan.com/lista/elado+haz+gyor' },
  { name: 'Jófogás', url: 'https://ingatlan.jofogas.hu/gyor-moson-sopron/haz' },
  { name: 'Housiko', url: 'https://housiko.com/en-hu/buy/houses/Győr' },
];
