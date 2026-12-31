/**
 * Zeichnet die Bilder der Preisseite: Auf der Baustelle wächst ein Haus mit der Zahl der Wohnungen.
 *
 * Ausführen: node scripts/generate-preis-geschichte.mjs  (zeichnet erst die Nacht-, dann mit --tag die Tagfassung)
 */
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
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
  je,
  wuerfel,
  Bild,
  KATZE_LIEGT,
  KATZE_SITZT,
  mensch,
  pflanze,
  kiste,
} from './pixel-kern.mjs';
import {
  KATER,
  GLAS,
  GOLD,
  HIMMEL,
  himmel,
  gestirn,
  wolken,
  ferne,
  nachts,
  kegel,
  fenster,
  putz,
  giebel,
  tuer,
  blatt,
  laterne,
  baum,
  pflaster,
  zahnrad,
  streifen,
  zaun,
} from './pixel-strasse.mjs';

Bild.ziel = fileURLToPath(new URL('../app/modern/components/preis-geschichte/', import.meta.url));

function baustelle() {
  const G = 232,
    b = new Bild(800, 252);
  himmel(b, G, HIMMEL);
  gestirn(b, 600, 60, 16);
  // Ab hier zählt x von der alten Bildkante aus, links und rechts stehen je 80 Pixel über
  const punkt = b.punkt.bind(b);
  b.punkt = (x, y, farbe) => punkt(x + 80, y, farbe);
  wolken(b, [
    [60, 44, 50],
    [176, 84, 32],
    [560, 96, 40],
    [-50, 90, 40],
    [650, 40, 46],
  ]);
  ferne(b, G, [
    [-84, 46, 84, 1],
    [-40, 40, 58, 0],
    [640, 38, 64, 0],
    [676, 50, 80, 1],
    [0, 44, 78, 1],
    [40, 40, 60, 0],
    [84, 50, 92, 1],
    [150, 40, 66, 0],
    [196, 44, 80, 1],
    [440, 40, 62, 0],
    [476, 48, 86, 1],
    [540, 40, 70, 0],
    [584, 56, 94, 1],
  ]);
  const himmelfarben = [...b.farben];
  b.punkt = punkt;
  pflaster(b, G);
  b.punkt = (x, y, farbe) => punkt(x + 80, y, farbe);
  // Kran: Mast rechts vom Haus, Ausleger darüber
  const gitter = (x, y, w, h, hoch) => {
    b.rahmen(x, y, w, h, GOLD);
    b.flaeche(x, y, hoch ? 2 : w, hoch ? h : 2, LICHT_TIEF);
    const n = hoch ? h : w,
      q = hoch ? w : h;
    for (let i = 0; i < n; i++) {
      const k = Math.abs(((i + q) % (2 * q)) - q);
      if (hoch) b.punkt(x + Math.min(k, w - 1), y + i, GOLD);
      else b.punkt(x + i, y + Math.min(k, h - 1), GOLD);
    }
  };
  gitter(420, 34, 10, G - 38, true);
  b.flaeche(408, G - 8, 34, 8, STAHL);
  b.flaeche(408, G - 8, 34, 1, STEIN);
  gitter(262, 26, 214, 9, false);
  // Schiefer verschwindet nachts im Himmel, deshalb dort hellere Seile
  const seil = TAG ? SCHIEFER : STEIN_HELL;
  for (let i = 0; i < 90; i++) b.punkt(424 - i, 8 + i * 0.2, seil);
  for (let i = 0; i < 48; i++) b.punkt(424 + i, 8 + i * 0.38, seil);
  b.flaeche(422, 8, 6, 20, LICHT_TIEF);
  b.flaeche(460, 35, 15, 14, STAHL);
  b.flaeche(460, 35, 15, 2, STAHL_HELL);
  b.flaeche(430, 36, 15, 16, SCHIEFER);
  b.flaeche(433, 39, 10, 8, '#dcecf5');
  b.flaeche(312, 34, 16, 4, seil);
  // Links: Bauzaun, Bauleute, Ziegel. Rechts: Mischer, Sand, Kater
  for (let x = 30; x < 150; x += 30) {
    b.kasten(x, G - 24, 28, 20, WEISS, STEIN);
    for (let i = 0; i < 26; i++) for (let j = 0; j < 5; j++) if ((i + j) % 10 < 5) b.punkt(x + 1 + i, G - 17 + j, LICHT_TIEF);
    b.flaeche(x + 4, G - 4, 3, 4, STAHL);
    b.flaeche(x + 21, G - 4, 3, 4, STAHL);
  }
  const helm = (x, y) => {
    b.flaeche(x - 1, y - 27, 8, 3, LICHT);
    b.flaeche(x - 2, y - 24, 10, 1, LICHT_TIEF);
  };
  mensch(b, 206, G, SCHIEFER, STAHL, { arm: 'oben' });
  helm(206, G);
  b.flaeche(166, G - 3, 30, 3, SCHIEFER);
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) b.kasten(166 + i * 7 + (j % 2), G - 8 - j * 5, 7, 5, STEIN_HELL, STAHL);
  b.motiv(172, G - 33, KATZE_SITZT, KATER);
  b.flaeche(470, G - 3, 60, 3, '#e9dcc0');
  for (let i = 0; i < 44; i++)
    b.flaeche(476 + i, G - Math.round(17 * Math.sin((i / 43) * Math.PI)) - 1, 1, Math.round(17 * Math.sin((i / 43) * Math.PI)) + 1, '#ecdcb4');
  {
    const z = wuerfel(5);
    for (let i = 0; i < 60; i++) {
      const q = 3 + z() * 37,
        t = Math.sin((q / 43) * Math.PI) * 15;
      b.flaeche(476 + q, G - 1 - z() * t, 2, 1, z() > 0.4 ? '#dcc893' : '#f6ecd6');
    }
  }
  mensch(b, 536, G, LICHT_TIEF, SCHIEFER_HELL, { arm: 'links' });
  helm(536, G);
  b.flaeche(526, G - 24, 2, 24, SCHIEFER);
  baum(b, 14, G, 14);
  baum(b, -52, G, 16);
  baum(b, 590, G, 16);
  baum(b, 690, G, 14);
  laterne(b, 562, G);
  zaun(b, 618, 676, G);
  b.flaeche(-30, G - 14, 34, 3, STAHL);
  b.flaeche(-30, G - 27, 34, 3, STAHL);
  b.flaeche(-26, G - 11, 3, 11, SCHIEFER);
  b.flaeche(-2, G - 11, 3, 11, SCHIEFER);
  mensch(b, -16, G - 13, STEIN, LICHT_TIEF, { sitzt: true });
  b.flaeche(233, G - 2, 174, 4, STAHL);
  b.flaeche(233, G - 2, 174, 1, NEBEL);
  nachts(b, himmelfarben, 0.5);
  if (!TAG) kegel(b, 562, G);
  b.speichere('baustelle');
}
baustelle();

// Stockwerke: links Treppenhaus, rechts fünf Fenster, je 28 hoch
function stockwerke(an) {
  const s = new Bild(158, 140);
  putz(s, 0, 0, 158, 140);
  for (let e = 0; e < 5; e++) {
    const y = 140 - 28 * (e + 1);
    s.flaeche(0, y + 26, 158, 2, STEIN);
    s.flaeche(0, y + 26, 158, 1, NEBEL);
    if (e) {
      s.flaeche(8, y + 7, 8, 14, WEISS);
      s.flaeche(9, y + 8, 6, 12, an ? LICHT : GLAS);
    } else tuer(s, 4, 140, 15, 22);
    for (let i = 0; i < 5; i++) {
      const x = 28 + i * 26,
        art = [3, 1, 5, 2, 4, 5, 4, 3, 1, 2, 2, 5, 0, 4, 3, 1, 3, 2, 5, 4, 4, 2, 1, 3, 5][e * 5 + i];
      fenster(s, x, y + 5, 16, 16, an);
      if (!an) continue;
      if (art === 0) s.motiv(x + 1, y + 11, KATZE_SITZT, { '#': NACHT_HELL, o: WEISS });
      if (art === 1) {
        s.flaeche(x + 9, y + 16, 5, 5, STAHL);
        s.kreis(x + 11, y + 13, 3, '#6a8397');
      }
      if (art === 2) {
        s.flaeche(x, y + 5, 4, 16, KREIDE);
        s.flaeche(x + 12, y + 5, 4, 16, KREIDE);
      }
      if (art === 3) {
        s.flaeche(x + 8, y + 14, 7, 7, STAHL);
        s.flaeche(x + 9, y + 9, 5, 5, HAUT);
        s.flaeche(x + 8, y + 7, 7, 3, SCHIEFER);
      }
      if (art === 4) {
        s.flaeche(x + 4, y + 5, 1, 4, SCHIEFER);
        s.flaeche(x + 2, y + 9, 5, 3, SCHIEFER);
      }
    }
  }
  nachts(s, []);
  s.speichere(an ? 'haus-hell' : 'haus-dunkel');
}
stockwerke(false);
stockwerke(true);

function dach() {
  const d = new Bild(178, 34);
  giebel(d, 89, 29, 85, 25);
  d.kasten(130, 0, 11, 20, '#a3b1bf', '#8c9cac');
  d.flaeche(128, 0, 15, 3, STEIN);
  d.kreis(89, 19, 5, WEISS);
  d.kreis(89, 19, 3, LICHT);
  nachts(d, []);
  d.speichere('haus-dach');
}
dach();

/* ---------- Vier Tarife als vier Häuser. Die Nachtfassung zeigt auch die Startseite ---------- */
function tarif(name, malen) {
  const b = new Bild(132, 150),
    G = 140,
    f = (x, y, w = 12, h = 14) => fenster(b, x, y, w, h, true);
  malen(b, G, f);
  nachts(b, [], 0.45);
  b.flaeche(0, G, 132, 10, je('#33435a', '#93a3b3'));
  b.flaeche(0, G, 132, 1, je('#7d8fa2', NEBEL));
  b.speichere(name);
}
tarif('tarif-2', (b, G, f) => {
  putz(b, 36, G - 34, 60, 34);
  giebel(b, 66, G - 34, 35, 26);
  b.kasten(82, G - 66, 8, 18, '#a3b1bf', '#8c9cac');
  f(42, G - 26);
  f(78, G - 26);
  tuer(b, 60, G, 12, 22);
  b.kreis(66, G - 44, 4, WEISS);
  b.kreis(66, G - 44, 2, GLAS);
  b.motiv(100, G - 11, KATZE_LIEGT, KATER);
  pflanze(b, 24, G);
});
tarif('tarif-5', (b, G, f) => {
  putz(b, 28, G - 58, 76, 58, '#eef2f5');
  giebel(b, 66, G - 58, 43, 26);
  for (const x of [36, 60, 84]) f(x, G - 50);
  f(36, G - 24);
  f(84, G - 24);
  tuer(b, 60, G, 12, 22);
  baum(b, 12, G, 9);
});
tarif('tarif-10', (b, G, f) => {
  putz(b, 20, G - 84, 92, 84, '#dfe6eb', '#cfd8e0');
  b.flaeche(15, G - 90, 102, 7, '#5f7287');
  b.flaeche(15, G - 90, 102, 1, STAHL_HELL);
  b.kasten(88, G - 102, 9, 12, '#a3b1bf', '#8c9cac');
  for (const y of [G - 76, G - 50]) for (const x of [26, 48, 70, 92]) f(x, y);
  f(26, G - 24);
  f(92, G - 24);
  tuer(b, 56, G, 20, 22);
  b.motiv(40, G - 100, KATZE_SITZT, KATER);
});
tarif('tarif-25', (b, G, f) => {
  putz(b, 14, G - 132, 104, 132);
  b.flaeche(9, G - 137, 114, 6, '#5f7287');
  b.flaeche(9, G - 137, 114, 1, STAHL_HELL);
  b.flaeche(40, G - 144, 1, 8, STAHL);
  for (let e = 0; e < 5; e++) for (let i = 0; i < 5; i++) f(20 + i * 19, G - 126 + e * 21, 11, 12);
  tuer(b, 56, G, 20, 18);
  b.flaeche(24, G - 14, 24, 8, GLAS);
  b.flaeche(84, G - 14, 24, 8, GLAS);
});

/* ---------- Sechs Zeichen für die Funktionen, in beiden Designs gleich ---------- */

function zeichen() {
  const b = new Bild(168, 24),
    Z = (i) => i * 28;
  let x = Z(0);
  for (let i = 0; i < 10; i++) b.flaeche(x + 11 - i, 2 + i, 2 + i * 2, 1, SCHIEFER);
  b.flaeche(x + 4, 12, 16, 11, NEBEL);
  b.flaeche(x + 10, 15, 5, 8, SCHIEFER);
  b.flaeche(x + 6, 14, 3, 4, LICHT_TIEF);
  x = Z(1);
  b.kreis(x + 12, 12, 10, LICHT_TIEF, GOLD);
  b.kreis(x + 12, 12, 7, LICHT);
  b.flaeche(x + 10, 8, 6, 1, SCHIEFER);
  b.flaeche(x + 9, 9, 2, 7, SCHIEFER);
  b.flaeche(x + 10, 16, 6, 1, SCHIEFER);
  b.flaeche(x + 7, 11, 7, 1, SCHIEFER);
  b.flaeche(x + 7, 13, 7, 1, SCHIEFER);
  x = Z(2);
  zahnrad(b, x + 12, 12, 8, STAHL, NEBEL);
  x = Z(3);
  b.kreis(x + 12, 12, 10, SCHIEFER);
  b.kreis(x + 12, 12, 8, WEISS);
  b.flaeche(x + 6, 7, 12, 5, NACHT_HELL);
  for (let k = 0; k < 4; k++) b.flaeche(x + 7 + k * 3, 8, 2, 3, LICHT);
  for (let k = 0; k < 5; k++) b.punkt(x + 11 + k, 18 - k, GOLD);
  x = Z(4);
  b.flaeche(x + 4, 3, 16, 20, SCHIEFER_HELL);
  b.flaeche(x + 6, 6, 12, 15, WEISS);
  b.flaeche(x + 9, 1, 6, 4, STEIN);
  for (const y of [8, 12, 16]) {
    b.flaeche(x + 7, y, 3, 3, LICHT_TIEF);
    b.flaeche(x + 11, y + 1, 6, 1, STAHL);
  }
  x = Z(5);
  blatt(b, x + 3, 2, 13, 17);
  b.flaeche(x + 13, 11, 5, 6, LICHT_TIEF);
  for (let k = 0; k < 6; k++) b.flaeche(x + 10 + k, 17 + k, 11 - k * 2, 1, LICHT_TIEF);
  b.speichere('zeichen');
}
if (!TAG) zeichen();

/* ---------- Schlüsselübergabe ---------- */

streifen('schluessel', 104, (b, G) => {
  putz(b, 200, 0, 240, G);
  b.flaeche(196, 0, 248, 5, STEIN);
  b.flaeche(196, 5, 248, 2, STAHL);
  for (const x of [216, 254, 364, 402]) fenster(b, x, 26, 22, 28, x === 254 || x === 402);
  tuer(b, 306, G, 26, 46);
  b.flaeche(294, G - 56, 50, 4, STAHL);
  b.flaeche(284, G - 34, 9, 13, LICHT);
  for (let i = 0; i < 4; i++) b.flaeche(286, G - 32 + i * 3, 5, 1, SCHIEFER);
  mensch(b, 262, G, SCHIEFER, STAHL, { arm: 'rechts' });
  b.kreis(280, G - 14, 3, LICHT_TIEF);
  b.punkt(280, G - 14, NACHT_HELL);
  b.flaeche(283, G - 15, 8, 2, LICHT_TIEF);
  b.flaeche(288, G - 13, 2, 2, LICHT_TIEF);
  mensch(b, 350, G, LICHT_TIEF, SCHIEFER_HELL, { arm: 'links' });
  mensch(b, 372, G, STEIN, WEISS);
  kiste(b, 392, G, 20, 15);
  kiste(b, 395, G - 15, 14, 10);
  b.motiv(398, G - 35, KATZE_SITZT, KATER);
  pflanze(b, 230, G);
  zaun(b, 60, 192, G);
  zaun(b, 448, 584, G);
  baum(b, 30, G, 15);
  baum(b, 612, G, 15);
});

if (!TAG) execFileSync(process.execPath, [fileURLToPath(import.meta.url), '--tag'], { stdio: 'inherit' });
