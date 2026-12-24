/**
 * Zeichnet die Bilder der MCP-Seite: Der Assistent klingelt am Haus, die Fenster sind die Freigaben.
 *
 * Ausführen: node scripts/generate-mcp-geschichte.mjs  (zeichnet erst die Nacht-, dann mit --tag die Tagfassung)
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
  NEBEL,
  KREIDE,
  WEISS,
  LICHT,
  LICHT_TIEF,
  TAG,
  raster,
  Bild,
  KATZE_LIEGT,
  KATZE_SITZT,
  mensch,
  pflanze,
} from './pixel-kern.mjs';
import {
  KATER,
  GLAS,
  GLAS_HELL,
  GOLD,
  HIMMEL,
  himmel,
  gestirn,
  wolken,
  ferne,
  daemmern,
  nachts,
  kegel,
  fenster,
  putz,
  giebel,
  blatt,
  laterne,
  baum,
  pflaster,
  roboter,
  streifen,
} from './pixel-strasse.mjs';

Bild.ziel = fileURLToPath(new URL('../app/modern/components/mcp-geschichte/', import.meta.url));

/** Fenster als [x, y, Breite, Höhe]. Dieselben Zahlen stehen in daten.ts. */
const FEN = [0, 1, 2, 3, 4, 5].map((i) => [216 + (i % 3) * 74, 66 + Math.floor(i / 3) * 56, 60, 40]);
function klingel(name, offen) {
  const G = 232,
    b = new Bild(640, 270);
  himmel(b, G, HIMMEL);
  gestirn(b, 548, 44, 16);
  wolken(b, [
    [40, 40, 50],
    [482, 74, 40],
    [150, 22, 30],
  ]);
  ferne(b, G, [
    [0, 40, 70, 0],
    [34, 46, 92, 1],
    [112, 40, 64, 0],
    [146, 44, 80, 1],
    [470, 40, 76, 1],
    [506, 36, 60, 0],
    [560, 44, 88, 1],
    [600, 40, 66, 0],
  ]);
  const himmelfarben = [...b.farben];
  const x = 200,
    w = 240,
    o = 54;
  putz(b, x, o, w, G - o);
  giebel(b, 320, o, 130, 40);
  b.kasten(384, 14, 14, 30, '#a3b1bf', '#8c9cac');
  b.flaeche(381, 12, 20, 3, STEIN);
  b.motiv(262, 26, KATZE_SITZT, KATER);
  FEN.forEach(([fx, fy, fw, fh], i) => {
    b.flaeche(fx - 3, fy - 3, fw + 6, fh + 6, WEISS);
    b.flaeche(fx - 5, fy + fh + 3, fw + 10, 3, STEIN);
    if (!offen) {
      b.flaeche(fx, fy, fw, fh, STAHL_HELL);
      for (let q = 0; q < fh; q += 4) b.flaeche(fx, fy + q, fw, 1, STAHL);
      b.flaeche(fx + fw / 2 - 3, fy + fh - 3, 6, 2, WEISS);
      return;
    }
    const B = fy + fh - 4,
      m = fx + 30;
    b.flaeche(fx, fy, fw, fh, LICHT);
    for (let q = 0; q < fh; q++) for (let p = 0; p < fw; p++) if (q / fh > raster(p, q) + 0.25) b.punkt(fx + p, fy + q, '#fbd27f');
    b.flaeche(fx, B, fw, 4, GOLD);
    if (i === 0) {
      for (const [d, h] of [
        [-20, 12],
        [0, 18],
        [19, 10],
      ]) {
        b.flaeche(m + d - 7, B - h, 14, h, WEISS);
        for (let k = 0; k < 7; k++) b.flaeche(m + d - 2 - k, B - h - 7 + k, 4 + k * 2, 1, SCHIEFER);
        b.flaeche(m + d - 4, B - h + 3, 3, 4, GLAS);
        b.flaeche(m + d + 2, B - h + 3, 3, 4, GLAS);
        b.flaeche(m + d - 1, B - 5, 3, 5, SCHIEFER);
      }
    }
    if (i === 1) {
      b.flaeche(m - 18, B - 14, 34, 8, STAHL);
      b.flaeche(m - 18, B - 8, 34, 6, STAHL_HELL);
      b.flaeche(m - 21, B - 11, 4, 10, SCHIEFER_HELL);
      b.flaeche(m + 15, B - 11, 4, 10, SCHIEFER_HELL);
      b.flaeche(m + 23, B - 26, 1, 26, SCHIEFER);
      b.flaeche(m + 20, B - 30, 8, 6, WEISS);
      b.kasten(m - 12, fy + 5, 18, 12, WEISS, SCHIEFER);
      b.flaeche(m - 9, fy + 11, 12, 4, GLAS);
    }
    if (i === 2) {
      mensch(b, m - 17, B, SCHIEFER, STAHL, { arm: 'oben' });
      mensch(b, m + 6, B, WEISS, SCHIEFER_HELL);
    }
    if (i === 3)
      for (const [d, n] of [
        [-22, 5],
        [-10, 8],
        [2, 6],
        [14, 9],
      ])
        for (let k = 0; k < n; k++) {
          b.flaeche(m + d, B - 3 - k * 3, 10, 3, k % 2 ? WEISS : STEIN);
          b.flaeche(m + d, B - 1 - k * 3, 10, 1, STAHL);
        }
    if (i === 4) {
      blatt(b, m - 20, B - 28, 20, 26);
      blatt(b, m - 5, B - 24, 18, 22);
      b.kreis(m + 20, B - 20, 5, SCHIEFER);
      b.kreis(m + 20, B - 20, 2, LICHT);
      b.flaeche(m + 19, B - 15, 3, 14, SCHIEFER);
      b.flaeche(m + 22, B - 5, 4, 2, SCHIEFER);
      b.flaeche(m + 22, B - 9, 3, 2, SCHIEFER);
    }
    if (i === 5)
      for (const d of [-15, 13]) {
        b.kreis(m + d, B - 16, 11, SCHIEFER);
        b.kreis(m + d, B - 16, 9, WEISS);
        b.flaeche(m + d - 6, B - 20, 12, 5, NACHT_HELL);
        for (let k = 0; k < 4; k++) b.flaeche(m + d - 5 + k * 3, B - 19, 2, 3, LICHT);
        for (let k = 0; k < 5; k++) b.punkt(m + d + k, B - 11 - k, LICHT_TIEF);
        b.flaeche(m + d - 2, B - 5, 4, 5, SCHIEFER);
      }
  });
  // Tür mit Klingelbrett
  b.flaeche(304, G - 52, 32, 52, '#8c9cac');
  b.flaeche(307, G - 49, 26, 49, SCHIEFER);
  b.flaeche(311, G - 45, 18, 18, GLAS_HELL);
  b.flaeche(328, G - 22, 2, 4, LICHT);
  b.flaeche(296, G - 58, 48, 4, STAHL);
  b.flaeche(296, G - 58, 48, 1, NEBEL);
  b.kasten(280, G - 40, 16, 24, LICHT, GOLD);
  for (let k = 0; k < 6; k++) {
    b.flaeche(283, G - 37 + k * 3, 6, 2, WEISS);
    b.punkt(292, G - 36 + k * 3, SCHIEFER);
  }
  roboter(b, 252, G, { arm: 'oben' });
  // Bank mit Vermieter und Laptop, Baum, Kater
  b.flaeche(470, G - 14, 56, 3, STAHL);
  b.flaeche(470, G - 27, 56, 3, STAHL);
  b.flaeche(476, G - 11, 3, 11, SCHIEFER);
  b.flaeche(518, G - 11, 3, 11, SCHIEFER);
  mensch(b, 490, G - 13, SCHIEFER, LICHT_TIEF, { sitzt: true });
  b.flaeche(490, G - 14, 10, 3, NACHT_HELL);
  b.flaeche(498, G - 12, 3, 12, NACHT_HELL);
  b.flaeche(500, G - 23, 11, 8, SCHIEFER);
  b.flaeche(501, G - 22, 9, 6, LICHT);
  b.flaeche(498, G - 15, 13, 1, STEIN);
  baum(b, 160, G, 17);
  baum(b, 566, G, 15);
  pflanze(b, 356, G);
  laterne(b, 92, G);
  b.motiv(408, G - 11, KATZE_LIEGT, KATER);
  pflaster(b, G);
  nachts(b, himmelfarben, 0.5, [GOLD]);
  if (!TAG) kegel(b, 92, G);
  b.speichere(name);
}

klingel('klingel-zu', false);
klingel('klingel-offen', true);

/* ---------- Drei Stufen als drei Türen ---------- */

function tuerbild(name, art) {
  const b = new Bild(72, 88),
    G = 82;
  b.flaeche(10, 8, 52, 74, '#8c9cac');
  b.flaeche(10, 8, 52, 1, NEBEL);
  if (art === 0) {
    b.flaeche(14, 12, 44, 70, SCHIEFER);
    b.rahmen(19, 17, 34, 26, SCHIEFER_HELL);
    b.rahmen(19, 48, 34, 28, SCHIEFER_HELL);
    b.flaeche(52, 46, 3, 5, STAHL_HELL);
    b.flaeche(33, 26, 6, 5, STEIN);
    b.rahmen(34, 23, 4, 4, STEIN);
  } else {
    b.flaeche(14, 12, 44, 70, LICHT);
    for (let y = 0; y < 70; y++) for (let x = 0; x < 44; x++) if (y / 70 > raster(x, y) + 0.3) b.punkt(14 + x, 12 + y, '#fbd27f');
    if (art === 1) {
      b.flaeche(14, 12, 27, 70, SCHIEFER);
      b.rahmen(18, 17, 19, 26, SCHIEFER_HELL);
      b.rahmen(18, 48, 19, 28, SCHIEFER_HELL);
      b.flaeche(37, 46, 2, 5, LICHT_TIEF);
      b.flaeche(41, 12, 1, 70, NACHT_HELL);
    } else {
      b.flaeche(14, 12, 7, 70, SCHIEFER);
      b.flaeche(21, 12, 1, 70, NACHT_HELL);
      roboter(b, 32, G);
    }
  }
  b.flaeche(0, G, 72, 6, STEIN);
  b.flaeche(0, G, 72, 1, NEBEL);
  if (!TAG) daemmern(b, 0.4, [NACHT, '#fbd27f', NEBEL, STEIN]);
  b.speichere(name);
}
tuerbild('tuer-zu', 0);
tuerbild('tuer-spalt', 1);
tuerbild('tuer-auf', 2);

streifen('stecker', 92, (b, G) => {
  putz(b, 352, 0, 288, G);
  b.flaeche(348, 0, 292, 5, STEIN);
  b.flaeche(348, 5, 292, 2, STAHL);
  b.kasten(366, G - 46, 30, 30, KREIDE, STAHL);
  b.kreis(381, G - 31, 9, STEIN);
  b.kreis(381, G - 31, 7, NEBEL);
  b.flaeche(377, G - 32, 2, 3, NACHT);
  b.flaeche(384, G - 32, 2, 3, NACHT);
  for (const x of [430, 486, 542, 598]) fenster(b, x, 18, 24, 28, x === 486);
  pflanze(b, 470, G);
  b.motiv(520, G - 11, KATZE_LIEGT, KATER);
  roboter(b, 306, G, { arm: 'rechts' });
  b.kasten(336, G - 20, 14, 10, LICHT_TIEF, GOLD);
  b.flaeche(350, G - 18, 5, 2, STAHL);
  b.flaeche(350, G - 14, 5, 2, STAHL);
  for (let x = 333; x > 208; x--) {
    const y = G - 16 + Math.min(13, (333 - x) * 0.9) + Math.sin(x / 9) * 2 * (333 - x > 16 ? 1 : 0);
    b.flaeche(x, Math.min(G - 2, y), 1, 2, SCHIEFER);
  }
  b.flaeche(150, G - 26, 76, 3, SCHIEFER_HELL);
  b.flaeche(156, G - 23, 3, 23, SCHIEFER_HELL);
  b.flaeche(216, G - 23, 3, 23, SCHIEFER_HELL);
  b.flaeche(178, G - 44, 28, 18, NACHT_HELL);
  b.flaeche(180, G - 42, 24, 14, LICHT);
  b.flaeche(183, G - 39, 12, 2, STAHL);
  b.flaeche(187, G - 35, 14, 2, STAHL);
  b.flaeche(160, G - 32, 5, 6, WEISS);
  mensch(b, 138, G - 13, LICHT_TIEF, STAHL, { sitzt: true, arm: 'rechts' });
  b.flaeche(132, G - 13, 14, 3, SCHIEFER);
  b.flaeche(138, G - 10, 2, 10, SCHIEFER);
  baum(b, 60, G, 15);
});

if (!TAG) execFileSync(process.execPath, [fileURLToPath(import.meta.url), '--tag'], { stdio: 'inherit' });
