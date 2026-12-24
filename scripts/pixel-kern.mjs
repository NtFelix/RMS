/**
 * Gemeinsames Zeichenwerkzeug der Pixel-Geschichten (Finanzverwaltung, Wohnungsverwaltung): Farben, Palettenbild als PNG
 * und Motive, die in beiden Häusern vorkommen. Ohne Abhängigkeiten und ohne echten Zufall: gleicher Code, gleiche Dateien.
 */
import { writeFileSync } from 'node:fs';
import { deflateSync, crc32 } from 'node:zlib';

/** Mit --tag entstehen die Bilder für das helle Design. Gleiche Zeichnung, andere Farben, Sonne statt Mond. */
export const TAG = process.argv.includes('--tag');
export const je = (nacht, tag) => (TAG ? tag : nacht);

export const NACHT = '#0a0f22';
export const NACHT_HELL = '#1d2a42';
export const SCHIEFER = '#2c3e50';
export const SCHIEFER_HELL = '#43566a';
export const STAHL = '#5c6f84';
export const STAHL_HELL = '#7d8fa2';
export const STEIN = '#94a5b6';
export const STEIN_HELL = '#b3c0cc';
export const NEBEL = '#cad4dc';
export const KREIDE = '#f1f3f3';
export const WEISS = '#ffffff';
export const LICHT = '#ffdc93';
export const LICHT_TIEF = '#f7c062';
export const HAUT = '#e6c3a6';

// Fünf Schichten Erdreich, nach unten heller. Die Farben stehen auch in den CSS-Modulen der Seiten.
export const SCHICHT = je(['#11172c', '#161e36', '#1b2740', '#22314a', '#2c3e50'], ['#8c9cac', '#95a5b4', '#9eadbb', '#a7b5c2', '#b0bdc9']);
export const KRUME_HELL = je(['#28324f', '#2c3854', '#34435d', '#3d4f66', '#4a5e74'], ['#a0aebc', '#a9b6c3', '#b2beca', '#bbc6d1', '#c5cfd8']);
export const KRUME_DUNKEL = je(['#0a0f22', '#0e1529', '#131c33', '#19253c', '#213043'], ['#7b8c9d', '#8495a5', '#8d9dad', '#96a5b4', '#9fadbb']);

const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]].map((z) => z.map((n) => (n + 0.5) / 16));
export const mod = (n, m) => ((n % m) + m) % m;
export const raster = (x, y) => BAYER[mod(y, 4)][mod(x, 4)];

/** Fester Zufall (mulberry32), damit die Dateien reproduzierbar bleiben. */
export function wuerfel(saat) {
  return () => {
    saat = (saat + 0x6d2b79f5) | 0;
    let t = Math.imul(saat ^ (saat >>> 15), 1 | saat);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Bild {
  /** Ordner, in dem speichere() die Bilder ablegt. Setzt jedes Skript einmal selbst. */
  static ziel = '';
  /** Je Bild, auch für eine ganze Reihe ohne Nummer: Nachtfarbe zu Tagfarbe. Gilt nur mit --tag. */
  static tagfarben = {};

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
    const tagfarben = (TAG && (Bild.tagfarben[name] ?? Bild.tagfarben[name.replace(/-\d$/, '')])) || {};
    this.farben = this.farben.map((farbe) => tagfarben[farbe] ?? farbe);
    writeFileSync(`${Bild.ziel}${je('', 'tag/')}${name}.png`, this.png());
  }
}

/** Stufen einer Farbreihe, an den Grenzen gerastert statt weich verlaufend. */
export function verlauf(farben, anteil, x, y) {
  const stelle = Math.min(Math.max(anteil, 0), 0.9999) * (farben.length - 1);
  const i = Math.floor(stelle);
  return farben[i + (stelle - i > raster(x, y) ? 1 : 0)];
}

/* ---------- Wiederkehrende Motive ---------- */

export const KATZE_LIEGT = [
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
export const KATZE_SITZT = ['..#..#.', '..####.', '..#o#o.', '..####.', '.#####.', '######.', '######.', '######.', '#.####.', '##.##..'];
export const KATZE_DRINNEN = { '#': NACHT_HELL, o: LICHT };
export const KATZE_DRAUSSEN = { '#': NACHT, o: LICHT };

const ROHR = je({ kante: STAHL_HELL, innen: NACHT, glanz: SCHIEFER_HELL }, { kante: STAHL, innen: '#3a4b5f', glanz: '#4f6277' });

export function rohrSenkrecht(b, x, y, h, w = 9) {
  const l = x - (w - 1) / 2;
  b.flaeche(l, y, w, h, ROHR.kante);
  b.flaeche(l + 1, y, w - 2, h, ROHR.innen);
  b.flaeche(l + 2, y, 1, h, ROHR.glanz);
  b.flaeche(l + w - 1, y, 1, h, STAHL);
}

export function rohrWaagerecht(b, x, y, w, h = 9) {
  const t = y - (h - 1) / 2;
  b.flaeche(x, t, w, h, ROHR.kante);
  b.flaeche(x, t + 1, w, h - 2, ROHR.innen);
  b.flaeche(x, t + 2, w, 1, ROHR.glanz);
  b.flaeche(x, t + h - 1, w, 1, STAHL);
}

export function flansch(b, x, y, w = 17) {
  const l = x - (w - 1) / 2;
  b.flaeche(l, y, w, 5, STEIN);
  b.flaeche(l, y, w, 1, NEBEL);
  b.flaeche(l, y + 4, w, 1, STAHL);
  for (const d of [2, w - 3]) b.punkt(l + d, y + 2, SCHIEFER);
}

export function mensch(b, x, y, haar, jacke, { arm, sitzt } = {}) {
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

export function pflanze(b, x, y) {
  b.flaeche(x - 4, y - 7, 9, 7, STEIN);
  b.flaeche(x - 5, y - 8, 11, 2, NEBEL);
  b.kreis(x, y - 14, 6, STAHL_HELL, STAHL);
  b.kreis(x - 4, y - 18, 3, STEIN, STAHL_HELL);
  b.kreis(x + 4, y - 20, 3, STEIN, STAHL_HELL);
}

export function kiste(b, x, y, w, h) {
  b.kasten(x, y - h, w, h, STEIN, STAHL);
  b.flaeche(x + w / 2 - 2, y - h, 4, h, STEIN_HELL);
  b.flaeche(x + w / 2 - 2, y - h, 4, 1, STAHL);
}

export function boden(b, y, farbe = NEBEL, fuge = STEIN_HELL) {
  b.flaeche(0, y, b.w, b.h - y, farbe);
  for (let x = 0; x < b.w; x += 16) {
    b.flaeche(x, y, 8, 3, fuge);
    b.flaeche(x + 8, y + 3, 8, b.h - y - 3, fuge);
  }
  b.flaeche(0, y, b.w, 1, STAHL_HELL);
}

export function wolke(b, x, y, w, hell, dunkel) {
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

export function krume(b, saat, anzahl, hell, dunkel, y0 = 0, y1 = b.h) {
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
