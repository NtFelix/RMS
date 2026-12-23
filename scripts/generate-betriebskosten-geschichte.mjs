/**
 * Zeichnet die Abrechnungsfabrik der Seite "Betriebskosten" und legt die Bilder neben die Komponente.
 *
 *   node scripts/generate-betriebskosten-geschichte.mjs
 *
 * Ein Lauf zeichnet beide Fassungen: die Nacht für das dunkle Design, den Tag für das helle nach tag/. Rechnung und
 * Umschlag sind in beiden gleich und liegen nur einmal da.
 *
 * Ein Pixel im Bild ist ein Kunstpixel; vergrößert wird erst im Browser. Die Maschinen stehen dort, wo die Seite ihre
 * Knöpfe hinlegt (STATIONEN in daten.ts). Ohne Abhängigkeiten und ohne echten Zufall: gleicher Code, gleiche Dateien.
 */
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  Bild, boden, je, KATZE_DRAUSSEN, KATZE_LIEGT, KATZE_SITZT, kiste, LICHT, LICHT_TIEF, mensch, NACHT, NACHT_HELL, NEBEL, pflanze, raster,
  rohrWaagerecht, SCHIEFER, SCHIEFER_HELL, STAHL, STAHL_HELL, STEIN, STEIN_HELL, TAG, verlauf, WEISS, wolke, wuerfel,
} from './pixel-kern.mjs';

Bild.ziel = fileURLToPath(new URL('../app/modern/components/betriebskosten-geschichte/', import.meta.url));

const BREITE = 640;
const HOEHE = 270;
/** Boden, auf dem alles steht. Darunter geht im CSS dieselbe Farbe weiter (--boden). */
const GRUND = 236;
const HALLE = { links: 52, rechts: 540, decke: 74 };
/** Oberkante des Laufbands */
const BAND = 184;

/* ---------- Draußen ---------- */

function zeichneHimmel(b) {
  const farben = je(
    ['#1e2a45', '#28364f', '#3a475e', '#555f76', '#767c8f', '#9ea3ad', '#c3c6c7'],
    ['#bfd2e2', '#c6d7e5', '#cedde9', '#d7e3ec', '#e1eaf0', '#eaf0f3', '#f1f3f3'],
  );
  for (let y = 0; y < GRUND; y++) for (let x = 0; x < BREITE; x++) b.punkt(x, y, verlauf(farben, y / GRUND, x, y));
  const z = wuerfel(3);
  if (!TAG) for (let i = 0; i < 60; i++) b.punkt(z() * BREITE, z() * 62, ['#7c8ca2', '#c8d2dd', '#55657e'][Math.floor(z() * 3)]);
  b.kreis(566, 30, 15, je('#f1e6c8', LICHT), je('#d9cda9', LICHT_TIEF));
  if (!TAG) for (const [x, y, r] of [[561, 26, 3], [571, 34, 2], [563, 37, 1]]) b.kreis(x, y, r, '#d9cda9');
  wolke(b, 24, 30, 44, je('#4c586f', WEISS), je('#424f66', '#dbe4ec'));
  wolke(b, 330, 20, 36, je('#4c586f', WEISS), je('#424f66', '#dbe4ec'));
}

/** Stadt am Horizont: [links, Breite, Höhe, mit Giebel] */
function zeichneFerne(b) {
  const [wand, fenster] = je(['#4c576d', '#3e4a60'], ['#b9c6d2', '#a3b1bf']);
  for (const [x, breite, hoehe, giebel] of [[0, 34, 90, false], [28, 40, 70, true], [574, 34, 84, false], [604, 40, 100, true]]) {
    for (let i = 0; i < breite; i++) {
      const oben = Math.floor(GRUND - hoehe + (giebel ? Math.abs(i - breite / 2) * 0.7 : 0));
      b.flaeche(x + i, oben, 1, GRUND - oben, wand);
      if (giebel || i % 7 !== 3) continue;
      for (let y = oben + 5; y < GRUND - 4; y += 8) b.flaeche(x + i, y, 2, 3, !TAG && (x + i * 3 + y) % 5 === 0 ? LICHT_TIEF : fenster);
    }
  }
}

function zeichneBoden(b) {
  const z = wuerfel(8);
  const [flaeche, hell, dunkel] = je(['#161e36', '#28324f', '#0e1529'], ['#a5b3c1', '#b3c0cc', '#94a4b3']);
  b.flaeche(0, GRUND, BREITE, HOEHE - GRUND, flaeche);
  b.flaeche(0, GRUND, BREITE, 4, je(STAHL, STEIN));
  b.flaeche(0, GRUND, BREITE, 1, je(STEIN, NEBEL));
  for (let x = 0; x < BREITE; x += 18) b.flaeche(x, GRUND + 1, 1, 3, je(SCHIEFER, STAHL));
  for (let i = 0; i < 90; i++) b.flaeche(z() * BREITE, GRUND + 7 + z() * 26, 3, 1, z() < 0.5 ? hell : dunkel);
}

function zeichnePostauto(b) {
  b.kasten(556, GRUND - 40, 46, 34, LICHT_TIEF, '#c98a2c');
  b.flaeche(557, GRUND - 39, 44, 3, LICHT);
  b.flaeche(602, GRUND - 28, 20, 22, LICHT_TIEF);
  b.flaeche(606, GRUND - 25, 13, 10, je(SCHIEFER, '#dcecf5'));
  b.flaeche(620, GRUND - 10, 3, 4, je(LICHT, WEISS));
  b.flaeche(568, GRUND - 30, 20, 13, WEISS);
  for (let i = 0; i < 10; i++) {
    b.punkt(568 + i, GRUND - 30 + i * 0.7, STAHL);
    b.punkt(587 - i, GRUND - 30 + i * 0.7, STAHL);
  }
  for (const x of [570, 610]) {
    b.kreis(x, GRUND - 5, 6, NACHT);
    b.kreis(x, GRUND - 5, 2, STEIN);
  }
}

/* ---------- Halle ---------- */

function zeichneDach(b) {
  const { links, rechts, decke } = HALLE;
  const [ziegel, fuge] = je([SCHIEFER, NACHT_HELL], ['#5f7287', '#4c5f74']);
  for (const [x, h] of [[96, 56], [126, 44]]) {
    b.kasten(x, decke - h + 14, 14, h, je(STAHL, '#a3b1bf'), je(SCHIEFER_HELL, '#8c9cac'));
    for (let y = decke - h + 20; y < decke; y += 5) b.flaeche(x + 1, y, 12, 1, je(SCHIEFER_HELL, STEIN));
    b.flaeche(x - 2, decke - h + 11, 18, 4, je(STAHL_HELL, STAHL));
  }
  for (const [x, y, r] of [[106, 22, 4], [112, 14, 5], [121, 7, 6]]) b.kreis(x, y, r, je(STAHL, WEISS), je(SCHIEFER_HELL, '#cfd8e0'));
  // Sheddach: sechs Zacken, die steile Seite trägt die Fenster
  for (let k = 0; k < 6; k++) {
    const x = links + 8 + k * 80;
    for (let i = 0; i < 76; i++) b.flaeche(x + i, decke - 26 + i * 0.34, 1, 27 - i * 0.34, i < 3 ? STEIN : ziegel);
    for (let i = 5; i < 76; i += 9) for (let y = decke - 22 + i * 0.34; y < decke; y += 5) b.flaeche(x + i, y, 4, 1, fuge);
    b.flaeche(x, decke - 27, 3, 27, je(LICHT, NEBEL));
  }
  b.motiv(236, decke - 31, KATZE_SITZT, KATZE_DRAUSSEN);
  b.flaeche(links - 6, decke, rechts - links + 12, 6, STEIN);
  b.flaeche(links - 6, decke, rechts - links + 12, 1, NEBEL);
  b.flaeche(links - 6, decke + 5, rechts - links + 12, 1, STAHL);
}

function zeichneHalle(b) {
  const { links, rechts, decke } = HALLE;
  const breite = rechts - links;
  b.flaeche(links, decke + 6, breite, GRUND - decke - 6, je(NEBEL, '#dfe6eb'));
  for (let x = links + 4; x < rechts; x += 8) for (let y = decke + 12; y < GRUND - 40; y += 8) b.punkt(x + (y % 16 ? 4 : 0), y, je(STEIN, STEIN_HELL));
  b.flaeche(links, GRUND - 44, breite, 44, je(STEIN_HELL, '#cfd8e0'));
  b.flaeche(links, GRUND - 45, breite, 2, STEIN);
  for (const x of [150, 236, 402, 470]) {
    b.flaeche(x - 2, decke + 16, 36, 40, WEISS);
    b.flaeche(x, decke + 18, 32, 36, je(NACHT_HELL, '#bcd0e0'));
    b.flaeche(x, decke + 42, 32, 12, je(SCHIEFER, '#a9bccc'));
    for (const q of [10, 21]) b.flaeche(x + q, decke + 18, 1, 36, WEISS);
    for (const q of [11, 23]) b.flaeche(x, decke + 18 + q, 32, 1, WEISS);
  }
  // Nachts brennt in der Halle Licht
  if (!TAG) {
    for (const x of [135, 220, 390, 505]) {
      for (let y = 0; y < 60; y++) {
        const halb = Math.round(y * 0.42) + 5;
        for (let i = -halb; i <= halb; i++) if (raster(x + i, y) < 0.42 - y / 170) b.punkt(x + i, decke + 16 + y, LICHT);
      }
      b.flaeche(x, decke + 6, 1, 6, SCHIEFER);
      b.flaeche(x - 5, decke + 12, 11, 3, SCHIEFER);
      b.flaeche(x - 3, decke + 15, 7, 2, LICHT);
    }
  }
  b.flaeche(links - 6, decke + 6, 6, GRUND - decke - 6, STEIN);
  b.flaeche(links - 6, decke + 6, 1, GRUND - decke - 6, NEBEL);
  // Rechts steht das Tor offen, davor wartet das Postauto
  b.flaeche(rechts, decke + 6, 6, 60, STEIN);
  b.flaeche(rechts, decke + 6, 1, 60, NEBEL);
  for (let q = 0; q < 5; q++) b.flaeche(rechts, decke + 66 + q * 4, 6, 3, q % 2 ? LICHT : SCHIEFER);
}

function blatt(b, x, y, w = 9, h = 11) {
  b.flaeche(x, y, w, h, WEISS);
  b.flaeche(x + w - 1, y, 1, h, NEBEL);
  for (let q = y + 2; q < y + h - 2; q += 2) b.flaeche(x + 2, q, w - 4 - (q % 4 ? 1 : 0), 1, STAHL_HELL);
}

function zahnrad(b, x, y, r, farbe, mitte) {
  for (let a = 0; a < 8; a++) b.flaeche(x + Math.cos((a * Math.PI) / 4) * r - 2, y + Math.sin((a * Math.PI) / 4) * r - 2, 5, 5, farbe);
  b.kreis(x, y, r, farbe);
  b.kreis(x, y, Math.round(r * 0.45), mitte);
  b.kreis(x, y, 1, NACHT);
}

/** Station 1: In den Trichter fallen die Rechnungen. */
function zeichneTrichter(b, x) {
  const oben = HALLE.decke + 30;
  for (let i = 0; i < 26; i++) b.flaeche(x - 26 + i * 0.62, oben + i, 52 - i * 1.24, 1, i < 2 ? NEBEL : STAHL_HELL);
  for (let i = 3; i < 26; i++) b.flaeche(x + 22 - i * 0.62, oben + i, 3, 1, STAHL);
  b.flaeche(x - 10, oben + 26, 20, 40, STAHL_HELL);
  b.flaeche(x + 6, oben + 26, 4, 40, STAHL);
  b.flaeche(x - 12, oben + 40, 24, 3, STEIN);
  b.flaeche(x - 12, oben + 60, 24, 4, SCHIEFER_HELL);
  for (const [i, y] of [[-14, 86], [4, 82], [-6, 94], [12, 92]]) blatt(b, x + i, y);
}

function zeichneLaufband(b) {
  b.flaeche(66, BAND, 454, 10, SCHIEFER);
  b.flaeche(66, BAND, 454, 2, SCHIEFER_HELL);
  b.flaeche(66, BAND + 8, 454, 2, NACHT_HELL);
  for (let x = 72; x < 516; x += 14) {
    b.kreis(x, BAND + 5, 3, STAHL_HELL, SCHIEFER);
    b.punkt(x, BAND + 5, WEISS);
  }
  for (let x = 84; x < 520; x += 62) {
    b.flaeche(x, BAND + 10, 5, GRUND - BAND - 10, STAHL);
    b.flaeche(x, BAND + 10, 1, GRUND - BAND - 10, STAHL_HELL);
    b.flaeche(x - 3, GRUND - 3, 11, 3, SCHIEFER_HELL);
  }
}

/** Station 2: Pult mit Zähleruhr und Warnlampe. */
function zeichnePruefpult(b, x) {
  b.kasten(x - 27, BAND - 46, 54, 46, STAHL_HELL, STAHL);
  b.flaeche(x - 27, BAND - 46, 54, 2, NEBEL);
  b.kreis(x, BAND - 27, 14, SCHIEFER);
  b.kreis(x, BAND - 27, 12, WEISS);
  for (const [i, j] of [[-10, 0], [10, 0], [0, -10], [-7, -7], [7, -7]]) b.punkt(x + i, BAND - 27 + j, SCHIEFER);
  for (let i = 0; i < 9; i++) b.punkt(x + i * 0.8, BAND - 27 - i * 0.8, LICHT_TIEF);
  b.kreis(x, BAND - 27, 2, SCHIEFER);
  b.flaeche(x - 21, BAND - 9, 42, 9, SCHIEFER);
  b.flaeche(x - 25, BAND - 54, 3, 8, STAHL);
  b.kreis(x - 24, BAND - 57, 4, LICHT, LICHT_TIEF);
}

/** Station 3: Der Umlageschlüssel greift in die Zahnräder, sechs Rohre führen zu den sechs Wohnungen. */
function zeichneSchluesselwerk(b, x) {
  const l = x - 54;
  b.kasten(l, BAND - 72, 108, 72, SCHIEFER_HELL, SCHIEFER);
  b.flaeche(l, BAND - 72, 108, 3, STAHL_HELL);
  b.flaeche(l + 6, BAND - 64, 96, 44, NACHT_HELL);
  zahnrad(b, l + 30, BAND - 42, 14, STEIN, STAHL);
  zahnrad(b, l + 80, BAND - 46, 11, STEIN_HELL, STAHL);
  zahnrad(b, l + 57, BAND - 33, 8, STAHL_HELL, SCHIEFER);
  b.kreis(l + 54, BAND - 54, 7, LICHT, LICHT_TIEF);
  b.kreis(l + 54, BAND - 54, 3, NACHT_HELL);
  b.flaeche(l + 60, BAND - 55, 22, 3, LICHT);
  b.flaeche(l + 74, BAND - 52, 3, 5, LICHT_TIEF);
  b.flaeche(l + 79, BAND - 52, 3, 4, LICHT_TIEF);
  b.flaeche(l + 6, BAND - 18, 96, 18, SCHIEFER);
  for (let i = 0; i < 6; i++) {
    b.kreis(l + 16 + i * 15, BAND - 14, 2, LICHT);
    const oben = HALLE.decke + 6;
    const hoehe = BAND - 72 - oben;
    b.flaeche(l + 14 + i * 15, oben, 5, hoehe, STEIN);
    b.flaeche(l + 14 + i * 15, oben, 1, hoehe, NEBEL);
    b.flaeche(l + 18 + i * 15, oben, 1, hoehe, STAHL);
    b.flaeche(l + 12 + i * 15, oben + 14, 9, 3, STAHL_HELL);
  }
}

/** Station 4: Druckwerk. */
function zeichneDruckwerk(b, x) {
  b.kasten(x - 31, BAND - 40, 62, 40, je(STEIN_HELL, NEBEL), STAHL);
  b.flaeche(x - 31, BAND - 40, 62, 3, WEISS);
  b.kasten(x - 21, BAND - 56, 42, 16, STAHL_HELL, STAHL);
  blatt(b, x - 13, BAND - 68, 12, 14);
  blatt(b, x + 3, BAND - 64, 12, 10);
  b.flaeche(x - 23, BAND - 26, 46, 5, SCHIEFER);
  b.flaeche(x - 19, BAND - 21, 38, 8, WEISS);
  for (let i = 0; i < 3; i++) b.flaeche(x - 25 + i * 7, BAND - 34, 4, 3, i ? STAHL : LICHT_TIEF);
}

function zeichneFabrik() {
  const b = new Bild(BREITE, HOEHE);
  zeichneHimmel(b);
  zeichneFerne(b);
  zeichneDach(b);
  zeichneHalle(b);
  zeichneBoden(b);
  zeichneTrichter(b, 92);
  zeichneLaufband(b);
  zeichnePruefpult(b, 177);
  zeichneSchluesselwerk(b, 316);
  zeichneDruckwerk(b, 441);
  mensch(b, 222, GRUND, SCHIEFER, LICHT_TIEF, { arm: 'oben' });
  mensch(b, 386, GRUND, LICHT_TIEF, SCHIEFER_HELL, { arm: 'links' });
  mensch(b, 494, GRUND, STEIN, STAHL, { arm: 'rechts' });
  kiste(b, 506, GRUND - 12, 16, 11);
  kiste(b, 124, GRUND, 20, 14);
  kiste(b, 128, GRUND - 14, 13, 9);
  b.motiv(414, GRUND - 11, KATZE_LIEGT, KATZE_DRAUSSEN);
  zeichnePostauto(b);
  b.speichere('fabrik');
}

/* ---------- Was sich bewegt ---------- */

function zeichneBlatt() {
  const b = new Bild(11, 13);
  b.flaeche(0, 0, 11, 13, STAHL);
  blatt(b, 1, 1);
  b.speichere('blatt');
}

function zeichneBrief() {
  const b = new Bild(15, 11);
  b.kasten(0, 0, 15, 11, WEISS, STAHL);
  for (let i = 0; i < 7; i++) {
    b.punkt(1 + i, 1 + i * 0.7, STAHL_HELL);
    b.punkt(13 - i, 1 + i * 0.7, STAHL_HELL);
  }
  b.kreis(7, 6, 1, LICHT_TIEF);
  b.speichere('brief');
}

/** Kachel des Rohrs, das die Räume unter der Fabrik verbindet */
function zeichneRohr() {
  const b = new Bild(13, 24);
  b.flaeche(2, 0, 9, 24, je(STAHL, STEIN));
  b.flaeche(2, 0, 2, 24, je(STEIN, NEBEL));
  b.flaeche(9, 0, 2, 24, je(SCHIEFER, STAHL));
  b.flaeche(0, 10, 13, 4, STAHL_HELL);
  b.flaeche(0, 10, 13, 1, STEIN_HELL);
  b.speichere('rohr');
}

/* ---------- Räume unter der Fabrik. Der Hintergrund bleibt durchsichtig, die Wandfarbe kommt aus dem CSS ---------- */

const RAUM = 408;

/** Sechs Wasserzähler, einer je Wohnung. Die Warnlampe am auffälligen Zähler schaltet die Seite (.warnlampe). */
function zeichnePruefstand() {
  const b = new Bild(RAUM, 92);
  const B = 86;
  boden(b, B, je(SCHIEFER_HELL, NEBEL), je(SCHIEFER, STEIN_HELL));
  rohrWaagerecht(b, 0, B - 30, RAUM);
  for (let i = 0; i < 6; i++) {
    const x = 74 + i * 44;
    b.flaeche(x - 1, B - 19, 3, 19, STAHL);
    b.flaeche(x - 6, B - 2, 13, 2, STAHL_HELL);
    for (const seite of [-17, 13]) {
      b.flaeche(x + seite, B - 37, 5, 14, STEIN);
      b.flaeche(x + seite, B - 37, 1, 14, NEBEL);
    }
    b.kreis(x, B - 30, 13, SCHIEFER);
    b.kreis(x, B - 30, 11, WEISS);
    b.flaeche(x - 7, B - 34, 15, 5, NACHT_HELL);
    for (let q = 0; q < 4; q++) b.flaeche(x - 5 + q * 3, B - 33, 2, 3, q < 3 ? WEISS : LICHT);
    b.flaeche(x - 1, B - 26, 3, 3, STAHL);
    b.flaeche(x, B - 53, 1, 10, STAHL);
    b.kasten(x - 4, B - 62, 9, 9, STAHL, STAHL_HELL);
    b.flaeche(x - 2, B - 60, 5, 5, SCHIEFER);
  }
  b.kreis(26, B - 30, 10, LICHT_TIEF);
  b.kreis(26, B - 30, 7, STAHL);
  b.flaeche(17, B - 31, 19, 3, LICHT_TIEF);
  b.flaeche(25, B - 39, 3, 19, LICHT_TIEF);
  mensch(b, 316, B, SCHIEFER_HELL, LICHT_TIEF, { arm: 'links' });
  b.flaeche(303, B - 18, 6, 8, WEISS);
  b.flaeche(304, B - 16, 4, 1, STAHL);
  b.flaeche(304, B - 14, 3, 1, STAHL);
  b.flaeche(346, B - 16, 46, 3, STEIN);
  b.flaeche(349, B - 13, 3, 13, STAHL);
  b.flaeche(386, B - 13, 3, 13, STAHL);
  b.motiv(360, B - 27, KATZE_LIEGT, KATZE_DRAUSSEN);
  b.speichere('pruefstand');
}

/** Sechs Briefkästen, in jedem steckt ein Umschlag. */
function zeichneBriefkaesten() {
  const b = new Bild(RAUM, 96);
  const B = 90;
  boden(b, B, je(SCHIEFER_HELL, NEBEL), je(SCHIEFER, STEIN_HELL));
  // Haustür mit Oberlicht
  b.flaeche(24, B - 68, 44, 68, STEIN);
  b.flaeche(28, B - 64, 36, 64, je(STAHL, SCHIEFER));
  b.flaeche(32, B - 60, 28, 28, je(NACHT, '#c9dae7'));
  b.flaeche(45, B - 60, 2, 28, je(STAHL, SCHIEFER));
  b.flaeche(32, B - 47, 28, 2, je(STAHL, SCHIEFER));
  b.flaeche(57, B - 24, 3, 4, LICHT_TIEF);
  mensch(b, 100, B, LICHT_TIEF, STAHL_HELL, { arm: 'rechts' });
  b.flaeche(97, B - 18, 3, 12, LICHT_TIEF);
  b.kasten(113, B - 21, 12, 8, WEISS, STAHL);
  b.kasten(134, B - 66, 152, 48, STAHL, STAHL_HELL);
  b.flaeche(132, B - 68, 156, 4, STEIN);
  for (let i = 0; i < 6; i++) {
    const x = 138 + i * 24;
    b.kasten(x, B - 60, 22, 38, je(NEBEL, WEISS), SCHIEFER);
    b.flaeche(x + 4, B - 50, 14, 3, SCHIEFER);
    b.kasten(x + 5, B - 58, 12, 10, WEISS, STAHL);
    for (let k = 0; k < 5; k++) {
      b.punkt(x + 6 + k, B - 57 + k * 0.7, STAHL_HELL);
      b.punkt(x + 15 - k, B - 57 + k * 0.7, STAHL_HELL);
    }
    b.flaeche(x + 4, B - 48, 14, 2, SCHIEFER);
    b.flaeche(x + 5, B - 40, 12, 4, STEIN);
    b.flaeche(x + 16, B - 32, 2, 4, LICHT_TIEF);
  }
  for (const x of [146, 270]) b.flaeche(x, B - 18, 4, 18, STAHL_HELL);
  b.motiv(204, B - 78, KATZE_SITZT, KATZE_DRAUSSEN);
  mensch(b, 306, B, SCHIEFER_HELL, STEIN, { arm: 'links' });
  b.kasten(290, B - 20, 9, 7, WEISS, STAHL);
  pflanze(b, 346, B);
  b.kasten(366, B - 62, 24, 18, WEISS, STAHL_HELL);
  for (let i = 0; i < 4; i++) b.flaeche(369, B - 58 + i * 3, 16 - (i % 2) * 5, 1, STAHL_HELL);
  b.speichere('briefkaesten');
}

zeichneFabrik();
if (!TAG) {
  zeichneBlatt();
  zeichneBrief();
}
zeichneRohr();
zeichnePruefstand();
zeichneBriefkaesten();

if (!TAG) execFileSync(process.execPath, [fileURLToPath(import.meta.url), '--tag'], { stdio: 'inherit' });
