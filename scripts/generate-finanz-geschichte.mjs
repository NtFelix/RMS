/**
 * Zeichnet die Pixel-Geschichte der Seite "Finanzverwaltung" und legt die Bilder neben die Komponente.
 *
 *   node scripts/generate-finanz-geschichte.mjs
 *
 * Ein Lauf zeichnet beide Fassungen: die Nacht für das dunkle Design, den Tag für das helle nach tag/.
 *
 * Ein Pixel im Bild ist ein Kunstpixel; vergrößert wird erst im Browser. Oben steht je Monat ein Haus, so hoch wie die
 * Einnahmen, darunter ein Keller, so tief wie die Ausgaben. Beides kommt aus buchungen.json, der gleichen Datei wie die
 * Zahlen auf der Seite. Eine Rohrpost führt durch das Erdreich in die Räume und unten aus der Insel hinaus.
 * Ohne Abhängigkeiten und ohne echten Zufall: gleicher Code, gleiche Dateien.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { deflateSync, crc32 } from 'node:zlib';

const ZIEL = fileURLToPath(new URL('../app/modern/components/finanz-geschichte/', import.meta.url));
const lies = (name) => JSON.parse(readFileSync(ZIEL + name, 'utf8'));

// Maße, die auch die Seite braucht, um Knöpfe und das leuchtende Rohr über das Bild zu legen
const SZENE = lies('szene.json');
const MONATE = lies('buchungen.json').map(({ buchungen }) => {
  const summe = (vorzeichen) => buchungen.reduce((s, b) => s + Math.max(0, vorzeichen * b.betrag), 0);
  return { einnahmen: summe(1), ausgaben: summe(-1) };
});

/** Mit --tag entstehen die Bilder für das helle Design. Gleiche Zeichnung, andere Farben, Sonne statt Mond. */
const TAG = process.argv.includes('--tag');
const je = (nacht, tag) => (TAG ? tag : nacht);

const NACHT = '#0a0f22';
const NACHT_HELL = '#1d2a42';
const SCHIEFER = '#2c3e50';
const SCHIEFER_HELL = '#43566a';
const STAHL = '#5c6f84';
const STAHL_HELL = '#7d8fa2';
const STEIN = '#94a5b6';
const STEIN_HELL = '#b3c0cc';
const NEBEL = '#cad4dc';
const KREIDE = '#f1f3f3';
const WEISS = '#ffffff';
const LICHT = '#ffdc93';
const LICHT_TIEF = '#f7c062';
const HAUT = '#e6c3a6';

/** Je Bild (ohne Nummer): Nachtfarbe zu Tagfarbe. Gilt nur mit --tag. */
const UNTERSEITE_TAG = { '#26364a': '#a3b1be', [NACHT_HELL]: '#8c9cac', [SCHIEFER_HELL]: STAHL, '#26334f': WEISS, '#1a2540': '#c9d6e1' };
const TAGFARBEN = {
  strasse: {
    // ferne Straße, Erdkante, Kellerübergang
    '#81939e': STAHL, '#5e7280': '#e6ecf0', '#3b4e5c': '#c9d3db', '#26314e': '#a5b3c1', '#0b1022': '#7b8c9d', '#4e5a6e': '#6d8095', '#677488': '#a5b3c1',
    // Fassaden: je Wand, Seite, Fuge
    '#4c5467': '#d5dde4', '#353e50': '#b3bfca', '#3f485a': '#c6d0d9', '#47596d': '#b7c4cf', '#324356': '#98a8b6', '#3c4e61': '#a8b6c3',
    '#5b6b7c': '#eef2f5', '#41505f': NEBEL, '#4e5d6d': '#dde4e9', '#3f4f65': '#a9b8c5', '#2d3b52': '#8898a8', '#34445a': '#99a9b7',
    // Dach, Fenster, Tür
    '#242f47': '#4c5f74', '#354258': '#3f5166', '#b6b8be': '#8c9cac', '#1b253d': '#f8f9f9', '#28364e': '#7f93a8', '#656e78': '#f8f9f9', '#6c7489': '#8797a8',
    // Keller
    '#aab4be': WEISS, '#a0a5a7': '#e6ecf0', '#7b8089': '#b9c5d0', '#3c4550': STAHL,
  },
  schacht: { [NACHT]: STAHL, [SCHIEFER_HELL]: '#6d8095' },
  maschinenraum: { [NACHT]: SCHIEFER },
  unterseite: UNTERSEITE_TAG,
  'unterseite-schmal': UNTERSEITE_TAG,
};

// Fünf Schichten Erdreich, nach unten heller. Die Farben stehen auch in finanz-geschichte.module.css (.schicht0 bis 4).
const SCHICHT = je(['#11172c', '#161e36', '#1b2740', '#22314a', '#2c3e50'], ['#8c9cac', '#95a5b4', '#9eadbb', '#a7b5c2', '#b0bdc9']);
const KRUME_HELL = je(['#28324f', '#2c3854', '#34435d', '#3d4f66', '#4a5e74'], ['#a0aebc', '#a9b6c3', '#b2beca', '#bbc6d1', '#c5cfd8']);
const KRUME_DUNKEL = je(['#0a0f22', '#0e1529', '#131c33', '#19253c', '#213043'], ['#7b8c9d', '#8495a5', '#8d9dad', '#96a5b4', '#9fadbb']);

const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]].map((z) => z.map((n) => (n + 0.5) / 16));
const mod = (n, m) => ((n % m) + m) % m;
const raster = (x, y) => BAYER[mod(y, 4)][mod(x, 4)];

/** Fester Zufall (mulberry32), damit die Dateien reproduzierbar bleiben. */
function wuerfel(saat) {
  return () => {
    saat = (saat + 0x6d2b79f5) | 0;
    let t = Math.imul(saat ^ (saat >>> 15), 1 | saat);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

class Bild {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.farben = [null];
    this.daten = new Uint8Array(w * h);
  }

  punkt(x, y, farbe) {
    x = Math.floor(x);
    y = Math.floor(y);
    if (!farbe || x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    let i = this.farben.indexOf(farbe);
    if (i < 0) i = this.farben.push(farbe) - 1;
    this.daten[y * this.w + x] = i;
  }

  flaeche(x, y, w, h, farbe) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.punkt(x + i, y + j, farbe);
  }

  rahmen(x, y, w, h, farbe) {
    this.flaeche(x, y, w, 1, farbe);
    this.flaeche(x, y + h - 1, w, 1, farbe);
    this.flaeche(x, y, 1, h, farbe);
    this.flaeche(x + w - 1, y, 1, h, farbe);
  }

  /** Kasten mit Rand. */
  kasten(x, y, w, h, farbe, rand) {
    this.flaeche(x, y, w, h, farbe);
    this.rahmen(x, y, w, h, rand);
  }

  kreis(cx, cy, r, farbe, schatten) {
    for (let y = -r; y <= r; y++) {
      for (let x = -r; x <= r; x++) {
        if (Math.hypot(x, y) > r + 0.2) continue;
        const imSchatten = schatten && (x + y) / (2 * r) + (raster(cx + x, cy + y) - 0.5) * 0.5 > 0.15;
        this.punkt(cx + x, cy + y, imSchatten ? schatten : farbe);
      }
    }
  }

  /** Kleines Motiv aus Textzeilen, je Zeichen eine Farbe. */
  motiv(x, y, zeilen, farben) {
    zeilen.forEach((zeile, j) => [...zeile].forEach((z, i) => farben[z] && this.punkt(x + i, y + j, farben[z])));
  }

  png() {
    const block = (typ, inhalt) => {
      const koerper = Buffer.concat([Buffer.from(typ, 'latin1'), inhalt]);
      const kopf = Buffer.alloc(4);
      const pruef = Buffer.alloc(4);
      kopf.writeUInt32BE(inhalt.length);
      pruef.writeUInt32BE(crc32(koerper) >>> 0);
      return Buffer.concat([kopf, koerper, pruef]);
    };
    if (this.farben.length > 256) throw new Error('Zu viele Farben für ein Palettenbild');
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(this.w, 0);
    ihdr.writeUInt32BE(this.h, 4);
    ihdr.set([8, 3, 0, 0, 0], 8);
    const palette = Buffer.from(this.farben.flatMap((f) => (f ? [1, 3, 5].map((i) => parseInt(f.slice(i, i + 2), 16)) : [0, 0, 0])));
    const zeilen = Buffer.alloc((this.w + 1) * this.h);
    for (let y = 0; y < this.h; y++) zeilen.set(this.daten.subarray(y * this.w, (y + 1) * this.w), y * (this.w + 1) + 1);
    return Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      block('IHDR', ihdr),
      block('PLTE', palette),
      block('tRNS', Buffer.from([0])),
      block('IDAT', deflateSync(zeilen, { level: 9 })),
      block('IEND', Buffer.alloc(0)),
    ]);
  }

  speichere(name) {
    const tagfarben = (TAG && TAGFARBEN[name.replace(/-\d$/, '')]) || {};
    this.farben = this.farben.map((farbe) => tagfarben[farbe] ?? farbe);
    writeFileSync(`${ZIEL}${je('', 'tag/')}${name}.png`, this.png());
  }
}

/** Stufen einer Farbreihe, an den Grenzen gerastert statt weich verlaufend. */
function verlauf(farben, anteil, x, y) {
  const stelle = Math.min(Math.max(anteil, 0), 0.9999) * (farben.length - 1);
  const i = Math.floor(stelle);
  return farben[i + (stelle - i > raster(x, y) ? 1 : 0)];
}

/* ---------- Wiederkehrende Motive ---------- */

const KATZE_LIEGT = [
  '.................#..#.',
  '..##.............####.',
  '.#..#...........######',
  '.#..............#o##o#',
  '.#.......#####..######',
  '.##....##############.',
  '..##.################.',
  '...##################.',
  '....################..',
  '....################..',
  '....####.......##.##..',
];
const KATZE_SITZT = ['..#..#.', '..####.', '..#o#o.', '..####.', '.#####.', '######.', '######.', '######.', '#.####.', '##.##..'];
const KATZE_DRINNEN = { '#': NACHT_HELL, o: LICHT };
const KATZE_DRAUSSEN = { '#': NACHT, o: LICHT };

const ROHR = je({ kante: STAHL_HELL, innen: NACHT, glanz: SCHIEFER_HELL }, { kante: STAHL, innen: '#3a4b5f', glanz: '#4f6277' });

function rohrSenkrecht(b, x, y, h, w = 9) {
  const l = x - (w - 1) / 2;
  b.flaeche(l, y, w, h, ROHR.kante);
  b.flaeche(l + 1, y, w - 2, h, ROHR.innen);
  b.flaeche(l + 2, y, 1, h, ROHR.glanz);
  b.flaeche(l + w - 1, y, 1, h, STAHL);
}

function rohrWaagerecht(b, x, y, w, h = 9) {
  const t = y - (h - 1) / 2;
  b.flaeche(x, t, w, h, ROHR.kante);
  b.flaeche(x, t + 1, w, h - 2, ROHR.innen);
  b.flaeche(x, t + 2, w, 1, ROHR.glanz);
  b.flaeche(x, t + h - 1, w, 1, STAHL);
}

function flansch(b, x, y, w = 17) {
  const l = x - (w - 1) / 2;
  b.flaeche(l, y, w, 5, STEIN);
  b.flaeche(l, y, w, 1, NEBEL);
  b.flaeche(l, y + 4, w, 1, STAHL);
  for (const d of [2, w - 3]) b.punkt(l + d, y + 2, SCHIEFER);
}

function mensch(b, x, y, haar, jacke, { arm, sitzt } = {}) {
  if (!sitzt) {
    b.flaeche(x, y - 7, 2, 7, SCHIEFER);
    b.flaeche(x + 4, y - 7, 2, 7, SCHIEFER);
    b.flaeche(x - 1, y - 1, 3, 1, NACHT);
    b.flaeche(x + 4, y - 1, 3, 1, NACHT);
  }
  const o = sitzt ? y : y - 7;
  b.flaeche(x - 1, o - 10, 8, 10, jacke);
  b.flaeche(x, o - 16, 6, 6, HAUT);
  b.flaeche(x - 1, o - 18, 8, 3, haar);
  b.flaeche(x - 1, o - 16, 1, 3, haar);
  b.punkt(x + 2, o - 14, NACHT);
  b.punkt(x + 5, o - 14, NACHT);
  if (arm === 'rechts') {
    b.flaeche(x + 6, o - 8, 6, 2, jacke);
    b.flaeche(x + 12, o - 8, 2, 2, HAUT);
  }
  if (arm === 'links') {
    b.flaeche(x - 6, o - 8, 6, 2, jacke);
    b.flaeche(x - 8, o - 8, 2, 2, HAUT);
  }
  if (arm === 'oben') {
    b.flaeche(x + 6, o - 14, 2, 6, jacke);
    b.flaeche(x + 6, o - 16, 2, 2, HAUT);
  }
}

function pflanze(b, x, y) {
  b.flaeche(x - 4, y - 7, 9, 7, STEIN);
  b.flaeche(x - 5, y - 8, 11, 2, NEBEL);
  b.kreis(x, y - 14, 6, STAHL_HELL, STAHL);
  b.kreis(x - 4, y - 18, 3, STEIN, STAHL_HELL);
  b.kreis(x + 4, y - 20, 3, STEIN, STAHL_HELL);
}

function kiste(b, x, y, w, h) {
  b.kasten(x, y - h, w, h, STEIN, STAHL);
  b.flaeche(x + w / 2 - 2, y - h, 4, h, STEIN_HELL);
  b.flaeche(x + w / 2 - 2, y - h, 4, 1, STAHL);
}

function boden(b, y, farbe = NEBEL, fuge = STEIN_HELL) {
  b.flaeche(0, y, b.w, b.h - y, farbe);
  for (let x = 0; x < b.w; x += 16) {
    b.flaeche(x, y, 8, 3, fuge);
    b.flaeche(x + 8, y + 3, 8, b.h - y - 3, fuge);
  }
  b.flaeche(0, y, b.w, 1, STAHL_HELL);
}

function wolke(b, x, y, w, hell, dunkel) {
  for (const [dx, dy, r] of [[0, 0, 0.16], [0.2, -0.07, 0.22], [0.45, -0.1, 0.27], [0.7, -0.03, 0.2], [0.88, 0.02, 0.13]]) {
    const radius = Math.round(r * w);
    for (let j = -radius; j <= radius; j++) {
      for (let i = -radius; i <= radius; i++) {
        if (Math.hypot(i, j) > radius || y + dy * w + j > y + w * 0.1) continue;
        const unten = y + dy * w + j > y + w * 0.04 - raster(i, j) * w * 0.06;
        b.punkt(x + dx * w + i, y + dy * w + j, unten ? dunkel : hell);
      }
    }
  }
}

function krume(b, saat, anzahl, hell, dunkel, y0 = 0, y1 = b.h) {
  const z = wuerfel(saat);
  for (let i = 0; i < anzahl; i++) b.flaeche(z() * b.w, y0 + z() * (y1 - y0), 1 + Math.floor(z() * 3), 1, z() > 0.5 ? hell : dunkel);
  for (let i = 0; i < anzahl / 22; i++) {
    const x = z() * b.w;
    const y = y0 + 4 + z() * (y1 - y0 - 8);
    b.flaeche(x, y, 6, 3, hell);
    b.flaeche(x + 1, y - 1, 4, 1, hell);
    b.flaeche(x + 1, y, 3, 1, STAHL);
  }
}

/* ---------- Straße: zwölf Monate, Einnahmen über der Erde, Ausgaben im Keller ---------- */

/** Haus am Horizont, Giebel von vorn. */
function fernesHaus(b, x, first, halb, muster, [fensterX, fensterY, licht], grund) {
  const f = je(
    { wand: ['#4c576d', '#3e4a60'], dach: '#3e4a60', dachS: '#354157', licht: '#6c7489', muster: '#444f65', rahmen: '#5b657c', glas: '#354157', glasH: '#5b657c' },
    { wand: ['#d3dde5', '#c6d1db'], dach: '#bcc9d4', dachS: '#b0bfcb', licht: '#eef3f6', muster: '#c9d5de', rahmen: '#eef3f6', glas: '#a9bac8', glasH: '#dfe8ee' },
  );
  for (let dx = -halb; dx <= halb; dx++) {
    const o = first + Math.floor(Math.abs(dx) / 3);
    const wand = Math.abs(dx) <= halb - 5;
    for (let y = o; y < (wand ? grund : o + 4); y++) {
      const t = y - o;
      let c = f.wand[0];
      if (t === 0) c = f.licht;
      else if (t < 4) c = t === 3 ? f.dachS : f.dach;
      else if (t < 6) c = f.wand[1];
      else if (muster === 'ziegel' && mod(y, 4) === 0 && mod(x + dx + (mod(y, 8) ? 0 : 4), 8) < 5) c = f.muster;
      else if (muster === 'bretter' && mod(dx, 6) === 0) c = f.muster;
      b.punkt(x + dx, y, c);
    }
  }
  const l = x + fensterX - 4;
  const o = first + fensterY;
  b.flaeche(l - 1, o - 1, 10, 12, f.rahmen);
  b.flaeche(l, o, 8, 10, licht ? '#ffdc93' : f.glas);
  if (licht) b.flaeche(l, o + 5, 8, 5, '#f7c062');
  else for (let i = 0; i < 4; i++) b.punkt(l + 4 - i, o + i + 1, f.glasH);
  b.flaeche(l + 3, o, 1, 10, f.rahmen);
  b.flaeche(l, o + 4, 8, 1, f.rahmen);
  b.flaeche(l - 2, o + 11, 12, 1, f.licht);
}

function monatshaus(b, i, mitte, hoehe, grund) {
  const HALB = 17;
  const first = grund - hoehe;
  const [wand, wandDunkel, muster] = [['#4c5467', '#353e50', '#3f485a'], ['#47596d', '#324356', '#3c4e61'], ['#5b6b7c', '#41505f', '#4e5d6d'], ['#3f4f65', '#2d3b52', '#34445a']][(i * 3 + 1) % 4];
  for (let dx = -HALB; dx <= HALB; dx++) {
    const o = first + Math.floor(Math.abs(dx) / 1.5);
    for (let y = o; y < (Math.abs(dx) <= HALB - 3 ? grund : o + 4); y++) {
      let c = wand;
      if (y === o) c = dx < 0 ? '#b6b8be' : '#354258';
      else if (y - o < 4) c = '#242f47';
      else if (dx > HALB - 7) c = wandDunkel;
      else if (mod(y, 4) === 0 && mod(dx + (mod(y, 8) ? 0 : 3), 7) < 4) c = muster;
      b.punkt(mitte + dx, y, c);
    }
  }
  for (let y = first + 18, stock = 0; y < grund - 12; y += 13, stock++) {
    for (const d of [-9, 3]) {
      // Nachts sind drei von vier Fenstern hell, tagsüber eins von vier
      const an = ((i * 7 + stock * 5 + (d > 0 ? 3 : 0)) % 4 === 0) === TAG;
      const x = mitte + d;
      b.flaeche(x - 1, y - 1, 8, 9, '#1b253d');
      b.flaeche(x, y, 6, 7, an ? '#ffdc93' : '#28364e');
      if (an) b.flaeche(x, y + 4, 6, 3, '#f7c062');
      b.flaeche(x + 3, y, 1, 7, an ? '#656e78' : '#1b253d');
    }
  }
  b.flaeche(mitte - 3, grund - 9, 7, 9, '#1b253d');
  b.flaeche(mitte - 2, grund - 8, 5, 8, je('#656e78', '#5f7287'));
  if (i % 4 === 2) {
    b.flaeche(mitte + 7, first - 3, 5, 12, '#353e50');
    b.flaeche(mitte + 6, first - 4, 7, 2, '#6c7489');
  }
}

function monatskeller(b, i, mitte, tiefe, grund) {
  const HALB = 17;
  b.flaeche(mitte - HALB + 2, grund + 1, 2 * HALB - 3, tiefe, '#aab4be');
  b.flaeche(mitte - HALB + 4, grund + 2, 2 * HALB - 7, Math.max(tiefe - 3, 2), '#a0a5a7');
  for (let y = grund + 2; y < grund + tiefe - 1; y++) {
    for (let x = mitte - HALB + 4; x < mitte + HALB - 3; x++) if ((y - grund) / 60 > raster(x, y)) b.punkt(x, y, '#7b8089');
  }
  if (tiefe <= 16) return;
  for (let y = grund + 12; y < grund + tiefe - 4; y += 11) {
    b.flaeche(mitte - 11, y, 22, 1, '#3c4550');
    for (let k = 0; k < 5; k++) b.flaeche(mitte - 10 + k * 4, y - 4, 3, 4, je(['#4c5467', '#e0e2e3', '#47596d'], ['#66798d', NEBEL, '#7f93a8'])[(k + i) % 3]);
  }
}

function nachthimmel(b, z, grund) {
  for (let i = 0; i < 46; i++) b.punkt(z() * b.w, z() * 58, ['#7c8ca2', '#c8d2dd', '#55657e'][Math.floor(z() * 3)]);
  for (let j = -17; j <= 17; j++) {
    for (let i = -17; i <= 17; i++) if (Math.hypot(i, j) <= 17 && !(j > 2 && mod(j, 4) === 0)) b.punkt(96 + i, grund - 34 + j, '#ffe3a6');
  }
  wolke(b, 250, 40, 44, '#4c586f', '#424f66');
}

/** Sonne, Vögel und Wolken. Die Sonne steht höher als der Mond, damit sie nicht hinter dem Betrag am Januar liegt. */
function tageshimmel(b) {
  for (const [x, y] of [[196, 20], [208, 14], [219, 22], [430, 16], [441, 22]]) b.motiv(x - 3, y - 2, ['.#...#.', '#.#.#.#', '...#...'], { '#': STAHL });
  for (let j = -17; j <= 17; j++) {
    for (let i = -17; i <= 17; i++) if (Math.hypot(i, j) <= 17) b.punkt(98 + i, 19 + j, (i + j) / 34 + (raster(i, j) - 0.5) * 0.4 > 0.3 ? LICHT_TIEF : LICHT);
  }
  wolke(b, 262, 22, 44, WEISS, '#dbe4ec');
  wolke(b, 486, 26, 34, WEISS, '#dbe4ec');
}

function zeichneStrasse() {
  const { breite, hoehe, grund, skala, ersterMonat, abstand, sammelrohr, rohrVersatz } = SZENE;
  const ERDE_BIS = 268;
  const b = new Bild(breite, hoehe);
  const himmel = je(
    ['#1e2a45', '#28364f', '#3a475e', '#555f76', '#767c8f', '#9ea3ad', '#c3c6c7'],
    ['#bfd2e2', '#c6d7e5', '#cedde9', '#d7e3ec', '#e1eaf0', '#eaf0f3', '#f1f3f3'],
  );
  for (let y = 0; y < ERDE_BIS; y++) {
    for (let x = 0; x < breite; x++) b.punkt(x, y, verlauf(himmel, y / (grund - 8), x, y));
  }
  const z = wuerfel(11);
  if (TAG) tageshimmel(b);
  else nachthimmel(b, z, grund);
  [[14, 122, 60], [104, 130, 56], [196, 118, 62], [300, 128, 58], [398, 116, 60], [500, 126, 58], [604, 118, 62]].forEach(([x, first, halb], i) =>
    fernesHaus(b, x, first, halb, i % 2 ? 'bretter' : 'ziegel', i % 2 ? [-14, 26, false] : [16, 28, je(true, false)], grund),
  );

  for (let y = grund; y < ERDE_BIS; y++) {
    for (let x = 0; x < breite; x++) {
      const erde = verlauf(je(['#303b4d', '#283247', '#202840', '#181f35', '#11172c'], ['#aab7c4', '#a3b1be', '#9baab8', '#94a4b3', '#8c9cac']), (y - grund - 3) / (ERDE_BIS - grund - 3), x, y);
      b.punkt(x, y, y === grund ? '#5e7280' : y < grund + 3 ? '#3b4e5c' : erde);
    }
  }
  for (let i = 0; i < 260; i++) b.flaeche(z() * breite, grund + 7 + z() * (ERDE_BIS - grund - 9), 1 + Math.floor(z() * 3), 1, z() > 0.5 ? je('#3e495b', '#b9c5cf') : je('#181f35', '#8293a4'));
  for (let i = 0; i < 14; i++) {
    const x = z() * breite;
    const y = grund + 34 + z() * 34;
    b.flaeche(x, y, 5, 3, '#4e5a6e');
    b.flaeche(x + 1, y - 1, 3, 1, '#677488');
  }

  MONATE.forEach(({ einnahmen, ausgaben }, i) => {
    const mitte = ersterMonat + i * abstand;
    monatshaus(b, i, mitte, Math.round(einnahmen * skala), grund);
    monatskeller(b, i, mitte, Math.round(ausgaben * skala), grund);
  });
  b.motiv(ersterMonat + 2 * abstand - 10, grund - Math.round(MONATE[2].einnahmen * skala) - 10, KATZE_LIEGT, { '#': '#13192e', o: '#ffdc93' });
  b.flaeche(0, grund, breite, 1, '#81939e');

  // Übergang in die erste Erdschicht, davor die Sammelleitung
  for (let y = 240; y < hoehe; y++) for (let x = 0; x < breite; x++) if ((y - 240) / 22 > raster(x, y)) b.punkt(x, y, SCHICHT[0]);
  const k = wuerfel(3);
  for (let i = 0; i < 60; i++) b.flaeche(k() * breite, 264 + k() * 30, 1 + Math.floor(k() * 3), 1, k() > 0.5 ? '#26314e' : '#0b1022');
  MONATE.forEach(({ ausgaben }, i) => {
    const mitte = ersterMonat + i * abstand;
    const oben = grund + 1 + Math.round(ausgaben * skala);
    rohrSenkrecht(b, mitte + rohrVersatz + 1, oben, sammelrohr - oben, 5);
    b.flaeche(mitte + 7, oben, 9, 2, STEIN);
  });
  rohrWaagerecht(b, 124, sammelrohr, 410, 7);
  b.flaeche(124, sammelrohr - 3, 2, 7, STEIN);
  b.flaeche(532, sammelrohr - 3, 2, 7, STEIN);
  rohrSenkrecht(b, breite / 2, sammelrohr + 2, hoehe - sammelrohr - 2);
  flansch(b, breite / 2, sammelrohr + 4);
  b.speichere('strasse');
}

/* ---------- Erdreich und die Schächte zwischen den Räumen ---------- */

function zeichneErde() {
  SCHICHT.forEach((_, i) => {
    const b = new Bild(640, 120);
    krume(b, 20 + i, 150, KRUME_HELL[i], KRUME_DUNKEL[i], 2, 118);
    b.speichere(`erde-${i}`);
  });
}

function maulwurf(b) {
  for (const [x, l] of [[232, 34], [262, 22], [420, 40], [452, 24], [168, 30], [498, 30]]) {
    let q = x;
    for (let y = 0; y < l; y++) {
      if (y % 5 === 3) q += y % 2 ? 1 : -1;
      b.flaeche(q, y, l - y > 12 ? 2 : 1, 1, SCHIEFER_HELL);
    }
  }
  b.flaeche(372, 38, 60, 20, NACHT);
  b.kreis(372, 48, 10, NACHT);
  b.kreis(432, 48, 10, NACHT);
  b.kreis(394, 50, 8, je(STAHL, SCHIEFER), je(SCHIEFER_HELL, NACHT_HELL));
  b.flaeche(394, 46, 14, 12, je(STAHL, SCHIEFER));
  b.flaeche(406, 50, 6, 5, HAUT);
  b.punkt(404, 49, NACHT);
  b.flaeche(396, 57, 4, 2, HAUT);
  b.flaeche(406, 57, 4, 2, HAUT);
  b.flaeche(396, 40, 10, 3, LICHT);
  b.flaeche(394, 43, 15, 2, LICHT_TIEF);
}

function fossilien(b) {
  for (let a = 0; a < 30; a += 0.05) {
    const r = 2 + a * 0.55;
    if (r < 15) b.flaeche(250 + Math.cos(a) * r, 36 + Math.sin(a) * r, 2, 2, je(STEIN, '#66798d'));
  }
  for (let a = 0; a < 6.2; a += 0.45) b.flaeche(250 + Math.cos(a) * 15, 36 + Math.sin(a) * 15, 2, 2, NEBEL);
  for (const [x, y, l] of [[384, 26, 26], [402, 46, 18], [140, 50, 20], [500, 20, 22]]) {
    b.flaeche(x, y, l, 3, NEBEL);
    for (const q of [x - 2, x + l - 1]) {
      b.flaeche(q, y - 2, 3, 3, NEBEL);
      b.flaeche(q, y + 2, 3, 3, NEBEL);
    }
    b.flaeche(x, y + 2, l, 1, STEIN);
  }
}

function schatz(b) {
  b.kasten(376, 36, 38, 22, STAHL, SCHIEFER);
  b.flaeche(376, 44, 38, 2, SCHIEFER);
  b.kasten(374, 28, 42, 9, STAHL_HELL, SCHIEFER);
  b.flaeche(392, 42, 6, 7, LICHT);
  b.punkt(394, 45, SCHIEFER);
  const z = wuerfel(9);
  for (let i = 0; i < 16; i++) b.flaeche(364 + z() * 62, 56 + z() * 8, 4, 2, z() > 0.4 ? LICHT : LICHT_TIEF);
  // Amphore
  const krug = je(STEIN, '#6d8095');
  b.flaeche(238, 34, 14, 22, krug);
  b.flaeche(241, 28, 8, 7, krug);
  b.flaeche(239, 26, 12, 3, NEBEL);
  b.flaeche(238, 42, 14, 2, SCHIEFER_HELL);
  b.flaeche(238, 46, 14, 1, SCHIEFER_HELL);
  b.flaeche(234, 32, 3, 8, krug);
  b.flaeche(253, 32, 3, 8, krug);
  b.flaeche(240, 56, 10, 2, krug);
}

function schaedel(b) {
  for (const [x, h, w] of [[404, 30, 9], [415, 42, 11], [428, 24, 8], [178, 28, 9], [190, 18, 7]]) {
    for (let y = 0; y < h; y++) {
      const q = y < w / 2 ? y * 2 + 1 : w;
      b.flaeche(x - q / 2, 70 - h + y, q / 2, 1, NEBEL);
      b.flaeche(x, 70 - h + y, q / 2, 1, STAHL_HELL);
    }
  }
  b.flaeche(222, 28, 34, 16, NEBEL);
  b.flaeche(250, 34, 18, 12, NEBEL);
  b.flaeche(224, 26, 28, 2, NEBEL);
  b.flaeche(230, 32, 7, 7, SCHIEFER);
  b.flaeche(262, 37, 3, 2, SCHIEFER);
  for (let x = 246; x < 267; x += 4) b.flaeche(x, 46, 2, 4, WEISS);
  b.flaeche(236, 48, 28, 4, STEIN_HELL);
  b.flaeche(222, 44, 14, 8, STEIN_HELL);
}

function zeichneSchaechte() {
  const H = 72;
  [maulwurf, fossilien, schatz, schaedel].forEach((fund, i) => {
    const b = new Bild(640, H);
    for (let y = 0; y < H; y++) for (let x = 0; x < 640; x++) b.punkt(x, y, (y - 10) / (H - 20) > raster(x, y) ? SCHICHT[i + 1] : SCHICHT[i]);
    krume(b, 40 + i, 130, KRUME_HELL[i], KRUME_DUNKEL[i]);
    fund(b);
    rohrSenkrecht(b, 320, 0, H);
    flansch(b, 320, 0);
    flansch(b, 320, H - 5);
    b.speichere(`schacht-${i}`);
  });

  const kapsel = new Bild(7, 11);
  kapsel.flaeche(1, 0, 5, 11, LICHT);
  kapsel.flaeche(0, 1, 7, 2, LICHT_TIEF);
  kapsel.flaeche(0, 8, 7, 2, LICHT_TIEF);
  kapsel.flaeche(2, 3, 1, 5, '#fff4d8');
  kapsel.speichere('kapsel');
}

/* ---------- Räume. Das Rohr trifft immer bei x = 196 auf Decke und Boden ---------- */

const RAUM = 392;
/** Dunkles Innere der Automaten in Hausflur und Posteingang */
const OEFFNUNG = je(NACHT, '#2c3a4b');

function zeichneFlur() {
  const b = new Bild(RAUM, 96);
  const B = 90;
  boden(b, B);
  // Haustür und Lampe
  b.flaeche(18, B - 62, 40, 62, STEIN);
  b.flaeche(22, B - 58, 32, 58, SCHIEFER);
  b.flaeche(26, B - 54, 24, 26, je(LICHT, '#c9dae7'));
  b.flaeche(37, B - 54, 2, 26, SCHIEFER);
  b.flaeche(26, B - 42, 24, 2, SCHIEFER);
  b.flaeche(48, B - 22, 3, 3, LICHT_TIEF);
  b.flaeche(14, B - 1, 48, 2, STAHL);
  b.flaeche(66, B - 52, 1, 8, STAHL);
  b.kreis(66, B - 42, 3, LICHT);
  mensch(b, 82, B, SCHIEFER, STAHL_HELL, { arm: 'rechts' });
  b.kasten(96, B - 16, 8, 6, WEISS, STAHL);
  b.flaeche(99, B - 13, 2, 1, STAHL);
  // Briefkästen, einer je Wohnung. Die Lämpchen deckt die Seite ab, wenn keine Miete da ist (.leerfach).
  b.kasten(118, B - 52, 58, 32, STEIN, STAHL);
  for (let i = 0; i < 5; i++) {
    const x = 121 + i * 11;
    b.kasten(x, B - 49, 9, 26, KREIDE, STAHL_HELL);
    b.flaeche(x + 2, B - 45, 5, 2, SCHIEFER);
    b.flaeche(x + 3, B - 30, 3, 2, LICHT_TIEF);
  }
  b.flaeche(122, B - 20, 3, 20, STAHL);
  b.flaeche(169, B - 20, 3, 20, STAHL);
  b.motiv(150, B - 62, KATZE_SITZT, KATZE_DRINNEN);
  // Einwurf der Rohrpost. Die Kapsel darin zeichnet die Seite, sie ist beweglich.
  b.kasten(186, B - 34, 20, 34, STAHL, SCHIEFER);
  b.flaeche(182, B - 38, 28, 5, STEIN);
  b.flaeche(182, B - 38, 28, 1, NEBEL);
  b.flaeche(189, B - 28, 14, 4, OEFFNUNG);
  b.flaeche(189, B - 20, 14, 16, OEFFNUNG);
  rohrSenkrecht(b, 196, B - 20, 26);
  mensch(b, 220, B, LICHT_TIEF, SCHIEFER_HELL, { arm: 'links' });
  b.flaeche(208, B - 17, 5, 4, WEISS);
  // Kinderwagen
  b.flaeche(246, B - 20, 20, 10, STAHL_HELL);
  b.flaeche(246, B - 24, 10, 4, STAHL);
  b.flaeche(264, B - 26, 6, 2, SCHIEFER);
  b.flaeche(264, B - 26, 1, 8, SCHIEFER);
  for (const x of [250, 262]) {
    b.kreis(x, B - 4, 4, SCHIEFER);
    b.kreis(x, B - 4, 2, NEBEL);
  }
  pflanze(b, 288, B);
  // Treppe
  for (let i = 0; i < 13; i++) {
    b.flaeche(306 + i * 7, B - 6 - i * 6, RAUM - 306 - i * 7, 6, i % 2 ? STEIN_HELL : NEBEL);
    b.flaeche(306 + i * 7, B - 6 - i * 6, 7, 1, STAHL_HELL);
    b.flaeche(309 + i * 7, B - 24 - i * 6, 1, 18, STAHL);
  }
  for (let i = 0; i < 91; i++) b.flaeche(308 + i, B - 25 - Math.floor((i * 6) / 7), 2, 2, SCHIEFER);
  mensch(b, 346, B - 36, STAHL, WEISS);
  b.speichere('flur');
}

function zeichnePosteingang() {
  const b = new Bild(RAUM, 340);
  const B = 334;
  boden(b, B, STEIN, STAHL_HELL);
  // Empfangsstation
  rohrSenkrecht(b, 196, 0, B - 52);
  flansch(b, 196, 0);
  b.kasten(174, B - 56, 45, 56, STAHL, SCHIEFER);
  b.flaeche(170, B - 60, 53, 5, STEIN);
  b.flaeche(170, B - 60, 53, 1, NEBEL);
  b.flaeche(180, B - 49, 33, 22, OEFFNUNG);
  b.flaeche(182, B - 29, 29, 2, STAHL_HELL);
  b.kreis(186, B - 16, 6, KREIDE);
  b.flaeche(186, B - 20, 1, 5, SCHIEFER);
  b.flaeche(198, B - 20, 15, 3, SCHIEFER);
  b.flaeche(198, B - 14, 15, 3, SCHIEFER);
  b.flaeche(198, B - 8, 9, 3, LICHT);
  b.flaeche(172, B - 3, 49, 3, SCHIEFER);
  // Schreibtisch
  b.flaeche(36, B - 24, 104, 4, STAHL);
  b.flaeche(36, B - 24, 104, 1, STEIN);
  b.flaeche(40, B - 20, 4, 20, SCHIEFER_HELL);
  b.flaeche(132, B - 20, 4, 20, SCHIEFER_HELL);
  b.kasten(108, B - 20, 24, 17, STAHL_HELL, SCHIEFER_HELL);
  b.flaeche(117, B - 14, 6, 2, SCHIEFER);
  b.flaeche(68, B - 26, 3, 26, SCHIEFER);
  b.flaeche(60, B - 12, 18, 3, SCHIEFER);
  b.flaeche(60, B - 34, 3, 24, SCHIEFER);
  mensch(b, 66, B - 12, SCHIEFER, WEISS, { arm: 'rechts', sitzt: true });
  b.flaeche(84, B - 38, 20, 13, SCHIEFER);
  b.flaeche(86, B - 36, 16, 9, NEBEL);
  b.flaeche(82, B - 26, 24, 2, STAHL_HELL);
  b.flaeche(46, B - 26, 9, 2, SCHIEFER);
  b.flaeche(50, B - 44, 1, 18, SCHIEFER);
  b.flaeche(50, B - 44, 8, 1, SCHIEFER);
  b.flaeche(54, B - 46, 10, 5, LICHT);
  b.flaeche(55, B - 47, 8, 1, LICHT_TIEF);
  b.motiv(120, B - 34, KATZE_SITZT, KATZE_DRINNEN);
  b.flaeche(108, B - 27, 9, 3, WEISS);
  b.flaeche(107, B - 29, 9, 2, NEBEL);
  // Leiter, Eimer und Kisten von der Renovierung
  for (let i = 0; i < 56; i++) {
    b.flaeche(262 + i * 0.25, B - 56 + i, 2, 1, SCHIEFER);
    b.flaeche(276 + i * 0.25, B - 56 + i, 2, 1, SCHIEFER);
  }
  for (let i = 6; i < 56; i += 8) b.flaeche(263 + i * 0.25, B - 56 + i, 14, 2, SCHIEFER_HELL);
  b.kasten(300, B - 13, 14, 13, NEBEL, STAHL);
  b.flaeche(299, B - 14, 16, 3, WEISS);
  b.flaeche(302, B - 11, 3, 6, WEISS);
  b.flaeche(320, B - 10, 12, 10, STAHL);
  b.flaeche(319, B - 11, 14, 2, STEIN);
  kiste(b, 344, B, 24, 17);
  kiste(b, 350, B - 17, 16, 11);
  b.flaeche(236, B - 3, 20, 3, WEISS);
  b.flaeche(240, B - 6, 12, 3, STEIN);
  b.flaeche(246, B - 22, 2, 16, SCHIEFER);
  b.speichere('posteingang');
}

function zeichneArchiv() {
  const b = new Bild(150, 120);
  const B = 114;
  boden(b, B);
  for (let c = 0; c < 4; c++) {
    const x = 10 + c * 32;
    b.kasten(x, B - 86, 31, 86, c % 2 ? STAHL_HELL : STEIN, STAHL);
    for (let i = 0; i < 5; i++) {
      const y = B - 83 + i * 16;
      const offen = c === 2 && i === 1;
      b.kasten(x + 3, y, 25, 14, offen ? LICHT : c % 2 ? STEIN : STEIN_HELL, offen ? LICHT_TIEF : STAHL);
      b.flaeche(x + 9, y + 3, 13, 3, WEISS);
      b.flaeche(x + 13, y + 9, 5, 2, SCHIEFER);
    }
  }
  b.flaeche(60, B - 90, 2, 90, SCHIEFER);
  b.flaeche(76, B - 90, 2, 90, SCHIEFER);
  for (let y = B - 86; y < B; y += 8) b.flaeche(60, y, 18, 2, SCHIEFER);
  mensch(b, 66, B - 40, LICHT_TIEF, SCHIEFER, { arm: 'oben' });
  b.kasten(70, B - 66, 9, 6, WEISS, STAHL);
  b.motiv(112, B - 96, KATZE_SITZT, KATZE_DRINNEN);
  b.flaeche(8, B - 86, 134, 2, SCHIEFER);
  pflanze(b, 20, B - 86);
  kiste(b, 44, B - 86, 18, 11);
  b.speichere('archiv');
}

function zahnrad(b, x, y, r, farbe) {
  b.kreis(x, y, r, farbe);
  for (let a = 0; a < 8; a++) b.flaeche(x + Math.cos((a * Math.PI) / 4) * (r + 1) - 1, y + Math.sin((a * Math.PI) / 4) * (r + 1) - 1, 4, 4, farbe);
  b.kreis(x, y, r >> 1, NACHT);
  b.kreis(x, y, 2, STEIN);
}

function zeichneMaschinenraum() {
  const b = new Bild(RAUM, 92);
  const B = 86;
  b.flaeche(0, B, RAUM, 6, SCHIEFER_HELL);
  for (let x = 0; x < RAUM; x += 8) b.flaeche(x, B + 2, 4, 2, SCHIEFER);
  b.flaeche(0, B, RAUM, 1, STAHL_HELL);
  for (const [y, farbe, kante] of [[6, STAHL, STEIN], [14, SCHIEFER_HELL, STAHL_HELL]]) {
    b.flaeche(0, y, RAUM, 4, farbe);
    b.flaeche(0, y, RAUM, 1, kante);
    for (let x = 30; x < RAUM; x += 74) b.flaeche(x, y - 1, 4, 6, STAHL_HELL);
  }
  // Kessel mit Feuer, darauf schläft die Katze
  b.flaeche(40, B - 46, 74, 42, STAHL);
  b.kreis(40, B - 25, 21, STAHL);
  b.kreis(114, B - 25, 21, STAHL, SCHIEFER_HELL);
  b.flaeche(40, B - 46, 74, 2, STEIN);
  for (const x of [52, 100]) b.flaeche(x, B - 46, 3, 42, SCHIEFER_HELL);
  b.flaeche(66, B - 28, 24, 22, NACHT);
  b.rahmen(65, B - 29, 26, 24, STEIN);
  for (const [x, h] of [[69, 8], [73, 13], [77, 17], [81, 12], [85, 7]]) {
    b.flaeche(x, B - 7 - h, 4, h, LICHT_TIEF);
    b.flaeche(x + 1, B - 4 - h, 2, h - 3, LICHT);
  }
  b.flaeche(36, B - 4, 82, 4, SCHIEFER);
  b.flaeche(24, B - 60, 4, 18, STAHL_HELL);
  b.flaeche(24, 18, 4, 30, STAHL_HELL);
  b.kreis(68, B - 50, 5, NACHT);
  b.flaeche(62, B - 51, 24, 6, NACHT);
  b.kreis(84, B - 51, 4, NACHT);
  b.punkt(82, B - 56, NACHT);
  b.punkt(87, B - 56, NACHT);
  b.flaeche(57, B - 47, 8, 2, NACHT);
  b.flaeche(83, B - 50, 2, 1, STAHL_HELL);
  b.flaeche(86, B - 50, 2, 1, STAHL_HELL);
  for (const [x, y] of [[94, B - 60], [100, B - 68]]) b.motiv(x, y, ['zzzz', '..z.', '.z..', 'zzzz'], { z: STEIN });
  // Rechenwerk
  b.kasten(156, B - 58, 80, 58, SCHIEFER_HELL, STAHL_HELL);
  b.flaeche(152, B - 62, 88, 5, STEIN);
  b.flaeche(152, B - 62, 88, 1, NEBEL);
  [-0.7, 0.2, 0.8].forEach((neigung, i) => {
    b.kreis(174 + i * 22, B - 42, 8, KREIDE);
    b.kreis(174 + i * 22, B - 42, 1, SCHIEFER);
    for (let k = 0; k < 6; k++) b.punkt(174 + i * 22 + k * neigung, B - 42 - k * 0.8, SCHIEFER);
  });
  b.flaeche(166, B - 28, 60, 10, NACHT);
  for (let i = 0; i < 9; i++) b.flaeche(169 + i * 6, B - 25, 4, 4, i < 6 ? LICHT : SCHIEFER_HELL);
  b.flaeche(166, B - 13, 8, 8, LICHT_TIEF);
  b.flaeche(178, B - 13, 8, 8, STEIN);
  b.flaeche(206, B - 13, 20, 8, NACHT);
  b.flaeche(208, B - 11, 12, 4, LICHT);
  rohrSenkrecht(b, 196, 18, B - 80);
  rohrSenkrecht(b, 196, B - 4, 10);
  mensch(b, 252, B, SCHIEFER, LICHT_TIEF, { arm: 'links' });
  zahnrad(b, 300, B - 24, 16, STAHL);
  zahnrad(b, 326, B - 46, 10, STAHL_HELL);
  zahnrad(b, 334, B - 17, 11, SCHIEFER_HELL);
  b.flaeche(286, B - 3, 60, 3, SCHIEFER_HELL);
  [14, 8, 11].forEach((breite, i) => {
    b.kasten(358, B - 54 + i * 18, 20, 14, SCHIEFER_HELL, STAHL_HELL);
    b.flaeche(361, B - 49 + i * 18, breite, 4, LICHT);
  });
  b.flaeche(366, B - 3, 4, 3, STAHL_HELL);
  b.speichere('maschinenraum');
}

/* ---------- Unterseite: Die Straße steht auf einer Insel, darunter Nacht und das Büro der Steuerberatung ---------- */

/** `knick`: Das Rohr biegt zur Seite ab, damit links Platz für Text ist. Ohne Knick steht das Büro mittig (Handy). */
function zeichneUnterseite(name, knick) {
  const H = knick ? 300 : 262;
  const b = new Bild(640, H);
  const z = wuerfel(17);
  for (let i = 0; i < 110; i++) {
    const y = z() * H;
    const x = z() * 640;
    const farbe = [STAHL_HELL, STEIN, SCHIEFER_HELL][Math.floor(z() * 3)];
    if (!TAG && !(knick && x > 124 && x < 316 && y > 150)) b.punkt(x, y, farbe);
  }
  const tiefe = [];
  let zacke = 0;
  for (let x = 0; x < 640; x++) {
    if (x % 5 === 0) zacke = z() * 14 - 7;
    const d = Math.abs(x - 320) / 320;
    tiefe[x] = Math.round(118 - Math.pow(d, 1.25) * 112 + zacke * (1 - d * 0.6));
    for (let y = 0; y < tiefe[x]; y++) {
      const rest = tiefe[x] - y;
      let c = y / 150 > raster(x + 1, y + 2) ? '#26364a' : SCHICHT[4];
      if (rest < 3) c = SCHIEFER_HELL;
      else if (rest < 26 && (26 - rest) / 34 > raster(x, y)) c = NACHT_HELL;
      b.punkt(x, y, c);
    }
  }
  for (let i = 0; i < 150; i++) {
    const x = Math.floor(z() * 640);
    const y = z() * tiefe[x] - 6;
    if (y > 0) b.flaeche(x, y, 1 + Math.floor(z() * 3), 1, z() > 0.5 ? KRUME_HELL[4] : KRUME_DUNKEL[4]);
  }
  for (let i = 0; i < 14; i++) {
    const x = Math.floor(60 + z() * 520);
    const y = z() * (tiefe[x] - 14);
    if (y <= 3 || Math.abs(x - 320) <= 16) continue;
    b.flaeche(x, y, 7, 4, STAHL);
    b.flaeche(x + 1, y - 1, 5, 1, STAHL_HELL);
    b.flaeche(x + 1, y, 3, 1, STAHL_HELL);
  }
  for (const [x, l] of [[150, 22], [214, 30], [262, 18], [392, 26], [446, 34], [504, 20]]) {
    let q = x;
    for (let y = 0; y < l; y++) {
      if (y % 6 === 4) q += y % 4 ? 1 : -1;
      b.flaeche(q, tiefe[x] - 3 + y, l - y > 10 ? 2 : 1, 1, SCHIEFER_HELL);
    }
  }
  for (const [x, y, w] of knick ? [[52, 118, 46], [560, 128, 54]] : [[232, 140, 36], [400, 132, 30]]) wolke(b, x, y, w, '#26334f', '#1a2540');

  const mitte = knick ? 452 : 320;
  const grund = knick ? 232 : 206;
  if (knick) {
    rohrSenkrecht(b, 320, 0, 146);
    rohrWaagerecht(b, 316, 146, 141);
    for (const x of [316, 448]) {
      b.flaeche(x, 142, 9, 9, STAHL_HELL);
      b.flaeche(x + 1, 143, 7, 7, je(NACHT, '#3a4b5f'));
    }
    rohrSenkrecht(b, mitte, 150, grund - 208);
    for (const x of [350, 412]) {
      b.flaeche(x, 140, 5, 13, STEIN);
      b.flaeche(x, 140, 1, 13, NEBEL);
    }
  } else rohrSenkrecht(b, 320, 0, grund - 58);
  flansch(b, 320, tiefe[320] - 3, 19);
  flansch(b, 320, 0);

  for (let dx = -72; dx <= 72; dx++) {
    const t = Math.round((1 - Math.pow(Math.abs(dx) / 72, 1.5)) * 36 + z() * 4);
    for (let y = 0; y < t + 5; y++) {
      let c = y / 50 > raster(dx, y) ? je(NACHT_HELL, '#8293a4') : je(SCHIEFER, '#94a4b3');
      if (y < 1) c = STEIN;
      else if (y < 4) c = STAHL;
      else if (t + 5 - y < 3) c = SCHIEFER_HELL;
      b.punkt(mitte + dx, grund + y, c);
    }
  }
  // Büro
  const links = mitte - 27;
  const oben = grund - 36;
  b.flaeche(links, oben, 54, 36, je(NEBEL, '#f8f9f9'));
  b.flaeche(links + 46, oben, 8, 36, je(STEIN_HELL, '#b9c5d0'));
  for (let i = 0; i < 27; i++) b.flaeche(mitte - (66 - i * 2) / 2, oben - 1 - i * 0.72, 66 - i * 2, 1, i < 2 ? STAHL_HELL : SCHIEFER);
  for (let y = oben + 4; y < grund; y += 5) b.flaeche(links, y, 46, 1, je(STEIN_HELL, '#d5dde4'));
  b.flaeche(mitte - 5, grund - 20, 11, 20, SCHIEFER);
  b.flaeche(mitte - 3, grund - 18, 7, 8, LICHT);
  b.flaeche(mitte + 3, grund - 8, 1, 2, LICHT_TIEF);
  for (const x of [links + 5, links + 38]) {
    b.flaeche(x - 1, grund - 23, 12, 14, je(WEISS, STAHL));
    b.flaeche(x, grund - 22, 10, 12, LICHT);
    b.flaeche(x + 4, grund - 22, 1, 12, je(WEISS, STAHL));
    b.flaeche(x, grund - 16, 10, 1, je(WEISS, STAHL));
    b.flaeche(x - 2, grund - 9, 14, 2, STAHL);
  }
  b.flaeche(mitte - 9, oben - 14, 19, 11, je(NEBEL, '#e6ecf0'));
  b.flaeche(mitte - 7, oben - 12, 15, 7, LICHT);
  b.flaeche(mitte, oben - 12, 1, 7, NEBEL);
  b.flaeche(mitte - 11, grund - 59, 23, 5, STEIN);
  b.flaeche(mitte - 11, grund - 59, 23, 1, NEBEL);
  // Baum, Katze, Laterne
  b.flaeche(mitte - 50, grund - 14, 2, 14, SCHIEFER_HELL);
  b.kreis(mitte - 49, grund - 20, 9, STAHL, SCHIEFER_HELL);
  b.kreis(mitte - 53, grund - 25, 4, STAHL_HELL, STAHL);
  b.motiv(mitte + 19, grund - 10, KATZE_SITZT, KATZE_DRAUSSEN);
  if (TAG) b.flaeche(mitte + 34, grund - 27, 7, 7, STAHL);
  b.flaeche(mitte + 37, grund - 22, 1, 22, je(STEIN, STAHL));
  b.flaeche(mitte + 35, grund - 26, 5, 5, LICHT);
  b.speichere(name);
}

zeichneStrasse();
zeichneErde();
zeichneSchaechte();
zeichneFlur();
zeichnePosteingang();
zeichneArchiv();
zeichneMaschinenraum();
zeichneUnterseite('unterseite', true);
zeichneUnterseite('unterseite-schmal', false);

if (!TAG) execFileSync(process.execPath, [fileURLToPath(import.meta.url), '--tag'], { stdio: 'inherit' });
