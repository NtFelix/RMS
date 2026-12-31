/**
 * Zeichnet die Bilder der API-Seite: ein Güterzug, jeder Wagen ist ein Endpunkt.
 *
 * Ausführen: node scripts/generate-api-geschichte.mjs  (zeichnet erst die Nacht-, dann mit --tag die Tagfassung)
 */
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  NACHT,
  NACHT_HELL,
  SCHIEFER,
  SCHIEFER_HELL,
  STAHL,
  STAHL_HELL,
  STEIN,
  STEIN_HELL,
  NEBEL,
  KREIDE,
  WEISS,
  LICHT,
  LICHT_TIEF,
  HAUT,
  TAG,
  wuerfel,
  Bild,
  KATZE_SITZT,
  mensch,
  pflanze,
} from './pixel-kern.mjs';
import { KATER, GLAS, GOLD, HIMMEL, himmel, gestirn, wolken, ferne, daemmern, nachts, fenster, putz, giebel, blatt, streifen } from './pixel-strasse.mjs';

Bild.ziel = fileURLToPath(new URL('../app/modern/components/api-geschichte/', import.meta.url));

function gleis() {
  const W = 640,
    H = 270,
    G = 216,
    b = new Bild(W, H);
  himmel(b, G, HIMMEL);
  gestirn(b, 76, 40, 15);
  wolken(b, [
    [130, 40, 52],
    [356, 26, 44],
    [520, 54, 34],
  ]);
  ferne(b, G, [
    [0, 44, 96, 0],
    [40, 40, 74, 1],
    [176, 40, 110, 0],
    [212, 50, 82, 1],
    [370, 44, 104, 1],
    [410, 34, 80, 0],
    [590, 50, 90, 0],
  ]);
  const himmelfarben = [...b.farben];
  // Bahnhofshalle mit Uhr, Stellwerk, Kran
  putz(b, 80, G - 104, 104, 104, '#dfe6eb', '#cfd8e0');
  giebel(b, 132, G - 104, 60, 26);
  b.kreis(132, G - 82, 11, SCHIEFER);
  b.kreis(132, G - 82, 9, WEISS);
  b.flaeche(132, G - 89, 1, 7, SCHIEFER);
  b.flaeche(132, G - 82, 5, 1, SCHIEFER);
  for (const x of [92, 160]) fenster(b, x, G - 92, 14, 20, !TAG);
  b.flaeche(278, G - 72, 6, 72, STAHL);
  b.flaeche(330, G - 72, 6, 72, STAHL);
  for (let k = 0; k < 46; k += 1) {
    b.punkt(284 + k, G - 68 + k * 0.9, STAHL_HELL);
    b.punkt(329 - k, G - 68 + k * 0.9, STAHL_HELL);
  }
  b.flaeche(268, G - 116, 78, 44, KREIDE);
  b.flaeche(268, G - 116, 78, 2, WEISS);
  b.flaeche(272, G - 106, 70, 22, NACHT_HELL);
  for (const x of [288, 306, 324]) b.flaeche(x, G - 106, 2, 22, KREIDE);
  mensch(b, 296, G - 84, LICHT_TIEF, STAHL, { sitzt: true, arm: 'rechts' });
  b.flaeche(268, G - 84, 78, 12, STEIN_HELL);
  b.flaeche(260, G - 122, 94, 7, '#5f7287');
  b.flaeche(260, G - 122, 94, 1, STAHL_HELL);
  b.motiv(326, G - 132, KATZE_SITZT, KATER);
  // Lagerhaus rechts: Mietevo
  putz(b, 470, G - 122, 150, 122);
  b.flaeche(462, G - 130, 166, 9, '#5f7287');
  b.flaeche(462, G - 130, 166, 1, STAHL_HELL);
  for (const x of [484, 520, 556, 590]) fenster(b, x, G - 112, 18, 20, !TAG || x === 520 || x === 590);
  // Signal
  b.flaeche(222, G - 104, 4, 104, SCHIEFER);
  b.flaeche(218, G - 3, 12, 3, SCHIEFER);
  for (let i = 0; i < 26; i++) b.flaeche(226 + i, G - 100 - i * 0.6, 1, 6, i > 19 ? WEISS : LICHT_TIEF);
  b.kreis(224, G - 88, 3, LICHT);
  // Gleis und Zug
  const T = G;
  b.flaeche(0, T, W, H - T, '#93a3b3');
  const z = wuerfel(3);
  for (let i = 0; i < 260; i++) b.flaeche(z() * W, T + 2 + z() * 14, 2, 1, z() < 0.5 ? '#b3c0cc' : '#7b8c9d');
  for (let x = 0; x < W; x += 12) b.flaeche(x, T + 3, 7, 4, STAHL);
  b.flaeche(0, T, W, 2, SCHIEFER);
  b.flaeche(0, T, W, 1, NEBEL);
  b.flaeche(0, T + 18, W, 1, STEIN);
  for (let i = 0; i < 90; i++) b.flaeche(z() * W, T + 22 + z() * 30, 3, 1, z() < 0.5 ? '#a5b3c1' : '#8292a3');
  const wagen = (i, malen) => {
    const x = 10 + i * 75;
    b.flaeche(x, T - 13, 68, 4, SCHIEFER);
    b.flaeche(x, T - 13, 68, 1, STAHL_HELL);
    b.flaeche(x + 68, T - 11, 7, 2, NACHT_HELL);
    for (const q of [11, 21, 47, 57]) {
      b.kreis(x + q, T - 5, 4, NACHT);
      b.kreis(x + q, T - 5, 1, STEIN);
    }
    malen(x, T - 13);
  };
  wagen(0, (x, y) => {
    for (const [d, h, w] of [
      [4, 18, 18],
      [26, 26, 18],
      [48, 14, 16],
    ]) {
      b.flaeche(x + d, y - h, w, h, WEISS);
      for (let k = 0; k < 9; k++) b.flaeche(x + d + w / 2 - 2 - k * (w / 18), y - h - 9 + k, 4 + k * (w / 9), 1, SCHIEFER);
      b.flaeche(x + d + 3, y - h + 4, 4, 5, GLAS);
      b.flaeche(x + d + w - 7, y - h + 4, 4, 5, LICHT);
      b.flaeche(x + d + w / 2 - 2, y - 7, 4, 7, SCHIEFER);
    }
  });
  wagen(1, (x, y) => {
    b.kasten(x + 2, y - 36, 64, 36, STAHL_HELL, STAHL);
    b.flaeche(x + 3, y - 35, 62, 2, NEBEL);
    b.flaeche(x + 12, y - 30, 44, 30, KREIDE);
    b.flaeche(x + 18, y - 12, 26, 6, STAHL);
    b.flaeche(x + 18, y - 7, 26, 5, SCHIEFER_HELL);
    b.flaeche(x + 50, y - 24, 1, 24, SCHIEFER);
    b.flaeche(x + 47, y - 27, 7, 5, LICHT_TIEF);
    b.kasten(x + 24, y - 26, 13, 9, WEISS, SCHIEFER);
  });
  wagen(2, (x, y) => {
    b.kasten(x + 1, y - 38, 66, 38, LICHT_TIEF, GOLD);
    b.flaeche(x, y - 41, 68, 4, SCHIEFER);
    b.flaeche(x + 2, y - 36, 64, 2, LICHT);
    [
      [SCHIEFER, STAHL],
      [WEISS, SCHIEFER_HELL],
      [GOLD, KREIDE],
    ].forEach(([h, j], k) => {
      const q = x + 7 + k * 20;
      b.flaeche(q - 1, y - 31, 16, 18, WEISS);
      b.flaeche(q, y - 30, 14, 16, '#dcecf5');
      b.flaeche(q + 4, y - 26, 6, 6, HAUT);
      b.flaeche(q + 3, y - 28, 8, 3, h);
      b.flaeche(q + 3, y - 20, 8, 6, j);
      b.punkt(q + 6, y - 24, NACHT);
      b.punkt(q + 9, y - 24, NACHT);
    });
  });
  wagen(3, (x, y) => {
    for (let i = 0; i < 24; i++) b.flaeche(x + 3 + i * 0.25, y - 24 + i, 62 - i * 0.5, 1, i < 2 ? NEBEL : STAHL);
    for (let i = 0; i < 40; i++) {
      const q = z() * 54,
        h = 11 * (1 - Math.abs(q - 27) / 30);
      b.flaeche(x + 5 + q, y - 25 - z() * h, 4, 2, z() < 0.5 ? LICHT : LICHT_TIEF);
    }
    b.kreis(x + 34, y - 12, 7, LICHT, LICHT_TIEF);
    b.flaeche(x + 32, y - 15, 5, 1, SCHIEFER);
    b.flaeche(x + 31, y - 14, 1, 5, SCHIEFER);
    b.flaeche(x + 32, y - 9, 5, 1, SCHIEFER);
    b.flaeche(x + 29, y - 12, 6, 1, SCHIEFER);
  });
  wagen(4, (x, y) => {
    b.kasten(x + 4, y - 20, 28, 20, SCHIEFER_HELL, NACHT_HELL);
    b.flaeche(x + 13, y - 25, 10, 2, NACHT_HELL);
    b.flaeche(x + 13, y - 25, 2, 5, NACHT_HELL);
    b.flaeche(x + 21, y - 25, 2, 5, NACHT_HELL);
    b.flaeche(x + 16, y - 13, 5, 3, LICHT);
    b.kasten(x + 36, y - 34, 28, 34, STAHL, SCHIEFER);
    [
      [39, 31, LICHT],
      [51, 30, WEISS],
      [40, 17, WEISS],
      [52, 16, LICHT_TIEF],
    ].forEach(([d, h, c]) => {
      b.flaeche(x + d, y - h, 9, 10, c);
      b.flaeche(x + d + 2, y - h + 4, 5, 1, STAHL);
      b.flaeche(x + d + 2, y - h + 7, 4, 1, STAHL);
    });
  });
  wagen(5, (x, y) => {
    b.flaeche(x + 2, y - 5, 64, 5, STAHL);
    for (const d of [12, 34, 56]) {
      b.kreis(x + d, y - 17, 11, SCHIEFER);
      b.kreis(x + d, y - 17, 9, WEISS);
      b.flaeche(x + d - 6, y - 21, 12, 5, NACHT_HELL);
      for (let k = 0; k < 4; k++) b.flaeche(x + d - 5 + k * 3, y - 20, 2, 3, LICHT);
      for (let k = 0; k < 5; k++) b.punkt(x + d + k, y - 11 - k, LICHT_TIEF);
    }
  });
  wagen(6, (x, y) => {
    b.kasten(x + 2, y - 14, 64, 14, STEIN_HELL, STAHL);
    for (let i = 8; i < 64; i += 12) b.flaeche(x + i, y - 13, 1, 12, STEIN);
    for (const [d, h] of [
      [6, 30],
      [18, 34],
      [31, 29],
      [43, 33],
      [54, 28],
    ]) {
      b.flaeche(x + d, y - h, 11, h - 14, WEISS);
      b.flaeche(x + d + 10, y - h, 1, h - 14, NEBEL);
      for (let q = 3; q < h - 15; q += 3) b.flaeche(x + d + 2, y - h + q, 6 - (q % 2) * 2, 1, q === 3 ? LICHT_TIEF : STAHL_HELL);
    }
    b.flaeche(x + 2, y - 14, 64, 2, NEBEL);
  });
  // Lok
  {
    const x = 536;
    b.flaeche(x, T - 13, 88, 5, SCHIEFER);
    b.kasten(x + 2, T - 56, 32, 43, SCHIEFER_HELL, SCHIEFER);
    b.flaeche(x - 1, T - 60, 38, 5, NACHT_HELL);
    b.flaeche(x + 9, T - 50, 18, 15, '#dcecf5');
    mensch(b, x + 13, T - 34, STEIN, LICHT_TIEF, { sitzt: true });
    b.flaeche(x + 3, T - 34, 30, 20, SCHIEFER_HELL);
    b.kasten(x + 34, T - 42, 46, 29, STAHL, SCHIEFER);
    b.flaeche(x + 35, T - 41, 44, 3, STAHL_HELL);
    b.flaeche(x + 34, T - 28, 46, 3, LICHT_TIEF);
    b.flaeche(x + 62, T - 54, 8, 12, SCHIEFER);
    b.flaeche(x + 60, T - 56, 12, 3, NACHT_HELL);
    b.kreis(x + 48, T - 43, 4, LICHT_TIEF);
    b.flaeche(x + 80, T - 38, 4, 10, NACHT_HELL);
    b.kreis(x + 84, T - 34, 3, LICHT);
    for (const q of [12, 32, 52]) {
      b.kreis(x + q, T - 8, 8, NACHT);
      b.kreis(x + q, T - 8, 5, STAHL_HELL);
      b.kreis(x + q, T - 8, 1, NACHT);
    }
    b.kreis(x + 74, T - 5, 5, NACHT);
    b.kreis(x + 74, T - 5, 2, STAHL_HELL);
    b.flaeche(x + 12, T - 9, 42, 2, LICHT);
    for (let i = 0; i < 8; i++) b.flaeche(x + 80 + i, T - 12 + i, 2, 12 - i, SCHIEFER);
    for (const [d, h, r] of [
      [64, 64, 4],
      [56, 73, 6],
      [44, 82, 7],
    ])
      b.kreis(x + d, T - h, r, WEISS, '#cfd8e0');
  }
  nachts(b, himmelfarben, 0.46, [GOLD]);
  b.speichere('gleis');
}
gleis();

/* ---------- Vier Signale ---------- */

function signal(name, art) {
  const b = new Bild(72, 100),
    G = 94;
  b.flaeche(33, 12, 5, 82, SCHIEFER);
  b.flaeche(33, 12, 1, 82, STAHL);
  b.flaeche(26, G - 4, 19, 4, SCHIEFER_HELL);
  b.flaeche(30, 8, 11, 5, STAHL);
  const an = art === 2;
  for (let i = 0; i < 28; i++) {
    const y = 22 - (art === 2 ? i * 0.75 : art === 1 ? i * 0.0 : 0) + (art === 3 ? i * 0.6 : 0);
    b.flaeche(38 + i, y, 1, 8, i > 20 && i < 25 ? WEISS : art === 3 ? STEIN : LICHT_TIEF);
  }
  b.kasten(20, 34, 14, 26, NACHT_HELL, SCHIEFER);
  b.kreis(27, 41, 4, art === 0 || art === 3 ? '#5c6f84' : art === 1 ? LICHT : '#43566a');
  b.kreis(27, 53, 4, an ? LICHT : '#43566a');
  if (art === 0) {
    blatt(b, 48, G - 26, 18, 22);
    b.flaeche(50, G - 8, 8, 2, LICHT_TIEF);
  }
  if (art === 1) {
    mensch(b, 54, G, SCHIEFER, STAHL, { arm: 'links' });
    b.flaeche(43, G - 18, 4, 7, LICHT_TIEF);
  }
  if (art === 2) {
    b.kreis(54, G - 30, 7, LICHT_TIEF);
    b.kreis(54, G - 30, 3, KREIDE);
    b.flaeche(53, G - 23, 3, 19, LICHT_TIEF);
    b.flaeche(56, G - 9, 5, 3, LICHT_TIEF);
    b.flaeche(56, G - 15, 4, 3, LICHT_TIEF);
  }
  if (art === 3) b.motiv(48, G - 10, KATZE_SITZT, KATER);
  b.flaeche(0, G, 72, 6, STEIN);
  b.flaeche(0, G, 72, 1, NEBEL);
  for (let x = 2; x < 72; x += 10) b.flaeche(x, G + 3, 6, 2, STAHL);
  if (!TAG) daemmern(b, 0.25, [NACHT, HAUT, NEBEL, STEIN]);
  b.speichere(name);
}
['beantragt', 'genehmigt', 'aktiv', 'pausiert'].forEach((name, i) => signal(`signal-${name}`, i));

/* ---------- Stellwerk ---------- */

streifen('hebel', 100, (b, G) => {
  b.flaeche(0, G - 30, 640, 30, '#cfd8e0');
  b.flaeche(0, G - 31, 640, 2, STEIN);
  b.kasten(210, G - 38, 220, 38, SCHIEFER_HELL, SCHIEFER);
  b.flaeche(210, G - 38, 220, 3, STAHL_HELL);
  for (let i = 0; i < 12; i++) {
    const x = 222 + i * 17.5,
      vor = [2, 5, 6, 9].includes(i);
    b.flaeche(x - 3, G - 38, 9, 3, NACHT_HELL);
    for (let k = 0; k < 28; k++) b.flaeche(x + (vor ? k * 0.35 : -k * 0.2), G - 38 - k, 3, 1, vor ? LICHT_TIEF : STEIN);
    b.kreis(Math.round(x + (vor ? 11 : -5)), G - 67, 3, vor ? LICHT : WEISS);
    b.flaeche(x - 3, G - 26, 9, 5, WEISS);
    b.flaeche(x - 1, G - 24, 5, 1, STAHL);
  }
  mensch(b, 196, G, STEIN, LICHT_TIEF, { arm: 'rechts' });
  mensch(b, 442, G, SCHIEFER, STAHL, { arm: 'links' });
  b.motiv(470, G - 10, KATZE_SITZT, KATER);
  b.kasten(40, G - 78, 96, 46, NACHT_HELL, SCHIEFER);
  for (const y of [G - 66, G - 54, G - 42]) {
    b.flaeche(48, y, 80, 2, STAHL);
    for (let i = 0; i < 4; i++) b.kreis(56 + i * 20, y + 1, 2, (i + y) % 3 ? STAHL_HELL : LICHT);
  }
  b.kasten(520, G - 78, 80, 46, NACHT_HELL, SCHIEFER);
  for (let i = 0; i < 11; i++)
    b.flaeche(
      528 + i * 6,
      G - 38 - [8, 12, 10, 18, 22, 16, 26, 30, 24, 28, 34][i],
      4,
      [8, 12, 10, 18, 22, 16, 26, 30, 24, 28, 34][i],
      i === 10 ? LICHT_TIEF : STAHL_HELL,
    );
  pflanze(b, 160, G);
  pflanze(b, 620, G);
});

if (!TAG) execFileSync(process.execPath, [fileURLToPath(import.meta.url), '--tag'], { stdio: 'inherit' });
