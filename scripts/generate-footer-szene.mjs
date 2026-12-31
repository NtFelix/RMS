/**
 * Zeichnet die Pixel-Szene des Footers (Dachlandschaft bei Nacht, Mond, Rauch) und legt sie neben die Komponente.
 *
 *   node scripts/generate-footer-szene.mjs
 *
 * Ein Pixel im Bild ist ein Kunstpixel; vergrößert wird erst im Browser. Zwei Reihen Giebel von vorn: hinten blau im
 * Dunst, vorn fast schwarz. Der Mond steht rechts, also liegt auf den rechten Dachschrägen Licht. Die Szene ist
 * waagerecht kachelbar. Ohne Abhängigkeiten und ohne Zufall: gleicher Code, gleiche Dateien.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { deflateSync, crc32 } from 'node:zlib';

const ZIEL = fileURLToPath(new URL('../app/modern/components/footer-szene/', import.meta.url));

const BREITE = 640;
const HOEHE = 150;

// Erste Himmels- und letzte Wandfarbe müssen zu --himmel und --boden in footer-szene.module.css passen
const HIMMEL = ['#0a0f22', '#0e142c', '#121a37', '#172143'];

const HINTEN = { wand: ['#1a2548', '#161f3e'], dach: '#1f2b53', lichtL: '#28365f', lichtR: '#3a4b7c', muster: '#1e2a50', rahmen: '#25335d' };
const VORN = { wand: ['#0d1329', '#090d1d'], dach: '#0b1023', lichtL: '#1a2446', lichtR: '#2e3d6b', muster: '#121a35', rahmen: '#1b2546' };
const FENSTER = { hell: '#ffdc93', matt: '#f7c062', kreuz: '#a8753a', schein: '#241f2c', dunkel: '#1e2b55', dunkelHell: '#2b3b6c' };
const KATZE = '#04060d';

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

  setze(x, y, farbe) {
    if (y < 0 || y >= this.h) return;
    let i = this.farben.indexOf(farbe);
    if (i < 0) i = this.farben.push(farbe) - 1;
    this.daten[y * this.w + mod(x, this.w)] = i;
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
}

/** Stufen einer Farbreihe, an den Grenzen gerastert statt weich verlaufend. */
function verlauf(farben, anteil, x, y) {
  const stelle = Math.min(Math.max(anteil, 0), 0.9999) * (farben.length - 1);
  const i = Math.floor(stelle);
  return farben[i + (stelle - i > raster(x, y) ? 1 : 0)];
}

/** Höhe der Dachkante über einem Haus; je `lauf` Pixel zur Seite fällt das Dach um einen. */
const dachkante = (h, dx) => h.first + Math.floor(Math.abs(dx) / h.lauf);

const UEBERSTAND = 5;
const DACHDICKE = 4;

/** Schwaches Muster der Giebelwand, damit die dunklen Flächen nicht leer wirken. */
function wandmuster(h, dx, y) {
  const tiefe = y - h.first;
  if (h.art === 'bretter') return mod(dx, 6) === 0;
  if (h.art === 'ziegel') return mod(y, 3) === 0 && mod(dx + (mod(y, 6) === 0 ? 0 : 4), 8) < 5 && raster(dx * 3, y) > 0.35;
  if (h.art === 'fachwerk') {
    const riegel = tiefe === 22 || tiefe === 23 || tiefe === 44 || tiefe === 45;
    const stiel = mod(dx, 18) < 2;
    const strebe = tiefe > 23 && tiefe < 44 && Math.abs(mod(dx, 36) - 18) === Math.floor((44 - tiefe) * 0.8);
    return riegel || stiel || strebe;
  }
  return false;
}

function zeichneSchornstein(bild, h, dx, farben) {
  const oben = dachkante(h, dx) - 13;
  for (let i = -4; i < 4; i++) {
    for (let y = oben; y < oben + 22; y++) bild.setze(h.x + dx + i, y, i === 3 ? farben.lichtR : mod(y, 4) === 3 && raster(i * 3, y) > 0.3 ? farben.muster : farben.wand[0]);
  }
  for (let i = -5; i < 5; i++) {
    for (const j of [-2, -1]) bild.setze(h.x + dx + i, oben + j, i === 4 || j === -2 ? farben.lichtR : farben.lichtL);
  }
  return { x: mod(h.x + dx, BREITE), y: oben - 2 };
}

function zeichneFenster(bild, h, { dx, y, licht, rund }, farben) {
  const [w, hoch] = rund ? [7, 7] : [8, 10];
  const x0 = h.x + dx - w / 2;
  const y0 = h.first + y;
  if (licht) {
    for (let j = -7; j < hoch + 7; j++) {
      for (let i = -7; i < w + 7; i++) {
        const weit = Math.hypot(Math.max(-i, i - w + 1, 0), Math.max(-j, j - hoch + 1, 0));
        if (weit > 0 && weit < 7 && (1 - weit / 7) * 0.7 > raster(Math.floor(x0) + i, y0 + j)) bild.setze(Math.floor(x0) + i, y0 + j, FENSTER.schein);
      }
    }
  }
  for (let j = -1; j <= hoch; j++) {
    for (let i = -1; i <= w; i++) {
      if (rund && Math.hypot(i - 3, j - 3) > 4.3) continue;
      const rand = rund ? Math.hypot(i - 3, j - 3) > 3.3 : i < 0 || j < 0 || i === w || j === hoch;
      const kreuz = rund ? i === 3 || j === 3 : i === 3 || j === 4;
      const glas = licht ? (j < hoch / 2 ? FENSTER.hell : FENSTER.matt) : i + j === 4 || i + j === 5 ? FENSTER.dunkelHell : FENSTER.dunkel;
      bild.setze(Math.floor(x0) + i, y0 + j, rand ? farben.rahmen : kreuz ? (licht ? FENSTER.kreuz : farben.rahmen) : glas);
    }
  }
  if (!rund) for (let i = -2; i <= w + 1; i++) bild.setze(Math.floor(x0) + i, y0 + hoch + 1, licht ? FENSTER.kreuz : farben.lichtL);
}

/** Ein Haus von der Giebelseite. Gibt die Rauchpunkte seiner Schornsteine zurück. */
function zeichneHaus(bild, h, farben) {
  const rauch = (h.schornsteine ?? []).map(({ dx, raucht }) => ({ ...zeichneSchornstein(bild, h, dx, farben), raucht }));
  for (let dx = -h.halb; dx <= h.halb; dx++) {
    const oben = dachkante(h, dx);
    const wand = Math.abs(dx) <= h.halb - UEBERSTAND;
    for (let y = oben; y < (wand ? HOEHE : oben + DACHDICKE); y++) {
      const tief = y - oben;
      let farbe;
      if (tief === 0) farbe = dx >= 0 ? farben.lichtR : farben.lichtL;
      else if (tief < DACHDICKE) farbe = tief === DACHDICKE - 1 ? farben.lichtL : farben.dach;
      else if (tief < DACHDICKE + 2) farbe = farben.wand[1];
      else farbe = (HOEHE - 4 - y) / 34 > raster(h.x + dx, y) && wandmuster(h, dx, y) ? farben.muster : verlauf(farben.wand, (y - h.first - 20) / (HOEHE - 6 - h.first - 20), h.x + dx, y);
      bild.setze(h.x + dx, y, farbe);
    }
  }
  for (const f of h.fenster ?? []) zeichneFenster(bild, h, f, farben);
  if (h.antenne) {
    const x = h.x + h.antenne;
    const y = dachkante(h, h.antenne);
    for (let i = 1; i < 15; i++) bild.setze(x, y - i, farben.lichtR);
    for (const [j, halb] of [[13, 4], [10, 3], [7, 2]]) for (let i = -halb; i <= halb; i++) bild.setze(x + i, y - j, farben.lichtR);
  }
  return rauch.filter((r) => r.raucht).map(({ x, y }) => ({ x, y }));
}

const KATZENBILD = [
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

/** Schwarze Katze auf einem First; `x` ist ihre Mitte, `y` die Zeile unter den Pfoten. */
function zeichneKatze(bild, x, y) {
  KATZENBILD.forEach((zeile, j) => {
    [...zeile].forEach((z, i) => {
      if (z !== '.') bild.setze(x - 11 + i, y - KATZENBILD.length + j, z === 'o' ? FENSTER.matt : KATZE);
    });
  });
}

const HINTERE = [
  { x: 6, first: 70, halb: 62, lauf: 3, art: 'ziegel' },
  { x: 108, first: 76, halb: 58, lauf: 3, schornsteine: [{ dx: 24, raucht: true }] },
  { x: 204, first: 66, halb: 64, lauf: 3, art: 'ziegel' },
  { x: 300, first: 74, halb: 56, lauf: 3, art: 'bretter' },
  { x: 398, first: 68, halb: 66, lauf: 3, art: 'ziegel' },
  { x: 500, first: 75, halb: 58, lauf: 3, schornsteine: [{ dx: -26 }], art: 'bretter' },
  { x: 584, first: 69, halb: 56, lauf: 3, art: 'ziegel' },
];

const VORDERE = [
  { x: 634, first: 90, halb: 40, lauf: 3, art: 'bretter', fenster: [{ dx: -12, y: 26, licht: true }] },
  { x: 154, first: 92, halb: 54, lauf: 3, art: 'fachwerk', fenster: [{ dx: -19, y: 28, licht: true }, { dx: 17, y: 28 }] },
  { x: 354, first: 93, halb: 56, lauf: 3, art: 'bretter', fenster: [{ dx: -20, y: 27 }, { dx: 19, y: 27, licht: true }] },
  { x: 552, first: 91, halb: 56, lauf: 3, art: 'ziegel', antenne: -8, fenster: [{ dx: -18, y: 28, licht: true }, { dx: 20, y: 29 }] },
  { x: 56, first: 84, halb: 62, lauf: 3, art: 'ziegel', schornsteine: [{ dx: 27, raucht: true }], fenster: [{ dx: 0, y: 14, rund: true }, { dx: -24, y: 34, licht: true }, { dx: 20, y: 35 }] },
  { x: 254, first: 82, halb: 64, lauf: 3, art: 'ziegel', schornsteine: [{ dx: -28, raucht: true }], fenster: [{ dx: 0, y: 14, rund: true, licht: true }, { dx: -26, y: 36 }, { dx: 24, y: 36, licht: true }] },
  { x: 452, first: 83, halb: 64, lauf: 3, art: 'fachwerk', schornsteine: [{ dx: 30, raucht: true }], fenster: [{ dx: -28, y: 32, licht: true }, { dx: 8, y: 32 }] },
];

function zeichneSzene() {
  const bild = new Bild(BREITE, HOEHE);
  const zufall = wuerfel(7);
  for (let y = 0; y < HOEHE; y++) for (let x = 0; x < BREITE; x++) bild.setze(x, y, verlauf(HIMMEL, (y - 4) / 92, x, y));
  for (let i = 0; i < 64; i++) {
    const [x, y] = [Math.floor(zufall() * BREITE), 2 + Math.floor(zufall() * 62)];
    bild.setze(x, y, ['#46557f', '#8b9ac0', '#dfe6f5'][Math.floor(zufall() * 3)]);
  }
  const schornsteine = [...HINTERE.flatMap((h) => zeichneHaus(bild, h, HINTEN)), ...VORDERE.flatMap((h) => zeichneHaus(bild, h, VORN))];
  zeichneKatze(bild, 354, 95);
  return { bild, schornsteine: schornsteine.sort((a, b) => a.x - b.x) };
}

/** Lockere Kachel aus Sternen, durchsichtig, für den Himmel hinter den Links. */
function zeichneSterne() {
  const bild = new Bild(240, 150);
  const zufall = wuerfel(42);
  for (let i = 0; i < 40; i++) {
    const [x, y] = [Math.floor(zufall() * bild.w), 2 + Math.floor(zufall() * (bild.h - 4))];
    bild.setze(x, y, ['#3b4a73', '#53648f', '#8b9ac0'][Math.floor(zufall() * 3)]);
    if (i % 7) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) bild.setze(x + dx, y + dy, '#33416a');
    bild.setze(x, y, '#c5d0ea');
  }
  return bild;
}

function zeichneMond() {
  const r = 14;
  const halo = 8;
  const seite = 2 * (r + halo) + 1;
  const bild = new Bild(seite, seite);
  const krater = [[-5, -4, 3.4], [4, 3, 4.2], [6, -6, 2.2], [-6, 6, 2.4], [0, -9, 1.6], [-1, 9, 1.8]];
  for (let j = 0; j < seite; j++) {
    for (let i = 0; i < seite; i++) {
      const [x, y] = [i - r - halo, j - r - halo];
      const weit = Math.hypot(x, y);
      if (weit <= r + 0.3) {
        const loch = krater.some(([kx, ky, kr]) => Math.hypot(x - kx, y - ky) < kr);
        const rand = krater.some(([kx, ky, kr]) => Math.hypot(x - kx - 1, y - ky - 1) < kr) && !loch;
        const schatten = (x + y) / (2 * r) + (raster(i, j) - 0.5) * 0.25 > 0.42;
        bild.setze(i, j, rand ? '#fffbe8' : loch ? (schatten ? '#b9ab86' : '#d6c9a0') : schatten ? '#d9cca4' : '#f6ebc6');
      } else if (weit < r + halo && ((r + halo - weit) / halo) * 0.55 > raster(i, j)) {
        bild.setze(i, j, '#1f2b54');
      }
    }
  }
  return bild;
}

/** Endlosschleife als Streifen: jedes Wölkchen lebt genau einen Durchlauf, versetzt zu den anderen. */
function zeichneRauch() {
  const [w, h, bilder, wolken] = [32, 48, 32, 8];
  const streifen = new Bild(w * bilder, h);
  const farben = ['#a9b7d9', '#8293bf', '#5f709f', '#44537f'];
  for (let n = 0; n < bilder; n++) {
    const alle = Array.from({ length: wolken }, (_, i) => mod(n / bilder + i / wolken, 1)).sort((a, b) => b - a);
    for (const alter of alle) {
      const i = Math.round(mod(alter - n / bilder, 1) * wolken) % wolken;
      const r = 1.1 + alter * 3.2;
      const cx = 6 + alter * 13 + Math.sin(alter * 8.5) * 4 * Math.sqrt(alter) + Math.sin(i * 2.4) * alter;
      const cy = h - 2 - alter * (h - 8);
      for (let y = Math.floor(cy - r); y <= cy + r; y++) {
        for (let x = Math.floor(cx - r); x <= cx + r; x++) {
          const weit = Math.hypot(x - cx, y - cy);
          if (weit > r || x < 0 || x >= w || y < 0) continue;
          // Ab der Hälfte des Lebens löst sich die Wolke Pixel für Pixel auf
          if ((alter - 0.45) * 1.8 > raster(x, y)) continue;
          const hell = Math.min(3, Math.max(0, Math.floor(alter * 3 + (x - cx + y - cy) / (2 * r) + 0.4)));
          streifen.setze(n * w + x, y, farben[hell]);
        }
      }
    }
  }
  return { bild: streifen, breite: w, hoehe: h, bilder };
}

const { bild, schornsteine } = zeichneSzene();
const rauch = zeichneRauch();
const mond = zeichneMond();
mkdirSync(ZIEL, { recursive: true });
writeFileSync(`${ZIEL}haeuser.png`, bild.png());
writeFileSync(`${ZIEL}mond.png`, mond.png());
writeFileSync(`${ZIEL}sterne.png`, zeichneSterne().png());
writeFileSync(`${ZIEL}rauch.png`, rauch.bild.png());
writeFileSync(
  `${ZIEL}szene.json`,
  `${JSON.stringify({ breite: BREITE, hoehe: HOEHE, mond: mond.w, rauch: { breite: rauch.breite, hoehe: rauch.hoehe, bilder: rauch.bilder }, schornsteine }, null, 2)}\n`,
);
