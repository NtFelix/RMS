/**
 * Zeichnet das aufgeschnittene Haus der Seite "Wohnungsverwaltung" und legt die Bilder neben die Komponente.
 *
 *   node scripts/generate-wohnungs-geschichte.mjs
 *
 * Ein Lauf zeichnet beide Fassungen: die Nacht für das dunkle Design, den Tag für das helle nach tag/.
 *
 * Ein Pixel im Bild ist ein Kunstpixel; vergrößert wird erst im Browser. Das Haus ist 400 Kunstpixel breit: links der
 * Aufzugschacht, rechts daneben die Räume (359 breit). Straße und Erdreich sind 640 breit und laufen hinter dem Haus durch.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  NACHT, NACHT_HELL, SCHIEFER, SCHIEFER_HELL, STAHL, STAHL_HELL, STEIN, STEIN_HELL, NEBEL, KREIDE, WEISS, LICHT,
  LICHT_TIEF, HAUT, SCHICHT, KRUME_HELL, KRUME_DUNKEL, mod, raster, wuerfel, Bild, verlauf, KATZE_LIEGT, KATZE_SITZT,
  KATZE_DRINNEN, mensch, pflanze, kiste, boden, wolke, krume, TAG, je,
} from './pixel-kern.mjs';

const ZIEL = fileURLToPath(new URL('../app/modern/components/wohnungs-geschichte/', import.meta.url));
Bild.ziel = ZIEL;

const HIMMEL_TAG = '#bcd0e0';
/** Aufzugschacht und dunkle Kanten in der leeren Wohnung */
const SCHACHT_TAG = '#4f6277';
const FASSADE_TAG = {
  '#354258': '#b4c0cc', '#3b4a60': '#bdc8d3', '#2b374d': '#9fadbb', '#334157': '#b1bdc9', '#2e3a50': '#a8b5c2',
  '#4c5b72': '#eef2f5', '#1b2640': '#7f93a8', '#5b6b82': '#8c9cac', '#141b30': '#a3b1bf',
};
const ERDE_TAG = { [SCHICHT[3]]: '#93a3b3', [KRUME_HELL[3]]: '#a5b3c1', [KRUME_DUNKEL[3]]: '#8292a3' };
const FENSTER_TAG = { '#1e2a45': HIMMEL_TAG, '#38465e': '#8fa3b6' };
const UNTERSEITE_TAG = {
  ...ERDE_TAG, '#1b2740': '#8394a5', [NACHT_HELL]: '#74869a', [SCHIEFER_HELL]: STAHL, [SCHIEFER]: '#8394a5', [NEBEL]: STAHL, [STEIN]: STAHL,
  '#26334f': WEISS, '#1a2540': '#c9d6e1', '#0a0f22': '#dbe6ee',
};
Bild.tagfarben = {
  fassade: FASSADE_TAG,
  dach: {
    ...FASSADE_TAG, '#5d687e': '#b9c6d2', '#566378': '#8c9cac', '#7b8598': NEBEL, '#28344b': '#8797a8', '#3a475e': '#7a8b9d', '#6c7489': '#a9b6c3',
    '#4c5467': '#a3b1bf', '#353e50': '#8797a8', '#53627a': '#a3b1bf', '#43526a': '#8c9cac', '#8b93a3': WEISS, '#747d90': '#d5dfe7',
    // unser Dach
    [SCHIEFER]: '#5f7287', '#22314a': '#4c5f74', '#263649': '#54677c', '#38495c': '#6d8095',
  },
  wohnung: FENSTER_TAG,
  'wohnung-neu': FENSTER_TAG,
  eingang: FENSTER_TAG,
  dachboden: { [STEIN]: STAHL_HELL, [STAHL_HELL]: STAHL, [STAHL]: SCHIEFER_HELL },
  keller: { [STEIN_HELL]: NEBEL, [STEIN]: '#8797a8', [LICHT]: '#ffe9b8' },
  'haus-0': { [NEBEL]: '#7d8fa2', [STAHL_HELL]: '#66798d', [SCHIEFER_HELL]: SCHIEFER },
  'haus-1': { [STEIN]: STAHL, [STAHL_HELL]: '#4c5f74', [SCHIEFER_HELL]: SCHIEFER },
  'haus-2': { [STEIN_HELL]: '#6d8095', [STAHL_HELL]: STAHL, [SCHIEFER_HELL]: SCHIEFER },
  'haus-3': { [KREIDE]: '#8c9cac', [STAHL_HELL]: '#748699', [SCHIEFER_HELL]: SCHIEFER },
  bahn: { [LICHT]: LICHT_TIEF, [LICHT_TIEF]: '#d99a33' },
  gehweg: {
    '#5b6b7c': '#a3b1bf', '#43526a': '#8c9cac', '#3f5268': '#7d8fa2', '#2f4056': '#6d8095', '#4c6078': '#94a5b6',
    [LICHT]: KREIDE, [STEIN]: STAHL, [NACHT_HELL]: HIMMEL_TAG,
  },
  aufzugschacht: { [NACHT]: SCHACHT_TAG, '#151d33': STAHL, [SCHIEFER_HELL]: STEIN, [STAHL]: NEBEL, [STAHL_HELL]: STEIN_HELL },
  erde: { ...ERDE_TAG, [NEBEL]: KREIDE, [STAHL]: '#6d8095', [STAHL_HELL]: STEIN_HELL },
  unterseite: UNTERSEITE_TAG,
  'unterseite-schmal': UNTERSEITE_TAG,
};

// Maße und Fenster der Modellhäuser, die Seite legt darüber das Licht
const HAEUSER = JSON.parse(readFileSync(`${ZIEL}haeuser.json`, 'utf8'));

const WAND = ['#354258', '#3b4a60', '#2b374d'];

/* Nachbarhäuser links und rechts, senkrecht kachelbar. Unser Haus steht bei x 120 bis 520 davor. */
const NACHBAR = [[0, 113, 0], [527, 113, 1]];

function fassadeZeile(b, y0, hoehe, saat) {
  const z = wuerfel(saat);
  for (const [x, w, art] of NACHBAR) {
    for (let y = 0; y < hoehe; y++) for (let i = 0; i < w; i++) {
      const Y = y0 + y;
      let c = WAND[art];
      if (mod(Y, 5) === 0 && mod(i + (mod(Y, 10) ? 0 : 5), 10) < 6) c = art ? '#334157' : '#2e3a50';
      if (art ? i < 3 : i >= w - 3) c = WAND[2];
      b.punkt(x + i, Y, c);
    }
    for (let y = y0 + 12; y + 24 <= y0 + hoehe; y += 40) for (let k = 0; k < 4; k++) {
      const X = x + 8 + k * 27, an = z() < je(0.42, 0.12), halb = z() < 0.35;
      b.flaeche(X - 2, y - 2, 18, 25, '#4c5b72');
      b.flaeche(X, y, 14, 20, an ? LICHT : '#1b2640');
      if (an) b.flaeche(X, y + 11, 14, 9, LICHT_TIEF);
      if (an && halb) b.flaeche(X, y, 5, 20, '#e6c98a');
      if (!an) for (let q = 0; q < 6; q++) b.punkt(X + 8 - q, y + 3 + q, '#354258');
      b.flaeche(X + 6, y, 2, 20, '#4c5b72');
      b.flaeche(X, y + 7, 14, 1, '#4c5b72');
      b.flaeche(X - 3, y + 22, 20, 2, '#5b6b82');
      if (z() < 0.3) {
        b.flaeche(X, y + 18, 14, 4, STAHL);
        for (let q = 0; q < 5; q++) b.kreis(X + 1 + q * 3, y + 17, 1, q % 2 ? LICHT_TIEF : STEIN);
      }
    }
  }
}

function zeichneFassade() {
  const b = new Bild(640, 240);
  b.flaeche(0, 0, 640, 240, '#141b30');
  fassadeZeile(b, 0, 240, 5);
  b.speichere('fassade');
}

const VOGEL = ['.#...#.', '#.#.#.#', '...#...'];

/* Dach mit Abendhimmel oder Tageshimmel. Die Unterkante sitzt auf der obersten Etage. */
function zeichneDach() {
  const H = 190;
  const b = new Bild(640, H);
  const z = wuerfel(21);
  const himmel = je(
    ['#1e2a45', '#26344e', '#38465e', '#535e75', '#7a808f', '#a3a7af', '#c3c6c7'],
    ['#bfd2e2', '#c6d7e5', '#cedde9', '#d7e3ec', '#e1eaf0', '#eaf0f3', '#f1f3f3'],
  );
  for (let y = 0; y < H; y++) for (let x = 0; x < 640; x++) b.punkt(x, y, verlauf(himmel, y / (H - 34), x, y));
  if (TAG) for (const [x, y] of [[180, 24], [192, 18], [203, 26], [470, 22], [480, 28]]) b.motiv(x - 3, y - 2, VOGEL, { '#': STAHL });
  else for (let i = 0; i < 40; i++) b.punkt(z() * 640, z() * 46, ['#7c8ca2', '#c8d2dd', '#55657e'][Math.floor(z() * 3)]);
  // Mond mit Kratern oder Sonne
  const mond = (i, j) => (Math.hypot(i + 5, j - 5) < 4 || Math.hypot(i - 6, j + 4) < 3 ? '#f0cf8c' : '#ffe3a6');
  const sonne = (i, j) => ((i + j) / 32 + (raster(i, j) - 0.5) * 0.4 > 0.3 ? LICHT_TIEF : LICHT);
  for (let j = -16; j <= 16; j++) for (let i = -16; i <= 16; i++) if (Math.hypot(i, j) <= 16) b.punkt(520 + i, 32 + j, je(mond, sonne)(i, j));
  wolke(b, 54, 40, 48, je('#4c586f', WEISS), je('#424f66', '#dbe4ec'));
  wolke(b, 426, 50, 34, je('#5b667c', WEISS), je('#4c586f', '#dbe4ec'));
  // ferne Dächer
  for (const [x, o, w, h] of [[112, 128, 34, 1], [140, 118, 26, 0], [498, 122, 34, 1], [470, 130, 30, 0], [200, 112, 40, 1], [330, 108, 46, 0], [420, 114, 30, 1]]) {
    for (let i = 0; i < w; i++) b.flaeche(x + i, o + (h ? Math.abs(i - w / 2) * 0.7 : 0), 1, H - o, '#5d687e');
  }
  // Nachbarn
  for (const [x, w, art] of NACHBAR) {
    const o = art ? 96 : 118;
    if (art) {
      b.flaeche(x, o, w, H - o, WAND[1]);
      b.flaeche(x - 3, o - 5, w + 6, 6, '#566378');
      b.flaeche(x - 3, o - 5, w + 6, 1, '#7b8598');
    } else for (let i = 0; i < w + 5; i++) {
      const t = o - 34 + Math.abs(i - w * 0.35) * 0.55;
      b.flaeche(x + i, t, 1, H - t, '#28344b');
      b.flaeche(x + i, t, 1, 2, '#6c7489');
      for (let y = t + 6; y < H - 48; y += 5) b.punkt(x + i, y + (i % 6 < 3 ? 1 : 0), '#3a475e');
    }
  }
  const f = new Bild(640, 240);
  fassadeZeile(f, 0, 240, 9);
  for (const [x, w, art] of NACHBAR) for (let y = art ? 104 : 142; y < H; y++) for (let i = 0; i < w; i++) b.punkt(x + i, y, f.farben[f.daten[(y - (art ? 104 : 142)) * 640 + x + i]]);
  b.flaeche(0, 140, 116, 3, '#566378');
  b.kasten(560, 78, 16, 14, '#4c5467', '#353e50');
  b.flaeche(558, 76, 20, 3, '#6c7489');
  b.kasten(20, 72, 12, 24, '#4c5467', '#353e50');
  b.flaeche(18, 70, 16, 3, '#6c7489');
  // unser Dach
  const O = 100;
  for (let y = O; y < H - 6; y++) {
    const e = Math.round(38 * Math.pow(1 - (y - O) / (H - 6 - O), 1.2));
    for (let x = 114 + e; x < 526 - e; x++) {
      const t = y - O;
      let c = SCHIEFER;
      if (t < 2) c = STEIN;
      else if (t < 4) c = '#22314a';
      else if (mod(t, 6) === 0) c = '#22314a';
      else if (mod(x + (mod(t, 12) < 6 ? 0 : 4), 8) === 0) c = '#263649';
      else if (mod(t, 6) === 1) c = '#38495c';
      if (x < 116 + e || x > 523 - e) c = STAHL;
      b.punkt(x, y, c);
    }
  }
  b.flaeche(110, H - 8, 420, 8, STEIN);
  b.flaeche(110, H - 8, 420, 1, NEBEL);
  b.flaeche(110, H - 2, 420, 2, STAHL);
  for (let x = 114; x < 526; x += 9) b.flaeche(x, H - 5, 4, 3, STAHL_HELL);
  // Gauben
  for (const [x, an] of [[204, 1], [272, 1], [340, 0], [408, 1]]) {
    for (let i = 0; i < 20; i++) b.flaeche(x + 18 - i, 126 + i * 0.6, i * 2 + 2, 1, i < 3 ? STEIN : '#22314a');
    b.flaeche(x + 2, 137, 34, 34, STEIN_HELL);
    b.flaeche(x + 2, 137, 34, 2, STAHL);
    b.flaeche(x + 7, 142, 24, 24, WEISS);
    b.flaeche(x + 9, 144, 20, 20, an ? LICHT : '#1b2640');
    if (an) b.flaeche(x + 9, 156, 20, 8, LICHT_TIEF);
    b.flaeche(x + 18, 144, 2, 20, WEISS);
    b.flaeche(x + 9, 151, 20, 1, WEISS);
    b.flaeche(x + 4, 167, 30, 3, STAHL);
  }
  b.motiv(214, 154, KATZE_SITZT, { '#': NACHT, o: WEISS });
  // Schornsteine, Antenne, Schüssel
  for (const [x, h] of [[300, 26], [452, 20]]) {
    b.kasten(x, O - h, 18, h + 4, '#53627a', '#354258');
    for (let y = O - h + 4; y < O; y += 5) b.flaeche(x + 1, y, 16, 1, '#43526a');
    b.flaeche(x - 2, O - h - 3, 22, 4, STEIN);
    b.flaeche(x + 4, O - h - 7, 10, 4, STAHL);
  }
  for (const [x, y, r] of [[311, 58, 4], [316, 48, 5], [324, 38, 6], [335, 27, 7]]) b.kreis(x, y, r, '#8b93a3', '#747d90');
  b.flaeche(380, O - 34, 1, 34, STAHL);
  for (const [d, w] of [[0, 17], [5, 13], [10, 9]]) b.flaeche(381 - (w >> 1), O - 32 + d, w, 1, STEIN);
  b.kreis(424, O - 9, 6, NEBEL, STEIN);
  b.flaeche(423, O - 4, 2, 5, STAHL);
  b.motiv(222, O - 11, KATZE_LIEGT, { '#': NACHT, o: LICHT });
  // Schornsteinfeger mit Leiter
  mensch(b, 350, O, NACHT, NACHT);
  b.flaeche(348, O - 28, 10, 3, NACHT);
  b.flaeche(350, O - 33, 6, 6, NACHT);
  for (const x of [340, 346]) b.flaeche(x, O - 30, 1, 30, STEIN);
  for (let y = O - 27; y < O; y += 5) b.flaeche(340, y, 7, 1, STEIN);
  // Aufzugturm: Schacht liegt bei x 124 bis 154
  b.kasten(121, 104, 36, H - 112, '#53627a', '#354258');
  for (let y = 109; y < H - 10; y += 5) for (let x = 123 + (y % 2 ? 0 : 5); x < 155; x += 10) b.flaeche(x, y, 6, 1, '#43526a');
  b.flaeche(117, 99, 44, 6, STEIN);
  b.flaeche(117, 99, 44, 1, NEBEL);
  b.kasten(127, 114, 24, 24, je(NACHT, SCHACHT_TAG), STAHL_HELL);
  b.kreis(139, 126, 9, STAHL_HELL);
  b.kreis(139, 126, 7, je(NACHT_HELL, SCHACHT_TAG));
  b.flaeche(132, 125, 15, 2, STAHL_HELL);
  b.flaeche(138, 119, 2, 15, STAHL_HELL);
  b.kreis(139, 126, 2, LICHT);
  b.flaeche(130, 126, 1, 60, STEIN);
  b.flaeche(148, 126, 1, 12, STEIN);
  b.kasten(127, 146, 24, 40, je(NACHT, SCHACHT_TAG), STAHL_HELL);
  b.flaeche(139, 146, 1, 40, STEIN);
  b.speichere('dach');
}

/* Aufzugschacht (kachelbar) und Kabine */
function zeichneAufzug() {
  const b = new Bild(30, 40);
  b.flaeche(0, 0, 30, 40, NACHT);
  for (const x of [2, 26]) {
    b.flaeche(x, 0, 2, 40, SCHIEFER_HELL);
    b.flaeche(x, 0, 1, 40, STAHL);
  }
  b.flaeche(4, 20, 22, 1, '#151d33');
  b.flaeche(0, 8, 3, 3, STAHL_HELL);
  b.flaeche(27, 8, 3, 3, STAHL_HELL);
  b.flaeche(0, 28, 3, 3, STAHL_HELL);
  b.flaeche(27, 28, 3, 3, STAHL_HELL);
  b.flaeche(14, 0, 1, 40, STAHL_HELL);
  b.flaeche(16, 0, 1, 40, STAHL);
  b.speichere('aufzugschacht');
  const k = new Bild(26, 46);
  k.flaeche(9, 0, 8, 3, STEIN);
  k.flaeche(12, 0, 2, 2, NACHT);
  k.kasten(0, 3, 26, 43, STAHL, STAHL_HELL);
  k.flaeche(0, 3, 26, 1, NEBEL);
  k.flaeche(3, 9, 20, 33, LICHT);
  k.flaeche(3, 28, 20, 14, '#fbd183');
  k.flaeche(3, 40, 20, 2, SCHIEFER);
  k.flaeche(9, 5, 8, 2, LICHT);
  mensch(k, 6, 40, SCHIEFER, SCHIEFER_HELL);
  k.flaeche(8, 36 - 14, 2, 1, NACHT);
  k.flaeche(12, 24, 2, 2, HAUT);
  k.flaeche(13, 26, 1, 4, WEISS);
  k.flaeche(14, 29, 2, 1, WEISS);
  k.motiv(15, 30, KATZE_SITZT, { '#': NACHT, o: LICHT });
  k.flaeche(2, 43, 22, 1, SCHIEFER);
  k.speichere('kabine');
}

/* Geschossdecke */
function zeichneDecke() {
  const b = new Bild(32, 8);
  b.flaeche(0, 0, 32, 8, STEIN);
  b.flaeche(0, 0, 32, 1, NEBEL);
  b.flaeche(0, 6, 32, 2, STAHL);
  for (const [x, y] of [[3, 3], [12, 2], [19, 4], [27, 3]]) b.flaeche(x, y, 3, 1, STAHL_HELL);
  b.speichere('decke');
}
const R = 359;

/* Dachboden: Tisch mit den Modellhäusern. Die Häuser und die Bahn liegen als eigene Bilder darüber. */
function zeichneDachboden() {
  const b = new Bild(R, 150), B = 144, M = 179;
  for (let x = 0; x < R; x++) {
    b.flaeche(x, B, 1, 6, STAHL);
    if (x % 24 === 0) b.flaeche(x, B, 1, 6, SCHIEFER_HELL);
  }
  b.flaeche(0, B, R, 1, STAHL_HELL);
  // Balken
  for (const x of [20, 332]) {
    b.flaeche(x, 0, 8, B, SCHIEFER_HELL);
    b.flaeche(x, 0, 1, B, STAHL);
    b.flaeche(x + 5, 0, 1, B, SCHIEFER);
  }
  for (let i = 0; i < 44; i++) {
    b.flaeche(28 + i, 44 - i, 4, 4, SCHIEFER_HELL);
    b.punkt(28 + i, 44 - i, STAHL);
    b.flaeche(328 - i, 44 - i, 4, 4, SCHIEFER_HELL);
  }
  // Spinnennetz
  for (let i = 0; i < 16; i++) {
    b.punkt(i, 16 - i, STAHL);
    b.punkt(i, 24 - i * 1.5, STAHL);
  }
  b.kreis(10, 24, 1, STEIN);
  b.flaeche(10, 8, 1, 15, STAHL);
  // Lampe über dem Tisch
  b.flaeche(M, 0, 1, 14, STEIN);
  for (let i = 0; i < 9; i++) b.flaeche(M - 4 - i * 1.4, 14 + i, 9 + i * 2.8, 1, STEIN);
  b.flaeche(M - 4, 23, 9, 2, LICHT);
  // Tisch
  b.flaeche(M - 86, B - 38, 172, 3, STEIN);
  b.flaeche(M - 86, B - 35, 172, 6, STAHL_HELL);
  b.flaeche(M - 86, B - 30, 172, 1, SCHIEFER);
  for (const x of [M - 80, M + 74]) b.flaeche(x, B - 29, 6, 29, STAHL_HELL);
  b.flaeche(M - 74, B - 10, 148, 2, SCHIEFER_HELL);
  for (let x = M - 84; x < M + 84; x += 4) b.flaeche(x, B - 37, 2, 1, SCHIEFER);
  for (const x of [M - 79, M + 80]) {
    b.flaeche(x, B - 46, 1, 6, SCHIEFER_HELL);
    b.kreis(x, B - 49, 4, STAHL, SCHIEFER_HELL);
  }
  kiste(b, M - 60, B, 26, 18);
  kiste(b, M - 30, B, 18, 12);
  b.kasten(M + 20, B - 16, 40, 16, SCHIEFER_HELL, STAHL);
  b.flaeche(M + 38, B - 11, 5, 4, LICHT_TIEF);
  b.motiv(M - 4, B - 11, KATZE_LIEGT, { '#': NACHT, o: LICHT });
  // Kram links: Schaukelpferd, Truhe, Stehlampe; rechts: Büste, Koffer, Eule
  b.kasten(36, B - 18, 40, 18, STAHL, SCHIEFER);
  b.kasten(34, B - 24, 44, 8, STAHL_HELL, SCHIEFER);
  b.flaeche(53, B - 18, 6, 6, LICHT_TIEF);
  b.flaeche(44, B - 34, 22, 10, NEBEL);
  b.flaeche(46, B - 32, 18, 6, STEIN);
  b.flaeche(48, B - 40, 14, 6, STEIN_HELL);
  mensch(b, 298, B, STEIN, LICHT_TIEF, { arm: 'links' });
  b.kasten(310, B - 14, 20, 14, STAHL_HELL, SCHIEFER);
  b.flaeche(317, B - 17, 6, 3, SCHIEFER);
  b.kasten(343, B - 30, 16, 30, STEIN, STAHL);
  b.flaeche(346, B - 24, 10, 3, SCHIEFER);
  b.flaeche(334, 50, 4, 2, STEIN);
  for (const [y, w] of [[36, 6], [37, 8], [38, 8], [39, 8], [40, 8], [41, 8], [42, 8], [43, 8], [44, 6]]) b.flaeche(341 - w / 2, y, w, 1, STEIN);
  b.flaeche(328, 46, 22, 3, SCHIEFER_HELL);
  b.kreis(339, 39, 1, LICHT);
  b.kreis(343, 39, 1, LICHT);
  b.punkt(341, 41, LICHT_TIEF);
  b.speichere('dachboden');
}

function zeichneBahn() {
  const b = new Bild(34, 9);
  // Bahn
  for (const [x, w] of [[0, 9], [11, 9], [22, 12]]) {
    b.flaeche(x, 2, w, 5, x > 20 ? LICHT_TIEF : LICHT);
    b.flaeche(x + 1, 7, 2, 2, NACHT);
    b.flaeche(x + w - 3, 7, 2, 2, NACHT);
    b.flaeche(x + 2, 3, 2, 2, SCHIEFER);
    b.flaeche(x + 5, 3, 2, 2, SCHIEFER);
  }
  b.flaeche(30, 0, 2, 2, SCHIEFER);
  b.flaeche(9, 5, 2, 1, SCHIEFER);
  b.flaeche(20, 5, 2, 1, SCHIEFER);
  b.speichere('bahn');
}

/** Modellhaus für den Tisch. Die Fenster stehen in haeuser.json und sind hier ohne Licht, das Licht legt die Seite darüber. */
function zeichneHaeuser() {
  HAEUSER.forEach(({ breite: w, hoehe: h, fenster }, art) => {
    const b = new Bild(w, h);
    const flachdach = art === 2;
    const dach = flachdach ? 6 : Math.round((w / 2) * (art === 3 ? 1 : 0.7));
    b.flaeche(2, dach, w - 4, h - dach, [NEBEL, STEIN, STEIN_HELL, KREIDE][art]);
    b.flaeche(w - 6, dach, 4, h - dach, STAHL_HELL);
    if (flachdach) {
      b.flaeche(0, 2, w, 5, SCHIEFER_HELL);
      b.flaeche(0, 2, w, 1, STEIN);
      b.flaeche(6, 0, 5, 2, STAHL);
    }
    for (let i = 0; !flachdach && i < dach; i++) {
      const halb = Math.round(((i + 1) * (w / 2)) / dach);
      b.flaeche(w / 2 - halb, i, halb * 2, 1, i < 1 ? STEIN : SCHIEFER_HELL);
    }
    for (const [x, y] of fenster) {
      b.flaeche(x - 1, y - 1, 9, 10, WEISS);
      // Leer steht: nachts ist die Scheibe dunkel, tags der Rollladen unten. '#43566b' statt SCHIEFER_HELL, das färben die tagfarben um
      for (let q = 0; q < 8; q++) b.flaeche(x, y + q, 7, 1, je(SCHIEFER, q % 2 ? '#43566b' : '#8b9aab'));
    }
    b.flaeche(w / 2 - 2, h - 6, 5, 6, SCHIEFER);
    b.speichere(`haus-${art}`);
  });
}

/* Wohnungen, 178 x 58, Boden bei 52 */
const W = 178, WH = 58, F = 52;

function zimmer(wand, muster, boden = STEIN) {
  const b = new Bild(W, WH);
  b.flaeche(0, 0, W, F, wand);
  if (muster === 'streifen') for (let x = 0; x < W; x += 8) b.flaeche(x, 0, 3, F, NEBEL);
  if (muster === 'punkte') for (let y = 4; y < F; y += 8) for (let x = (y % 16 ? 2 : 6); x < W; x += 8) b.punkt(x, y, STEIN_HELL);
  if (muster === 'fliesen') {
    for (let y = 26; y < F; y += 6) b.flaeche(0, y, W, 1, STEIN_HELL);
    for (let x = 0; x < W; x += 6) b.flaeche(x, 26, 1, F - 26, STEIN_HELL);
    b.flaeche(0, 24, W, 2, STEIN);
  }
  b.flaeche(0, F - 3, W, 3, WEISS);
  b.flaeche(0, F, W, 6, boden);
  b.flaeche(0, F, W, 1, STAHL_HELL);
  for (let x = 5; x < W; x += 22) b.flaeche(x, F + 1, 1, 5, STAHL_HELL);
  return b;
}

function fenster(b, x, y, w = 26, h = 24) {
  b.flaeche(x - 2, y - 2, w + 4, h + 4, WEISS);
  b.flaeche(x, y, w, h, '#1e2a45');
  b.punkt(x + 5, y + 5, NEBEL);
  b.punkt(x + w - 6, y + 9, NEBEL);
  b.flaeche(x, y + h - 6, w, 6, '#38465e');
  b.flaeche(x + 4, y + h - 9, 7, 9, '#38465e');
  b.flaeche(x + w / 2 - 1, y, 2, h, WEISS);
  b.flaeche(x - 3, y + h + 1, w + 6, 2, STAHL_HELL);
}

function haengelampe(b, x, l) {
  b.flaeche(x, 0, 1, l, STAHL);
  for (let i = 0; i < 5; i++) b.flaeche(x - 2 - i, l + i, 5 + i * 2, 1, SCHIEFER);
  b.flaeche(x - 2, l + 5, 5, 2, LICHT_TIEF);
}

/** Am Tag leuchtet die Hängelampe sichtbar: warmer Schein, nur auf der Wand und nicht auf Möbeln */
function lampenschein(b, lampe, l, gestreift = false) {
  if (!TAG) return;
  const oben = l + 7;
  for (let y = oben; y < 49; y++) {
    const halb = 5 + (y - oben) * 0.95;
    for (let x = Math.ceil(lampe - halb); x <= lampe + halb; x++) {
      if (1.05 - (y - oben) / 60 - (Math.abs(x - lampe) / halb) * 0.35 <= raster(x, y)) continue;
      const farbe = b.farben[b.daten[y * b.w + x]];
      if ([KREIDE, '#dfe6eb', '#e7ecef'].includes(farbe)) b.punkt(x, y, '#ffeec9');
      else if (gestreift && x % 8 < 3 && farbe === NEBEL) b.punkt(x, y, '#f6dca6');
    }
  }
}

function tuer(b, x) {
  b.flaeche(x - 2, F - 37, 22, 37, STAHL_HELL);
  b.flaeche(x, F - 35, 18, 35, STEIN);
  b.flaeche(x + 3, F - 31, 12, 11, STEIN_HELL);
  b.flaeche(x + 3, F - 16, 12, 12, STEIN_HELL);
  b.flaeche(x + 14, F - 18, 2, 2, LICHT_TIEF);
}

function regal(b, x, y, w, faecher, saat) {
  const z = wuerfel(saat), h = faecher * 11 + 2;
  b.kasten(x, y - h, w, h, SCHIEFER_HELL, SCHIEFER);
  for (let i = 0; i < faecher; i++) {
    b.flaeche(x, y - 1 - i * 11, w, 1, SCHIEFER);
    for (let q = x + 2; q < x + w - 4;) {
      const bw = 2 + Math.floor(z() * 2), bh = 5 + Math.floor(z() * 4);
      if (z() > 0.15) b.flaeche(q, y - 1 - i * 11 - bh, bw, bh, [NEBEL, STEIN, LICHT_TIEF, WEISS, STAHL_HELL][Math.floor(z() * 5)]);
      q += bw + (z() > 0.8 ? 3 : 0);
    }
  }
}

function sofa(b, x, farbe, tief) {
  b.flaeche(x, F - 20, 46, 14, farbe);
  b.flaeche(x - 4, F - 14, 6, 12, tief);
  b.flaeche(x + 44, F - 14, 6, 12, tief);
  b.flaeche(x, F - 10, 46, 7, tief);
  b.flaeche(x + 22, F - 10, 1, 7, farbe);
  b.flaeche(x, F - 3, 3, 3, SCHIEFER);
  b.flaeche(x + 43, F - 3, 3, 3, SCHIEFER);
}

const katze = (b, x, y = F) => b.motiv(x, y - 10, KATZE_SITZT, KATZE_DRINNEN);
// 3. OG links: Wohnzimmer
function zeichneWohnzimmer() {
  const b = zimmer(KREIDE, 'streifen');
  tuer(b, 6);
  fenster(b, 40, 8);
  haengelampe(b, 90, 6);
  sofa(b, 70, STAHL, SCHIEFER_HELL);
  mensch(b, 86, F - 9, LICHT_TIEF, WEISS, { sitzt: true });
  b.kasten(84, F - 17, 12, 7, NEBEL, SCHIEFER);
  b.motiv(98, F - 21, KATZE_LIEGT, KATZE_DRINNEN);
  b.flaeche(130, F - 34, 1, 34, SCHIEFER);
  b.flaeche(126, F - 40, 9, 7, LICHT);
  b.flaeche(126, F - 1, 9, 1, SCHIEFER);
  b.kasten(145, F - 12, 28, 12, STAHL_HELL, SCHIEFER_HELL);
  b.flaeche(146, F - 30, 26, 17, SCHIEFER);
  b.flaeche(148, F - 28, 22, 13, STEIN);
  b.kreis(160, F - 21, 3, LICHT);
  b.flaeche(62, F - 6, 6, 6, STEIN);
  b.kasten(104, 8, 16, 12, WEISS, STAHL);
  for (let i = 0; i < 7; i++) b.flaeche(106 + i, 17 - i, 12 - i * 1.6, 1, STAHL_HELL);
  lampenschein(b, 90, 6, true);
  b.speichere('wohnung-0');
}
// 3. OG rechts: Klavier
function zeichneKlavierzimmer() {
  const b = zimmer('#dfe6eb', 'punkte');
  regal(b, 4, F, 34, 4, 3);
  fenster(b, 48, 8);
  haengelampe(b, 112, 5);
  b.flaeche(90, F - 30, 44, 24, SCHIEFER);
  b.flaeche(88, F - 32, 48, 3, NACHT_HELL);
  b.flaeche(88, F - 18, 48, 4, WEISS);
  for (let i = 0; i < 12; i++) b.flaeche(91 + i * 4, F - 18, 2, 2, NACHT);
  b.flaeche(90, F - 6, 3, 6, SCHIEFER);
  b.flaeche(131, F - 6, 3, 6, SCHIEFER);
  b.flaeche(105, F - 28, 13, 8, KREIDE);
  b.flaeche(76, F - 9, 11, 2, SCHIEFER);
  b.flaeche(78, F - 7, 1, 7, SCHIEFER);
  b.flaeche(84, F - 7, 1, 7, SCHIEFER);
  mensch(b, 78, F - 9, STEIN, SCHIEFER_HELL, { arm: 'rechts', sitzt: true });
  for (const [x, y] of [[120, 12], [130, 7], [139, 13]]) {
    b.flaeche(x, y, 1, 7, SCHIEFER);
    b.flaeche(x - 2, y + 6, 3, 2, SCHIEFER);
    b.flaeche(x, y, 3, 1, SCHIEFER);
  }
  pflanze(b, 150, F);
  tuer(b, 158);
  katze(b, 94, F - 32);
  lampenschein(b, 112, 5);
  b.speichere('wohnung-1');
}
// 2. OG links: Küche
function zeichneKueche() {
  const b = zimmer(KREIDE, 'fliesen', STAHL_HELL);
  b.kasten(6, F - 40, 20, 40, WEISS, STAHL);
  b.flaeche(6, F - 26, 20, 1, STAHL);
  b.flaeche(22, F - 34, 2, 6, STAHL);
  b.flaeche(22, F - 20, 2, 8, STAHL);
  b.flaeche(10, F - 36, 4, 4, LICHT_TIEF);
  b.flaeche(28, F - 20, 54, 20, STEIN);
  b.flaeche(27, F - 22, 56, 3, SCHIEFER_HELL);
  for (let i = 0; i < 3; i++) b.rahmen(30 + i * 18, F - 17, 15, 15, STAHL_HELL);
  b.flaeche(50, F - 14, 11, 8, SCHIEFER);
  b.flaeche(52, F - 12, 7, 4, LICHT_TIEF);
  b.flaeche(50, F - 29, 12, 7, STAHL);
  b.flaeche(48, F - 27, 16, 1, SCHIEFER);
  for (const [x, y] of [[53, 17], [57, 13], [54, 9]]) b.kreis(x, y, 2, NEBEL);
  mensch(b, 68, F, SCHIEFER, LICHT_TIEF, { arm: 'links' });
  fenster(b, 88, 6, 22, 18);
  haengelampe(b, 134, 6);
  b.flaeche(112, F - 17, 46, 3, SCHIEFER_HELL);
  b.flaeche(116, F - 14, 2, 14, SCHIEFER);
  b.flaeche(152, F - 14, 2, 14, SCHIEFER);
  mensch(b, 104, F - 8, STEIN, SCHIEFER_HELL, { sitzt: true });
  b.flaeche(102, F - 8, 9, 2, SCHIEFER);
  b.flaeche(103, F - 6, 1, 6, SCHIEFER);
  mensch(b, 160, F - 8, LICHT_TIEF, STAHL, { sitzt: true });
  b.flaeche(158, F - 8, 9, 2, SCHIEFER);
  b.flaeche(165, F - 6, 1, 6, SCHIEFER);
  b.flaeche(120, F - 19, 8, 2, WEISS);
  b.flaeche(140, F - 19, 8, 2, WEISS);
  b.flaeche(131, F - 23, 5, 6, NEBEL);
  b.kreis(133, F - 24, 2, LICHT_TIEF);
  lampenschein(b, 134, 6);
  b.speichere('wohnung-2');
}
/* ---------- Ein- und Auszug: Zimmer, offene Tür, Möbel und Figuren als eigene Bilder ---------- */

// Zimmer, in das neue Mieter ziehen. Ohne Möbel, die Tür steht dort, wo sie auch in der leeren Wohnung ist
function zeichneNeueWohnung() {
  const b = zimmer('#dfe6eb', 'punkte');
  tuer(b, 156);
  fenster(b, 18, 8);
  haengelampe(b, 90, 6);
  lampenschein(b, 90, 6);
  b.speichere('wohnung-neu');
}

// Liegt über der geschlossenen Tür, solange jemand hindurchgeht
function zeichneOffeneTuer() {
  const b = new Bild(22, 37);
  b.flaeche(0, 0, 22, 37, STAHL_HELL);
  b.flaeche(2, 2, 18, 35, SCHIEFER);
  b.flaeche(2, 33, 18, 4, SCHIEFER_HELL);
  b.flaeche(16, 2, 4, 35, STEIN);
  b.flaeche(17, 6, 2, 11, STEIN_HELL);
  b.speichere('tuer-offen');
}

/**
 * Drei Einrichtungen nebeneinander, untereinander fünf Stufen des Aufbaus: leer, Kisten, Gestell, Sofa, fertig.
 * Wo die Figur dabei steht und am Ende sitzt, steht im CSS bei .einrichtung0 bis .einrichtung2.
 */
function zeichneEinrichtungen() {
  const b = new Bild(3 * W, 5 * WH);
  const sofas = [[14, STAHL, SCHIEFER_HELL], [66, LICHT_TIEF, '#d99a33'], [98, STAHL_HELL, STAHL]];
  sofas.forEach(([x, farbe, tief], art) => {
    // Jede Stufe auf ein eigenes Blatt, weil die Möbel den Boden bei F erwarten
    const stufen = [1, 2, 3, 4].map(() => new Bild(W, WH));
    const [kisten, gestell, sofaSteht, fertig] = stufen;
    kiste(kisten, x + 2, F, 22, 14);
    kiste(kisten, x + 26, F, 18, 11);
    kiste(kisten, x + 6, F - 14, 15, 9);
    gestell.flaeche(x, F - 7, 46, 4, tief);
    for (const fuss of [x, x + 43]) gestell.flaeche(fuss, F - 3, 3, 3, SCHIEFER);
    gestell.flaeche(x - 4, F - 14, 6, 12, tief);
    kiste(gestell, x + 24, F - 7, 18, 11);
    sofa(sofaSteht, x, farbe, tief);
    kiste(sofaSteht, x + 27, F - 10, 15, 9);
    sofa(fertig, x, farbe, tief);
    if (art === 0) {
      fertig.motiv(38, F - 21, KATZE_LIEGT, KATZE_DRINNEN);
      fertig.flaeche(72, F - 34, 1, 34, SCHIEFER);
      fertig.flaeche(68, F - 40, 9, 7, LICHT);
      fertig.flaeche(68, F - 1, 9, 1, SCHIEFER);
      regal(fertig, 112, F, 32, 3, 21);
    }
    if (art === 1) {
      fertig.kasten(12, F - 12, 30, 12, STAHL_HELL, SCHIEFER_HELL);
      fertig.flaeche(14, F - 13, 26, 1, SCHIEFER);
      fertig.flaeche(20, F - 16, 14, 3, STEIN);
      fertig.kreis(27, F - 17, 1, LICHT);
      for (const bild of [62, 106]) {
        fertig.kasten(bild, 8, 14, 12, WEISS, STAHL);
        fertig.kreis(bild + 7, 14, 3, bild === 62 ? LICHT_TIEF : STAHL_HELL);
      }
      pflanze(fertig, 132, F);
      katze(fertig, 98, F - 9);
    }
    if (art === 2) {
      pflanze(fertig, 12, F);
      fertig.flaeche(26, F - 17, 34, 3, SCHIEFER_HELL);
      for (const bein of [29, 55]) fertig.flaeche(bein, F - 14, 2, 14, SCHIEFER);
      fertig.flaeche(46, F - 22, 5, 5, WEISS);
      katze(fertig, 32, F - 17);
      fertig.kasten(110, 8, 22, 13, WEISS, STAHL);
      for (let q = 0; q < 8; q++) fertig.flaeche(113 + q, 18 - q, 16 - q * 2, 1, STAHL_HELL);
    }
    stufen.forEach((blatt, nr) => {
      for (let y = 0; y < WH; y++) for (let q = 0; q < W; q++) b.punkt(art * W + q, (nr + 1) * WH + y, blatt.farben[blatt.daten[y * W + q]]);
    });
  });
  b.speichere('einrichtung');
}

/** Reihenfolge wie `figur` in daten.ts: erst die Mieter vom Anfang, dann die neuen */
const FIGUREN = [
  [LICHT_TIEF, NEBEL],
  [STEIN, SCHIEFER_HELL],
  [SCHIEFER, LICHT_TIEF],
  [STEIN, STAHL],
  [LICHT_TIEF, SCHIEFER_HELL, 'lang'],
  [SCHIEFER, LICHT_TIEF, 'lang'],
  [SCHIEFER_HELL, STEIN, 'bart'],
  [LICHT_TIEF, STAHL, 'dutt'],
  [LICHT_TIEF, SCHIEFER, 'muetze'],
  [STEIN_HELL, SCHIEFER_HELL, 'lang', 'brille'],
  [NACHT_HELL, NEBEL, 'bart'],
  [NACHT_HELL, STAHL_HELL, 'dutt', 'brille'],
];

/** Je Zeile eine Figur mit Blick nach rechts: zwei Schritte mit Kisten, zweimal Aufbauen, Sitzen. Eine Zelle ist 30 x 30. */
function zeichneFiguren() {
  const Z = 30, b = new Bild(5 * Z, FIGUREN.length * Z);
  FIGUREN.forEach(([haar, jacke, ...extras], nr) => {
    for (let spalte = 0; spalte < 5; spalte++) {
      const x = spalte * Z + 9, B = nr * Z + Z, sitzt = spalte === 4;
      // Beim zweiten Schritt sind die Beine zusammen und der Körper ein Pixel höher
      const y = B - (sitzt ? 9 : spalte === 1 ? 8 : 7);
      const beine = { 0: [-1, 5], 1: [1, 3] }[spalte] ?? [0, 4];
      for (const bein of beine) {
        b.flaeche(x + bein, y, 2, B - y, SCHIEFER);
        b.flaeche(x + bein, B - 1, 3, 1, NACHT);
      }
      mensch(b, x, y, haar, jacke, { sitzt: true, arm: { 2: 'rechts', 3: 'oben' }[spalte] });
      if (extras.includes('lang')) b.flaeche(x - 2, y - 16, 2, 8, haar);
      if (extras.includes('dutt')) b.flaeche(x, y - 21, 4, 3, haar);
      if (extras.includes('bart')) b.flaeche(x + 1, y - 12, 5, 2, haar);
      if (extras.includes('muetze')) b.flaeche(x + 7, y - 16, 2, 1, haar);
      if (extras.includes('brille')) {
        b.flaeche(x, y - 14, 7, 1, STAHL_HELL);
        for (const auge of [2, 5]) b.punkt(x + auge, y - 14, NACHT);
      }
      if (spalte < 2) {
        kiste(b, x + 6, y - 2, 13, 8);
        kiste(b, x + 7, y - 10, 11, 7);
        b.flaeche(x + 2, y - 7, 5, 2, jacke);
        b.flaeche(x + 7, y - 7, 2, 2, HAUT);
      }
    }
  });
  b.speichere('figuren');
}

// 1. OG links: Werkstatt und Schreibtisch
function zeichneArbeitszimmer() {
  const b = zimmer('#e7ecef', 'streifen');
  fenster(b, 10, 8);
  regal(b, 134, F, 40, 3, 8);
  haengelampe(b, 64, 6);
  b.flaeche(38, F - 20, 56, 3, SCHIEFER_HELL);
  b.flaeche(41, F - 17, 3, 17, SCHIEFER);
  b.flaeche(88, F - 17, 3, 17, SCHIEFER);
  b.flaeche(60, F - 34, 22, 13, SCHIEFER);
  b.flaeche(62, F - 32, 18, 9, LICHT);
  b.flaeche(69, F - 21, 4, 1, SCHIEFER);
  mensch(b, 46, F - 10, STEIN, STAHL, { arm: 'rechts', sitzt: true });
  b.flaeche(43, F - 10, 11, 2, NACHT_HELL);
  b.flaeche(48, F - 8, 1, 8, NACHT_HELL);
  b.flaeche(84, F - 25, 5, 5, WEISS);
  for (const x of [104, 122]) {
    b.kreis(x, 26, 7, SCHIEFER);
    b.kreis(x, 26, 5, '#e7ecef');
    b.kreis(x, 26, 1, SCHIEFER);
  }
  b.flaeche(104, 25, 10, 1, LICHT_TIEF);
  for (let i = 0; i < 9; i++) {
    b.punkt(104 + i, 25 - i, LICHT_TIEF);
    b.punkt(113 + i, 25 - i * 0.9, LICHT_TIEF);
  }
  b.flaeche(110, 16, 11, 1, LICHT_TIEF);
  b.flaeche(108, 14, 6, 2, SCHIEFER);
  b.flaeche(119, 13, 5, 1, SCHIEFER);
  katze(b, 146, F - 35);
  lampenschein(b, 64, 6, true);
  b.speichere('wohnung-4');
}
// 1. OG rechts: Bad und Bett
function zeichneBadUndSchlafzimmer() {
  const b = zimmer(KREIDE, 'fliesen');
  b.flaeche(88, 0, 4, F, STEIN);
  b.flaeche(92, 0, 86, F, '#dfe6eb');
  b.flaeche(92, F - 3, 86, 3, WEISS);
  b.flaeche(12, F - 17, 46, 14, WEISS);
  b.flaeche(10, F - 19, 50, 3, NEBEL);
  b.flaeche(14, F - 3, 4, 3, STAHL);
  b.flaeche(52, F - 3, 4, 3, STAHL);
  b.flaeche(12, F - 5, 46, 2, STEIN_HELL);
  b.flaeche(44, F - 25, 6, 6, HAUT);
  b.flaeche(43, F - 27, 8, 3, LICHT_TIEF);
  b.punkt(45, F - 23, NACHT);
  for (const [x, r] of [[20, 3], [26, 4], [33, 3], [38, 3]]) b.kreis(x, F - 20, r, WEISS);
  b.flaeche(28, F - 26, 4, 3, LICHT_TIEF);
  b.flaeche(31, F - 28, 3, 3, LICHT_TIEF);
  b.flaeche(12, 10, 1, 24, STAHL);
  b.flaeche(12, 10, 7, 1, STAHL);
  b.flaeche(17, 11, 5, 2, STAHL);
  b.kasten(66, 8, 14, 14, NEBEL, STAHL);
  b.flaeche(65, F - 20, 16, 5, WEISS);
  b.flaeche(71, F - 15, 4, 15, STEIN_HELL);
  haengelampe(b, 128, 6);
  fenster(b, 98, 8, 20, 20);
  b.flaeche(104, F - 14, 48, 9, WEISS);
  b.flaeche(118, F - 14, 34, 9, STAHL);
  b.flaeche(102, F - 24, 3, 24, SCHIEFER_HELL);
  b.flaeche(152, F - 14, 3, 14, SCHIEFER_HELL);
  b.flaeche(104, F - 5, 48, 2, SCHIEFER_HELL);
  b.flaeche(107, F - 18, 10, 5, NEBEL);
  b.motiv(124, F - 24, KATZE_LIEGT, KATZE_DRINNEN);
  b.kasten(159, F - 40, 17, 40, STAHL_HELL, STAHL);
  b.flaeche(167, F - 40, 1, 40, STAHL);
  lampenschein(b, 128, 6);
  b.speichere('wohnung-5');
}
// leere Wohnung, Licht aus
function zeichneLeereWohnung() {
  const b = new Bild(W, WH), D = '#2c394f';
  b.flaeche(0, 0, W, F, D);
  for (let x = 0; x < W; x += 1) for (let y = 0; y < F; y++) if (raster(x, y) < 0.12 - (y / F) * 0.05) b.punkt(x, y, '#33425a');
  b.flaeche(0, F - 3, W, 3, SCHIEFER_HELL);
  b.flaeche(0, F, W, 6, SCHIEFER_HELL);
  b.flaeche(0, F, W, 1, STAHL);
  for (let x = 5; x < W; x += 22) b.flaeche(x, F + 1, 1, 5, SCHIEFER);
  b.flaeche(20, 8, 30, 28, STAHL);
  b.flaeche(22, 10, 26, 24, '#1e2a45');
  b.punkt(27, 15, NEBEL);
  b.punkt(42, 19, NEBEL);
  b.flaeche(22, 28, 26, 6, '#38465e');
  b.flaeche(34, 10, 2, 24, STAHL);
  for (let i = 0; i < 26; i++) b.flaeche(26 + i * 0.8 + 6, F - 12 + i * 0.45, 24, 1, i < 24 ? '#38465e' : null);
  b.flaeche(89, 0, 1, 12, STAHL);
  b.kreis(89, 14, 2, STAHL_HELL);
  for (let i = 0; i < 38; i++) {
    b.flaeche(104 + i * 0.25, F - 38 + i, 2, 1, STAHL_HELL);
    b.flaeche(116 + i * 0.25, F - 38 + i, 2, 1, STAHL_HELL);
  }
  for (let i = 5; i < 38; i += 7) b.flaeche(105 + i * 0.25, F - 38 + i, 12, 1, STAHL_HELL);
  b.kasten(132, F - 10, 11, 10, STEIN, STAHL);
  b.flaeche(131, F - 11, 13, 2, NEBEL);
  b.flaeche(74, F - 28, 2, 26, STAHL_HELL);
  b.flaeche(70, F - 6, 10, 6, STEIN);
  b.flaeche(156, F - 37, 20, 37, STAHL);
  b.flaeche(158, F - 35, 16, 35, SCHIEFER_HELL);
  b.flaeche(170, F - 18, 2, 2, STEIN);
  b.speichere('wohnung-leer');
}

// leere Wohnung am Tag: Rollladen unten, nur schmale Lichtstreifen fallen auf den Boden
function zeichneLeereWohnungAmTag() {
  const b = new Bild(W, WH);
  b.flaeche(0, 0, W, F, '#7d8ea0');
  for (let x = 0; x < W; x++) for (let y = 0; y < F; y++) if (raster(x, y) < 0.3 - (y / F) * 0.3) b.punkt(x, y, '#738597');
  b.flaeche(0, F - 3, W, 3, STEIN);
  b.flaeche(0, F, W, 6, '#5f7287');
  b.flaeche(0, F, W, 1, SCHACHT_TAG);
  for (let x = 5; x < W; x += 22) b.flaeche(x, F + 1, 1, 5, SCHACHT_TAG);
  b.flaeche(18, 3, 34, 5, STEIN);
  b.flaeche(20, 8, 30, 28, NEBEL);
  for (let q = 0; q < 24; q++) b.flaeche(22, 10 + q, 26, 1, q % 3 === 2 ? '#cfdce6' : STAHL);
  b.flaeche(17, 35, 36, 2, STEIN);
  b.flaeche(54, 8, 1, 22, STEIN);
  for (let q = 0; q < 5; q++) for (let x = 0; x < 24; x++) if ((x + q) % 2) b.punkt(34 + q * 3 + x, F - 13 + q * 2, '#a9b7c4');
  b.flaeche(89, 0, 1, 12, SCHIEFER_HELL);
  b.kreis(89, 14, 2, NEBEL);
  for (let i = 0; i < 38; i++) {
    b.flaeche(104 + i * 0.25, F - 38 + i, 2, 1, SCHIEFER_HELL);
    b.flaeche(116 + i * 0.25, F - 38 + i, 2, 1, SCHIEFER_HELL);
  }
  for (let i = 5; i < 38; i += 7) b.flaeche(105 + i * 0.25, F - 38 + i, 12, 1, SCHIEFER_HELL);
  b.kasten(132, F - 10, 11, 10, STEIN_HELL, SCHIEFER_HELL);
  b.flaeche(131, F - 11, 13, 2, NEBEL);
  b.flaeche(74, F - 28, 2, 26, SCHIEFER_HELL);
  b.flaeche(70, F - 6, 10, 6, STEIN_HELL);
  b.flaeche(156, F - 37, 20, 37, STAHL);
  b.flaeche(158, F - 35, 16, 35, STEIN);
  b.flaeche(170, F - 18, 2, 2, SCHIEFER);
  b.speichere('wohnung-leer');
}

/* Erdgeschoss */
function zeichneEingang() {
  const b = new Bild(R, 100), B = 94;
  boden(b, B);
  // Haustür rechts, davor jemand mit Koffer
  b.flaeche(296, B - 68, 50, 68, STEIN);
  b.flaeche(300, B - 64, 42, 64, SCHIEFER);
  b.flaeche(304, B - 60, 34, 34, '#1e2a45');
  b.flaeche(320, B - 64, 2, 64, STAHL);
  b.flaeche(325, B - 52, 6, 6, HAUT);
  b.flaeche(324, B - 54, 8, 3, SCHIEFER_HELL);
  b.flaeche(323, B - 46, 10, 20, STAHL_HELL);
  b.punkt(309, B - 54, NEBEL);
  b.punkt(313, B - 46, NEBEL);
  b.flaeche(316, B - 24, 3, 3, LICHT_TIEF);
  b.flaeche(290, B - 1, 62, 2, STAHL);
  b.flaeche(320, B - 82, 1, 8, STAHL);
  b.kreis(320, B - 72, 3, LICHT);
  // Briefkästen
  b.kasten(212, B - 58, 58, 34, STEIN, STAHL);
  for (let i = 0; i < 6; i++) {
    const x = 215 + (i % 3) * 18, y = B - 55 + (i > 2 ? 15 : 0);
    b.kasten(x, y, 16, 13, KREIDE, STAHL_HELL);
    b.flaeche(x + 3, y + 3, 10, 2, SCHIEFER);
    b.flaeche(x + 3, y + 8, 6, 2, STEIN);
  }
  b.flaeche(228, B - 62, 9, 5, WEISS);
  katze(b, 246, B - 58);
  b.flaeche(216, B - 24, 3, 24, STAHL);
  b.flaeche(263, B - 24, 3, 24, STAHL);
  mensch(b, 194, B, STEIN, LICHT_TIEF, { arm: 'rechts' });
  b.kasten(208, B - 16, 0, 0, WEISS, STAHL);
  // Einzug: Mensch mit Koffer und Pflanze
  mensch(b, 160, B, SCHIEFER, STAHL);
  b.kasten(168, B - 12, 14, 12, SCHIEFER_HELL, SCHIEFER);
  b.flaeche(172, B - 15, 6, 3, SCHIEFER);
  pflanze(b, 142, B);
  // Fahrrad
  for (const x of [96, 120]) {
    b.kreis(x, B - 8, 8, SCHIEFER);
    b.kreis(x, B - 8, 6, '#dfe6eb');
    b.kreis(x, B - 8, 1, SCHIEFER);
  }
  b.flaeche(96, B - 9, 13, 1, STAHL);
  for (let i = 0; i < 12; i++) {
    b.flaeche(97 + i * 0.6, B - 9 - i, 2, 1, STAHL);
    b.flaeche(109 + i * 0.8, B - 9 - i, 2, 1, STAHL);
  }
  b.flaeche(103, B - 21, 16, 1, STAHL);
  b.flaeche(99, B - 23, 8, 2, SCHIEFER);
  b.flaeche(117, B - 25, 2, 6, SCHIEFER);
  b.flaeche(117, B - 25, 6, 1, SCHIEFER);
  // Treppe links hinauf
  for (let i = 0; i < 12; i++) {
    b.flaeche(0, B - 6 - i * 6, 84 - i * 7, 6, i % 2 ? STEIN_HELL : NEBEL);
    b.flaeche(77 - i * 7, B - 6 - i * 6, 7, 1, STAHL_HELL);
    b.flaeche(80 - i * 7, B - 24 - i * 6, 1, 18, STAHL);
  }
  for (let i = 0; i < 84; i++) b.flaeche(82 - i, B - 25 - Math.floor(i * 6 / 7), 2, 2, SCHIEFER);
  mensch(b, 34, B - 42, LICHT_TIEF, SCHIEFER_HELL);
  b.speichere('eingang');
}

/* Gehweg links und rechts vom Haus */
function zeichneGehweg() {
  const b = new Bild(640, 70), B = 62;
  b.flaeche(0, B, 640, 8, '#5b6b7c');
  b.flaeche(0, B, 640, 1, STEIN);
  for (let x = 0; x < 640; x += 14) b.flaeche(x, B + 1, 1, 7, '#43526a');
  for (const x of [34, 598]) {
    b.flaeche(x, B - 52, 2, 52, STEIN);
    b.flaeche(x - 1, B - 3, 4, 3, STEIN);
    b.flaeche(x - 3, B - 60, 8, 8, LICHT);
    b.flaeche(x - 4, B - 62, 10, 2, STEIN);
  }
  b.flaeche(80, B - 24, 4, 24, SCHIEFER_HELL);
  b.kreis(82, B - 34, 15, '#3f5268', '#2f4056');
  b.kreis(74, B - 42, 8, '#4c6078', '#3f5268');
  b.flaeche(546, B - 11, 36, 8, STAHL);
  b.flaeche(552, B - 18, 22, 8, STAHL);
  b.flaeche(554, B - 16, 8, 6, LICHT);
  b.flaeche(564, B - 16, 8, 6, NACHT_HELL);
  b.kreis(553, B - 3, 3, NACHT);
  b.kreis(575, B - 3, 3, NACHT);
  b.flaeche(580, B - 9, 2, 2, LICHT);
  b.speichere('gehweg');
}

/* Keller */
function zeichneKeller() {
  const b = new Bild(R, 100), B = 94;
  b.flaeche(0, B, R, 6, SCHIEFER_HELL);
  b.flaeche(0, B, R, 1, STAHL_HELL);
  for (let x = 0; x < R; x += 12) b.flaeche(x, B + 2, 6, 2, SCHIEFER);
  b.flaeche(0, 8, R, 5, STAHL);
  b.flaeche(0, 8, R, 1, STEIN);
  b.flaeche(0, 17, R, 3, SCHIEFER_HELL);
  for (let x = 22; x < R; x += 60) b.flaeche(x, 7, 5, 7, STAHL_HELL);
  // Waschmaschinen
  for (const x of [20, 50]) {
    b.kasten(x, B - 32, 27, 32, NEBEL, STAHL);
    b.flaeche(x + 2, B - 30, 23, 5, WEISS);
    b.kreis(x + 21, B - 28, 1, LICHT_TIEF);
    b.kreis(x + 13, B - 13, 9, STAHL_HELL);
    b.kreis(x + 13, B - 13, 7, x === 20 ? '#7f96ac' : NACHT_HELL);
  }
  for (let i = 0; i < 12; i++) b.flaeche(27 + i, B - 13 + Math.sin(i) * 2, 1, 4, WEISS);
  b.kasten(54, B - 42, 20, 10, STEIN, STAHL);
  b.flaeche(56, B - 45, 7, 4, WEISS);
  b.flaeche(64, B - 46, 7, 5, LICHT_TIEF);
  b.flaeche(84, 28, 40, 1, STEIN);
  for (const [x, c, h] of [[87, WEISS, 13], [98, LICHT_TIEF, 9], [105, STEIN, 15], [116, WEISS, 9]]) {
    b.flaeche(x, 28, 7, h, c);
  }
  // Ablesen mit Taschenlampe
  mensch(b, 136, B, SCHIEFER_HELL, LICHT_TIEF, { arm: 'rechts' });
  b.flaeche(149, B - 16, 4, 3, STEIN);
  for (let i = 0; i < 24; i++) for (let j = -Math.floor(i / 3); j <= i / 3; j++) if (raster(i, j) < 0.42 - i * 0.008) b.punkt(154 + i, B - 15 - i * 0.6 + j, LICHT);
  // Zählerschrank
  b.kasten(176, B - 62, 58, 62, STAHL_HELL, SCHIEFER);
  b.flaeche(172, B - 66, 66, 4, STEIN);
  for (let i = 0; i < 6; i++) {
    const x = 181 + (i % 3) * 17, y = B - 57 + (i > 2 ? 26 : 0);
    b.kasten(x, y, 14, 20, KREIDE, SCHIEFER);
    b.flaeche(x + 2, y + 3, 10, 4, NACHT);
    b.flaeche(x + 3, y + 4, 5, 2, WEISS);
    b.flaeche(x + 9, y + 4, 2, 2, LICHT_TIEF);
    b.kreis(x + 7, y + 13, 3, STEIN);
    b.punkt(x + 7, y + 12, SCHIEFER);
  }
  for (const x of [186, 203, 220]) b.flaeche(x, 13, 3, B - 79, STAHL);
  // Vorratsregal und Fahrrad, Maus
  regal(b, 250, B, 54, 5, 14);
  for (let i = 0; i < 6; i++) {
    b.flaeche(253 + i * 8, B - 53, 6, 7, i % 2 ? LICHT_TIEF : STEIN);
    b.flaeche(253 + i * 8, B - 55, 6, 2, WEISS);
  }
  kiste(b, 312, B, 26, 18);
  kiste(b, 318, B - 18, 18, 12);
  b.motiv(322, B - 40, KATZE_SITZT, { '#': NACHT, o: LICHT });
  b.flaeche(343, B - 4, 7, 3, STEIN);
  b.flaeche(349, B - 5, 3, 2, STEIN);
  b.punkt(351, B - 5, NACHT);
  b.flaeche(338, B - 2, 5, 1, STEIN);
  b.speichere('keller');
}

const KONTUR_TAG = '#2d3f51';

/** Dunkle Kontur um alles Gelbe im Ausschnitt, sonst verschwindet der Schlüssel im hellen Himmel */
function umrande(b, x0, y0, w, h) {
  const gelb = (x, y) => [LICHT, LICHT_TIEF, '#fff4d8'].includes(b.farben[b.daten[y * b.w + x]]);
  const rand = [];
  for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) {
    if (!gelb(x, y) && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([i, j]) => gelb(x + i, y + j))) rand.push([x, y]);
  }
  for (const [x, y] of rand) b.punkt(x, y, KONTUR_TAG);
}

/* Unterseite der Insel, daran der Schlüssel */
function zeichneUnterseite(name, knick) {
  const H = knick ? 300 : 250, b = new Bild(640, H), z = wuerfel(17), m = knick ? 462 : 320;
  for (let i = 0; !TAG && i < 120; i++) {
    const y = z() * H, x = z() * 640;
    if (!(knick && x > 124 && x < 330 && y > 140)) b.punkt(x, y, [STAHL_HELL, STEIN, SCHIEFER_HELL][Math.floor(z() * 3)]);
  }
  const tiefe = [];
  let zacke = 0;
  for (let x = 0; x < 640; x++) {
    if (x % 5 === 0) zacke = z() * 14 - 7;
    const d = Math.abs(x - 320) / 320;
    tiefe[x] = Math.round(104 - Math.pow(d, 1.25) * 98 + zacke * (1 - d * 0.6));
    for (let y = 0; y < tiefe[x]; y++) {
      const rest = tiefe[x] - y;
      let c = y / 150 > raster(x + 1, y + 2) ? '#1b2740' : SCHICHT[3];
      if (rest < 3) c = SCHIEFER_HELL;
      else if (rest < 26 && (26 - rest) / 34 > raster(x, y)) c = NACHT_HELL;
      b.punkt(x, y, c);
    }
  }
  for (let i = 0; i < 150; i++) {
    const x = Math.floor(z() * 640), y = z() * tiefe[x] - 6;
    if (y > 0) b.flaeche(x, y, 1 + Math.floor(z() * 3), 1, z() > 0.5 ? KRUME_HELL[3] : KRUME_DUNKEL[3]);
  }
  for (const [x, l] of [[150, 22], [214, 30], [282, 18], [392, 20], [520, 24]]) {
    let q = x;
    for (let y = 0; y < l; y++) {
      if (y % 6 === 4) q += y % 4 ? 1 : -1;
      b.flaeche(q, tiefe[x] - 3 + y, l - y > 10 ? 2 : 1, 1, SCHIEFER_HELL);
    }
  }
  for (const [x, y, w] of knick ? [[52, 118, 46], [560, 148, 50]] : [[226, 150, 34], [396, 128, 30]]) wolke(b, x, y, w, '#26334f', '#1a2540');
  // Seil, Ring, Schlüssel, Anhänger
  const o = tiefe[m], y0 = knick ? 118 : 112;
  b.flaeche(m - 6, o - 5, 13, 4, STEIN);
  for (let y = o - 2; y < y0; y++) b.flaeche(m + (y % 4 < 2 ? 0 : 1), y, 1, 1, NEBEL);
  for (let r = 0; r < 200; r++) {
    const a = r * 0.0314;
    b.flaeche(m + Math.cos(a) * 7, y0 + 7 + Math.sin(a) * 7, 2, 2, STEIN);
  }
  const y1 = y0 + 12;
  b.kreis(m, y1 + 15, 16, LICHT, LICHT_TIEF);
  b.kreis(m, y1 + 15, 8, '#0a0f22');
  for (const [dx, dy] of [[-11, 8], [-9, 5]]) b.flaeche(m + dx, y1 + dy, 3, 3, '#fff4d8');
  b.flaeche(m - 7, y1 + 30, 14, 4, LICHT_TIEF);
  b.flaeche(m - 4, y1 + 34, 8, 50, LICHT);
  b.flaeche(m - 4, y1 + 34, 2, 50, '#fff4d8');
  b.flaeche(m + 2, y1 + 34, 2, 50, LICHT_TIEF);
  for (const [dy, l] of [[58, 13], [66, 9], [74, 15]]) {
    b.flaeche(m + 4, y1 + dy, l, 6, LICHT);
    b.flaeche(m + 4, y1 + dy + 4, l, 2, LICHT_TIEF);
  }
  for (let i = 0; i < 14; i++) b.flaeche(m - 7 - i, y0 + 10 + i, 2, 1, STEIN);
  b.kasten(m - 36, y0 + 22, 22, 28, KREIDE, STEIN);
  b.flaeche(m - 27, y0 + 25, 4, 3, je(NACHT, KONTUR_TAG));
  b.flaeche(m - 32, y0 + 32, 14, 2, STEIN_HELL);
  b.flaeche(m - 32, y0 + 37, 14, 2, STEIN_HELL);
  b.flaeche(m - 32, y0 + 42, 9, 2, STEIN_HELL);
  // kleine Insel mit Katze, die zum Schlüssel hochschaut
  const g = knick ? 256 : 226, n = m + (knick ? 46 : 38);
  for (let dx = -30; dx <= 30; dx++) {
    const t = Math.round((1 - Math.pow(Math.abs(dx) / 30, 1.5)) * 16 + z() * 3);
    for (let y = 0; y < t + 4; y++) b.punkt(n + dx, g + y, y < 1 ? STEIN : y < 3 ? STAHL : t + 4 - y < 3 ? SCHIEFER_HELL : SCHIEFER);
  }
  b.motiv(n - 12, g - 10, KATZE_SITZT.map((q) => q.padEnd(7, '.').split('').reverse().join('')), { '#': je(STAHL, '#0b1023'), o: LICHT });
  b.flaeche(n + 14, g - 20, 1, 20, STEIN);
  b.flaeche(n + 12, g - 24, 5, 5, LICHT);
  if (TAG) umrande(b, m - 20, y0, 44, y1 + 90 - y0);
  b.speichere(name);
}

function zeichneErde() {
  const b = new Bild(640, 240);
  b.flaeche(0, 0, 640, 240, SCHICHT[3]);
  krume(b, 31, 420, KRUME_HELL[3], KRUME_DUNKEL[3], 2, 236);
  for (const [x, y] of [[40, 60], [76, 150], [560, 40], [596, 130], [540, 200]]) {
    b.flaeche(x, y, 9, 5, STAHL);
    b.flaeche(x + 1, y - 1, 7, 1, STAHL_HELL);
    b.flaeche(x + 1, y, 4, 1, STAHL_HELL);
  }
  for (const [x, y, l] of [[26, 104, 24], [556, 88, 28]]) {
    b.flaeche(x, y, l, 3, NEBEL);
    for (const q of [x - 2, x + l - 1]) {
      b.flaeche(q, y - 2, 3, 3, NEBEL);
      b.flaeche(q, y + 2, 3, 3, NEBEL);
    }
  }
  b.speichere('erde');
}
// Schwarzes Brett und Uhr im Erdgeschoss
function zeichneSchwarzesBrett() {
  const b = new Bild(118, 56);
  b.flaeche(0, 4, 88, 52, STAHL);
  b.flaeche(3, 7, 82, 46, STEIN);
  const z = wuerfel(4);
  for (let i = 0; i < 90; i++) b.punkt(3 + z() * 82, 7 + z() * 46, STEIN_HELL);
  for (const [x, y, w, h, c] of [[8, 11, 20, 26, WEISS], [32, 13, 16, 14, LICHT], [31, 31, 20, 17, KREIDE], [55, 11, 25, 17, WEISS], [58, 33, 15, 15, NEBEL], [11, 41, 15, 9, LICHT]]) {
    b.flaeche(x + 1, y + 1, w, h, STAHL_HELL);
    b.flaeche(x, y, w, h, c);
    b.flaeche(x + w / 2 - 1, y - 1, 2, 3, SCHIEFER);
    for (let q = y + 5; q < y + h - 2; q += 3) b.flaeche(x + 3, q, w - 6 - ((q * 5) % 5), 1, STAHL_HELL);
  }
  b.motiv(62, 37, KATZE_SITZT, { '#': SCHIEFER, o: LICHT });
  b.kreis(104, 18, 13, SCHIEFER);
  b.kreis(104, 18, 11, WEISS);
  for (const [x, y] of [[104, 9], [104, 27], [95, 18], [113, 18]]) b.punkt(x, y, SCHIEFER);
  b.flaeche(104, 11, 1, 8, SCHIEFER);
  b.flaeche(104, 18, 6, 1, SCHIEFER);
  b.kreis(104, 18, 1, LICHT_TIEF);
  b.speichere('brett');
}

zeichneFassade();
zeichneDach();
zeichneAufzug();
zeichneDecke();
zeichneDachboden();
zeichneHaeuser();
zeichneBahn();
zeichneWohnzimmer();
zeichneKlavierzimmer();
zeichneKueche();
zeichneNeueWohnung();
zeichneOffeneTuer();
zeichneEinrichtungen();
zeichneFiguren();
zeichneArbeitszimmer();
zeichneBadUndSchlafzimmer();
if (TAG) zeichneLeereWohnungAmTag();
else zeichneLeereWohnung();
zeichneEingang();
zeichneGehweg();
zeichneKeller();
zeichneErde();
zeichneSchwarzesBrett();
zeichneUnterseite('unterseite', true);
zeichneUnterseite('unterseite-schmal', false);

if (!TAG) execFileSync(process.execPath, [fileURLToPath(import.meta.url), '--tag'], { stdio: 'inherit' });
