/**
 * Zeichnet die Bilder der Startseite: eine Straße vom Morgen bis in die Nacht.
 *
 * Ausführen: node scripts/generate-startseite-geschichte.mjs  (zeichnet erst die Nacht-, dann mit --tag die Tagfassung)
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
  raster,
  wuerfel,
  Bild,
  KATZE_LIEGT,
  KATZE_SITZT,
  mensch,
  pflanze,
  kiste,
  wolke,
} from './pixel-kern.mjs';
import {
  KATER,
  GLAS,
  GLAS_HELL,
  HIMMEL_NACHT,
  himmel,
  sonne,
  mond,
  ferne,
  daemmern,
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
  postauto,
  streifen,
  zaun,
} from './pixel-strasse.mjs';

Bild.ziel = fileURLToPath(new URL('../app/modern/components/startseiten-geschichte/', import.meta.url));

const MORGEN = ['#c9d9e6', '#d5e0e8', '#e2e7e7', '#eeeae0', '#f6ecd6', '#fbeccb', '#ffe9b8'];
/** Winterlicher Morgen vor Sonnenaufgang, unten der erste helle Streifen. */
const FRUEH = ['#1a2540', '#22304b', '#304058', '#465669', '#6b747f', '#a19684', '#d9b985'];

/* ---------- Dieselbe Straße morgens und nachts ---------- */

/** Dieselbe Straße frühmorgens und spätabends. `frueh`: Es ist noch dunkel, aber alle sind schon auf den Beinen. */
function strasse(name, nacht, frueh = false) {
  const W = 640,
    H = 270,
    G = 222,
    b = new Bild(W, H),
    z = wuerfel(31),
    an = (t, n) => (nacht ? n : t);
  const F = [
    [0, 30, 66, 0],
    [26, 44, 84, 1],
    [150, 38, 70, 0],
    [176, 40, 92, 1],
    [300, 44, 78, 1],
    [330, 26, 64, 0],
    [440, 46, 90, 1],
    [470, 24, 60, 0],
    [600, 40, 74, 1],
  ];
  // Apartmenthaus: Wohnungen
  const haeuserzeile = () => {
    putz(b, 22, G - 138, 122, 138);
    b.flaeche(16, G - 144, 134, 7, '#5f7287');
    b.flaeche(16, G - 144, 134, 1, STAHL_HELL);
    b.flaeche(16, G - 137, 134, 2, STEIN);
    b.kasten(44, G - 160, 10, 16, '#a3b1bf', '#8c9cac');
    b.flaeche(42, G - 162, 14, 3, STEIN);
    b.motiv(108, G - 154, KATZE_SITZT, KATER);
    const licht = frueh ? [0, 2, 3, 5, 8, 9] : an([2, 5], [0, 1, 3, 4, 6, 7, 10]);
    let nr = 0;
    for (const y of [G - 126, G - 92, G - 58])
      for (const x of [32, 60, 88, 116]) {
        fenster(b, x, y, 14, 18, licht.includes(nr));
        if (nr % 3 === 0) for (let i = 0; i < 16; i += 2) b.flaeche(x - 1 + i, y + 16 - (i % 4 ? 0 : 1), 2, 3, i % 4 ? '#6a8397' : LICHT_TIEF);
        nr++;
      }
    tuer(b, 74, G, 18, 26);
    b.flaeche(66, G - 32, 34, 3, STAHL);
    b.flaeche(34, G - 24, 26, 15, WEISS);
    b.flaeche(36, G - 22, 22, 11, GLAS);
    b.flaeche(104, G - 24, 26, 15, WEISS);
    b.flaeche(106, G - 22, 22, 11, an(GLAS, LICHT));
  };
  // Haus des Vermieters, aufgeschnitten
  const zuhause = () => {
    const x = 190,
      w = 116,
      o = G - 86;
    giebel(b, x + w / 2, o, w / 2 + 8, 40);
    b.kasten(x + 82, o - 44, 12, 26, '#a3b1bf', '#8c9cac');
    b.flaeche(x + 80, o - 46, 16, 3, STEIN);
    for (const [q, r, s] of [
      [x + 89, o - 53, 3],
      [x + 94, o - 61, 4],
      [x + 101, o - 70, 5],
    ])
      b.kreis(q, r, s, an(WEISS, '#4a5b70'), an('#dfe4e6', '#3a4a60'));
    b.kreis(x + w / 2, o - 14, 8, WEISS);
    b.kreis(x + w / 2, o - 14, 6, an(GLAS, LICHT));
    b.flaeche(x + w / 2, o - 20, 1, 13, WEISS);
    b.flaeche(x + w / 2 - 6, o - 14, 13, 1, WEISS);
    b.flaeche(x, o + 4, w, 82, STAHL);
    b.flaeche(x + 4, o + 4, w - 8, 78, an('#f6ecd6', '#ffe9b8'));
    for (let i = x + 8; i < x + w - 4; i += 8) b.flaeche(i, o + 4, 1, 56, an('#efe2c6', '#f7d999'));
    b.flaeche(x + 4, o + 58, w - 8, 2, WEISS);
    b.flaeche(x + 4, o + 60, w - 8, 22, an('#e9dcc0', '#eccb85'));
    b.flaeche(x + 4, G - 4, w - 8, 4, STAHL);
    fenster(b, x + 12, o + 16, 22, 22, false);
    if (!nacht && !frueh) {
      b.flaeche(x + 12, o + 16, 22, 22, '#dcecf5');
      b.flaeche(x + 22, o + 16, 2, 22, WEISS);
      sonne(b, x + 29, o + 32, 4);
    }
    b.flaeche(x + 62, o + 4, 1, 14, SCHIEFER);
    for (let i = 0; i < 5; i++) b.flaeche(x + 60 - i, o + 18 + i, 5 + i * 2, 1, SCHIEFER);
    b.flaeche(x + 60, o + 23, 5, 2, LICHT_TIEF);
    // Küchenzeile, Kaffeemaschine
    b.flaeche(x + 84, G - 30, 28, 26, STAHL_HELL);
    b.flaeche(x + 83, G - 32, 29, 3, WEISS);
    b.flaeche(x + 97, G - 28, 1, 22, STAHL);
    b.flaeche(x + 98, G - 46, 11, 14, SCHIEFER);
    b.flaeche(x + 100, G - 40, 7, 6, NACHT);
    b.flaeche(x + 101, G - 38, 5, 4, LICHT_TIEF);
    b.flaeche(x + 84, o + 18, 28, 12, STEIN);
    b.flaeche(x + 84, o + 30, 28, 2, STAHL);
    // Tisch mit Laptop
    b.flaeche(x + 34, G - 24, 42, 3, SCHIEFER_HELL);
    b.flaeche(x + 38, G - 21, 3, 17, SCHIEFER_HELL);
    b.flaeche(x + 69, G - 21, 3, 17, SCHIEFER_HELL);
    if (!nacht) {
      b.flaeche(x + 50, G - 34, 14, 10, NACHT_HELL);
      b.flaeche(x + 51, G - 33, 12, 8, LICHT);
      b.flaeche(x + 48, G - 25, 18, 1, STEIN);
      b.flaeche(x + 70, G - 29, 4, 5, WEISS);
      b.punkt(x + 71, G - 32, STEIN_HELL);
      b.punkt(x + 72, G - 34, STEIN_HELL);
      b.flaeche(x + 22, G - 18, 12, 3, SCHIEFER);
      b.flaeche(x + 22, G - 34, 2, 30, SCHIEFER);
      b.flaeche(x + 32, G - 15, 2, 11, SCHIEFER);
      mensch(b, x + 27, G - 18, SCHIEFER, STAHL, { sitzt: true, arm: 'rechts' });
      b.flaeche(x + 27, G - 18, 10, 3, NACHT_HELL);
      b.flaeche(x + 35, G - 15, 3, 11, NACHT_HELL);
    } else {
      b.flaeche(x + 46, G - 27, 12, 3, WEISS);
      b.flaeche(x + 8, G - 24, 24, 20, STAHL_HELL);
      b.flaeche(x + 6, G - 36, 7, 32, STAHL);
      b.flaeche(x + 28, G - 20, 6, 16, STAHL);
      mensch(b, x + 17, G - 14, SCHIEFER, KREIDE, { sitzt: true });
      b.flaeche(x + 17, G - 15, 20, 4, NACHT_HELL);
      b.flaeche(x + 34, G - 11, 4, 8, NACHT_HELL);
      for (const [q, r] of [
        [30, 48],
        [35, 54],
      ])
        b.motiv(x + q, G - r, ['###', '.#.', '###'], { '#': STAHL });
    }
    b.motiv(x + 78, G - 15, KATZE_LIEGT, KATER);
  };
  // Bank und Post: Finanzen
  const bank = () => {
    const x = 350,
      w = 98,
      o = G - 84;
    giebel(b, x + w / 2, o, w / 2 + 6, 26, STEIN);
    b.kreis(x + w / 2, o - 9, 7, LICHT, LICHT_TIEF);
    b.flaeche(x + w / 2 - 1, o - 13, 4, 1, SCHIEFER);
    b.flaeche(x + w / 2 - 2, o - 12, 1, 7, SCHIEFER);
    b.flaeche(x + w / 2 - 1, o - 5, 4, 1, SCHIEFER);
    b.flaeche(x + w / 2 - 4, o - 10, 5, 1, SCHIEFER);
    b.flaeche(x + w / 2 - 4, o - 8, 5, 1, SCHIEFER);
    b.flaeche(x, o + 4, w, 80, '#dfe6eb');
    b.flaeche(x, o + 4, w, 8, KREIDE);
    b.flaeche(x, o + 12, w, 2, STEIN);
    for (const q of [6, 28, 62, 84]) {
      b.flaeche(x + q, o + 16, 9, 62, WEISS);
      b.flaeche(x + q + 6, o + 16, 3, 62, '#cad4dc');
      b.flaeche(x + q - 2, o + 14, 13, 4, KREIDE);
      b.flaeche(x + q - 2, o + 76, 13, 4, KREIDE);
    }
    fenster(b, x + 18, o + 28, 7, 24, nacht || frueh);
    fenster(b, x + 75, o + 28, 7, 24, nacht);
    b.flaeche(x + 40, o + 30, 20, 54, '#8c9cac');
    b.flaeche(x + 42, o + 32, 16, 52, SCHIEFER);
    b.flaeche(x + 44, o + 35, 12, 14, an(GLAS_HELL, LICHT));
    b.flaeche(x + 49, o + 32, 2, 52, '#8c9cac');
    for (let i = 0; i < 3; i++) b.flaeche(x + 30 - i * 5, G - 6 + i * 2, 40 + i * 10, 2, i % 2 ? STEIN : NEBEL);
  };
  // Fabrik: Betriebskosten
  const fabrik = () => {
    const x = 492,
      w = 128,
      o = G - 74;
    for (const [q, h] of [
      [x + 14, 52],
      [x + 34, 40],
    ]) {
      b.kasten(q, o - h + 6, 11, h, '#a3b1bf', '#8c9cac');
      for (let y = o - h + 12; y < o; y += 5) b.flaeche(q + 1, y, 9, 1, STEIN);
      b.flaeche(q - 2, o - h + 4, 15, 3, STAHL);
    }
    if (!nacht)
      for (const [q, r, s] of [
        [x + 21, o - 56, 4],
        [x + 27, o - 65, 5],
        [x + 36, o - 74, 6],
      ])
        b.kreis(q, r, s, WEISS, '#dfe4e6');
    for (let k = 0; k < 4; k++) {
      for (let i = 0; i < 30; i++) b.flaeche(x + k * 32 + i, o - 18 + i * 0.6, 1, 19 - i * 0.6, i < 2 ? an(STEIN, LICHT) : '#5f7287');
    }
    b.flaeche(x - 3, o, w + 6, 5, STEIN);
    b.flaeche(x - 3, o, w + 6, 1, NEBEL);
    b.flaeche(x, o + 5, w, 69, '#cfd8e0');
    for (let i = 5; i < 69; i += 7) b.flaeche(x, o + i, w, 1, '#c3cdd6');
    b.kasten(x + 10, o + 14, 58, 34, NACHT_HELL, WEISS);
    zahnrad(b, x + 26, o + 32, 9, STEIN, STAHL);
    zahnrad(b, x + 46, o + 28, 7, STEIN_HELL, STAHL);
    b.kreis(x + 58, o + 38, 4, LICHT, LICHT_TIEF);
    b.punkt(x + 58, o + 38, NACHT_HELL);
    b.flaeche(x + 8, o + 48, 62, 2, STEIN);
    b.flaeche(x + 80, o + 30, 38, 44, '#8c9cac');
    b.flaeche(x + 82, o + 32, 34, 42, an('#4a5b70', NACHT_HELL));
    for (let i = 0; i < 4; i++) b.flaeche(x + 82, o + 34 + i * 4, 34, 2, STAHL);
    b.flaeche(x + 60, G - 12, 50, 4, SCHIEFER);
    for (let i = 0; i < 6; i++) b.kreis(x + 64 + i * 9, G - 6, 2, STAHL_HELL);
    blatt(b, x + 70, G - 22, 8, 10);
    blatt(b, x + 90, G - 22, 8, 10);
  };
  const szene = () => {
    haeuserzeile();
    zuhause();
    bank();
    fabrik();
  };
  himmel(b, G, nacht ? HIMMEL_NACHT : frueh ? FRUEH : MORGEN);
  if (nacht) {
    for (let i = 0; i < 90; i++) b.punkt(z() * W, z() * 130, z() < 0.3 ? LICHT : '#7d8fa2');
    ferne(b, G, F, '#1b2740', '#2a3850');
  } else if (frueh) {
    for (let i = 0; i < 40; i++) b.punkt(z() * W, z() * 70, '#7d8fa2');
    for (const [x, y, w] of [
      [60, 40, 44],
      [324, 30, 52],
      [566, 52, 38],
    ])
      wolke(b, x, y, w, '#33445c', '#2a3a53');
    ferne(b, G, F, '#2c3c55', '#43566a');
  } else {
    sonne(b, 166, 104, 17);
    wolke(b, 60, 40, 44, '#ffffff', '#e6e6e0');
    wolke(b, 324, 30, 52, '#ffffff', '#e6e6e0');
    wolke(b, 566, 52, 38, '#ffffff', '#ece6d6');
    ferne(b, G, F, '#c5ccd0', '#b3bcc3');
  }
  const himmelfarben = [...b.farben];
  szene();
  for (const [x, r] of [
    [166, 13],
    [330, 15],
    [470, 13],
  ])
    baum(b, x, G, r);
  laterne(b, 312, G);
  laterne(b, 480, G);
  if (!nacht) {
    mensch(b, 160, G, STEIN, LICHT_TIEF, { arm: 'rechts' });
    b.flaeche(174, G - 19, 9, 6, WEISS);
    mensch(b, 464, G, LICHT_TIEF, SCHIEFER_HELL);
    kiste(b, 620, G, 14, 11);
  } else {
    b.motiv(452, G - 11, KATZE_LIEGT, KATER);
  }
  pflaster(b, G, an('#93a3b3', '#4a5b70'), an('#a5b3c1', '#5c6f84'), an('#8292a3', '#3c4c60'));
  if (nacht || frueh) {
    daemmern(b, nacht ? 0.62 : 0.42, [...himmelfarben, '#ffe9b8', '#f7d999', '#eccb85', NACHT, HAUT, ...(frueh ? ['#f6ecd6', '#efe2c6', '#e9dcc0'] : [])]);
    for (const x of [312, 480]) kegel(b, x, G);
  }
  b.speichere(name);
}
strasse('strasse', false, !TAG);
// Am Ende der Seite ist in beiden Designs Nacht
if (!TAG) strasse('strasse-nacht', true);

/* ---------- Bilder zu den Tageszeiten, die Mitte bleibt auf dem Handy sichtbar ---------- */

streifen('einzug', 104, (b, G) => {
  // Hauswand mit Tür rechts, Umzugswagen links
  putz(b, 372, 0, 268, G);
  b.flaeche(368, 0, 272, 5, STEIN);
  b.flaeche(368, 5, 272, 2, STAHL);
  tuer(b, 398, G, 24, 42);
  b.flaeche(388, G - 50, 44, 4, STAHL);
  for (const x of [452, 500, 548, 596]) fenster(b, x, G - 62, 22, 28, x === 500);
  b.flaeche(436, G - 30, 8, 12, WEISS);
  for (let i = 0; i < 3; i++) b.flaeche(438, G - 28 + i * 3, 4, 1, STAHL);
  pflanze(b, 480, G);
  pflanze(b, 580, G);
  b.motiv(528, G - 11, KATZE_LIEGT, KATER);
  b.kasten(150, G - 66, 104, 56, KREIDE, STAHL);
  b.flaeche(151, G - 65, 102, 3, WEISS);
  b.flaeche(150, G - 30, 104, 5, LICHT_TIEF);
  b.flaeche(244, G - 62, 9, 50, NACHT_HELL);
  b.flaeche(122, G - 48, 28, 38, STEIN_HELL);
  b.flaeche(126, G - 44, 18, 15, '#dcecf5');
  b.flaeche(120, G - 16, 6, 5, LICHT);
  b.flaeche(118, G - 10, 138, 4, SCHIEFER);
  for (const x of [142, 226]) {
    b.kreis(x, G - 7, 8, NACHT);
    b.kreis(x, G - 7, 3, STEIN);
  }
  for (const [x, y] of [
    [178, G - 54],
    [186, G - 50],
    [194, G - 54],
  ])
    b.kreis(x, y, 4, STEIN);
  b.flaeche(204, G - 54, 28, 3, STEIN);
  b.flaeche(204, G - 48, 20, 3, STEIN);
  for (let i = 0; i < 24; i++) b.flaeche(254 + i, G - 12 + i * 0.5, 1, 3, STAHL);
  // Sofa zwischen zwei Leuten, Kisten, Kater in der Kiste
  mensch(b, 296, G, SCHIEFER, LICHT_TIEF, { arm: 'rechts' });
  mensch(b, 356, G, LICHT_TIEF, SCHIEFER_HELL, { arm: 'links' });
  b.flaeche(308, G - 26, 38, 12, STAHL);
  b.flaeche(308, G - 18, 38, 7, STAHL_HELL);
  b.flaeche(305, G - 22, 5, 12, SCHIEFER_HELL);
  b.flaeche(344, G - 22, 5, 12, SCHIEFER_HELL);
  b.flaeche(309, G - 10, 2, 2, NACHT);
  b.flaeche(343, G - 10, 2, 2, NACHT);
  kiste(b, 266, G, 18, 13);
  kiste(b, 268, G - 13, 13, 9);
  b.motiv(271, G - 32, KATZE_SITZT, KATER);
  kiste(b, 438 + 8, G, 18, 14);
  baum(b, 60, G, 16);
  zaun(b, 0, 112, G);
});
streifen('hofarbeit', 104, (b, G) => {
  putz(b, 210, 0, 220, G);
  b.flaeche(206, 0, 228, 5, STEIN);
  b.flaeche(206, 5, 228, 2, STAHL);
  for (const x of [226, 390]) fenster(b, x, 24, 22, 28, x === 226);
  b.flaeche(414, 7, 5, G - 7, STEIN);
  b.flaeche(418, 7, 1, G - 7, STAHL);
  // Schwarzes Brett
  b.kasten(268, 22, 84, 48, SCHIEFER_HELL, SCHIEFER);
  b.flaeche(271, 25, 78, 42, STAHL);
  [
    [276, 29, LICHT],
    [296, 31, WEISS],
    [317, 28, WEISS],
    [334, 32, LICHT_TIEF],
    [279, 48, WEISS],
    [300, 50, LICHT],
    [322, 48, WEISS],
  ].forEach(([x, y, c]) => {
    b.flaeche(x, y, 13, 13, c);
    b.flaeche(x + 6, y - 1, 2, 2, NACHT_HELL);
    for (let q = 4; q < 11; q += 3) b.flaeche(x + 2, y + q, q === 10 ? 6 : 9, 1, STAHL);
  });
  mensch(b, 356, G, STEIN, LICHT_TIEF, { arm: 'links' });
  b.kasten(300, G - 12, 24, 12, SCHIEFER_HELL, NACHT_HELL);
  b.flaeche(307, G - 16, 10, 2, NACHT_HELL);
  b.flaeche(307, G - 16, 2, 4, NACHT_HELL);
  b.flaeche(315, G - 16, 2, 4, NACHT_HELL);
  b.flaeche(310, G - 8, 4, 2, LICHT);
  b.motiv(276, G - 10, KATZE_SITZT, KATER);
  // Leiter an der Rinne, links Garten, rechts Fahrräder
  for (const x of [400, 409]) b.flaeche(x, 8, 2, G - 8, SCHIEFER);
  for (let y = 14; y < G; y += 7) b.flaeche(400, y, 11, 2, SCHIEFER);
  mensch(b, 401, G - 26, LICHT_TIEF, SCHIEFER_HELL, { arm: 'oben' });
  baum(b, 40, G, 16);
  baum(b, 180, G, 14);
  b.flaeche(84, G - 14, 52, 3, STAHL);
  b.flaeche(84, G - 26, 52, 3, STAHL);
  b.flaeche(90, G - 11, 3, 11, SCHIEFER);
  b.flaeche(128, G - 11, 3, 11, SCHIEFER);
  mensch(b, 104, G - 13, SCHIEFER, WEISS, { sitzt: true });
  for (const x of [470, 520]) {
    for (const q of [0, 26]) {
      b.kreis(x + q, G - 8, 8, SCHIEFER);
      b.kreis(x + q, G - 8, 6, KREIDE);
      b.punkt(x + q, G - 8, SCHIEFER);
    }
    b.flaeche(x + 2, G - 16, 22, 2, LICHT_TIEF);
    b.flaeche(x + 6, G - 20, 7, 2, SCHIEFER);
    b.flaeche(x + 24, G - 22, 2, 12, SCHIEFER);
    b.flaeche(x + 22, G - 23, 6, 2, SCHIEFER);
  }
  baum(b, 600, G, 16);
});
streifen(
  'rampe',
  104,
  (b, G) => {
    b.flaeche(0, 0, 320, G, '#cfd8e0');
    for (let i = 5; i < G; i += 7) b.flaeche(0, i, 320, 1, '#c3cdd6');
    b.flaeche(314, 0, 6, G, STEIN);
    b.flaeche(0, 0, 324, 5, '#5f7287');
    for (const x of [20, 74, 128]) fenster(b, x, 20, 34, 26, true);
    b.flaeche(214, G - 62, 92, 62, STAHL);
    b.flaeche(218, G - 58, 84, 58, NACHT_HELL);
    zahnrad(b, 240, G - 40, 11, STEIN, STAHL);
    zahnrad(b, 262, G - 46, 8, STEIN_HELL, STAHL);
    for (let i = 0; i < 4; i++) b.flaeche(214, G - 66 - i * 3, 92, 2, STAHL_HELL);
    // Band mit Umschlägen bis zum Postauto
    b.flaeche(222, G - 22, 162, 7, SCHIEFER);
    b.flaeche(222, G - 22, 162, 1, STAHL_HELL);
    for (let x = 226; x < 384; x += 11) {
      b.kreis(x, G - 18, 2, STAHL_HELL);
    }
    for (const x of [236, 300, 370]) b.flaeche(x, G - 15, 4, 15, STAHL);
    for (const x of [232, 262, 292, 322, 352]) {
      b.flaeche(x, G - 33, 17, 11, WEISS);
      for (let i = 0; i < 8; i++) {
        b.punkt(x + i, G - 33 + i * 0.7, STAHL_HELL);
        b.punkt(x + 16 - i, G - 33 + i * 0.7, STAHL_HELL);
      }
      b.flaeche(x + 7, G - 28, 3, 3, LICHT_TIEF);
    }
    postauto(b, 398, G);
    mensch(b, 386, G, SCHIEFER, STAHL, { arm: 'links' });
    b.motiv(306, G - 11, KATZE_LIEGT, KATER);
    kiste(b, 40, G, 26, 18);
    kiste(b, 46, G - 18, 16, 11);
    mensch(b, 96, G, LICHT_TIEF, SCHIEFER_HELL, { arm: 'links' });
    kiste(b, 150, G, 22, 16);
    laterne(b, 500, G);
    baum(b, 540, G, 15);
    baum(b, 606, G, 13);
  },
  0.16,
);

/* ---------- Drei Größen im Abendlicht, in beiden Designs gleich ---------- */

function zeichneGroessen() {
  const groesse = (name, malen) => {
    const b = new Bild(180, 150),
      G = 140;
    malen(b, G);
    daemmern(b, 0.42, [NACHT]);
    b.flaeche(0, G, 180, 10, '#33435a');
    b.flaeche(0, G, 180, 1, '#7d8fa2');
    b.speichere(name);
  };
  groesse('groesse-klein', (b, G) => {
    putz(b, 48, G - 54, 84, 54);
    giebel(b, 90, G - 54, 50, 34);
    b.kasten(114, G - 90, 10, 20, '#a3b1bf', '#8c9cac');
    fenster(b, 58, G - 42, 18, 20, true);
    fenster(b, 104, G - 42, 18, 20, false);
    tuer(b, 83, G, 14, 26);
    b.kreis(90, G - 66, 5, LICHT);
    zaun(b, 0, 44, G);
    zaun(b, 137, 178, G);
    baum(b, 24, G, 12);
    b.motiv(140, G - 11 - 9, KATZE_LIEGT, KATER);
    mensch(b, 66, G, SCHIEFER, LICHT_TIEF);
  });
  groesse('groesse-mittel', (b, G) => {
    for (const [x, w, h, l] of [
      [14, 72, 92, [0, 3, 4]],
      [90, 76, 108, [1, 2, 5, 6]],
    ]) {
      putz(b, x, G - h, w, h, x < 50 ? '#eef2f5' : '#dfe6eb', x < 50 ? '#dfe6eb' : '#cfd8e0');
      giebel(b, x + w / 2, G - h, w / 2 + 2, 20);
      let n = 0;
      for (let y = G - h + 12; y < G - 32; y += 28) for (const q of [10, 30, 50]) fenster(b, x + q, y, 12, 16, l.includes(n++));
      tuer(b, x + 28, G, 15, 24);
    }
    mensch(b, 84, G, STEIN, SCHIEFER_HELL);
  });
  groesse('groesse-gross', (b, G) => {
    for (const [x, w, h, c, s] of [
      [8, 46, 96, '#cfd8e0', 3],
      [58, 62, 134, '#eef2f5', 2],
      [124, 48, 112, '#dfe6eb', 5],
    ]) {
      putz(b, x, G - h, w, h, c, c);
      b.flaeche(x - 3, G - h - 4, w + 6, 5, '#5f7287');
      let n = s;
      for (let y = G - h + 8; y < G - 22; y += 15)
        for (let q = 5; q < w - 10; q += 13) {
          const an = (n++ * 7) % 5 < 2;
          b.flaeche(x + q - 1, y - 1, 10, 11, WEISS);
          b.flaeche(x + q, y, 8, 9, an ? LICHT : GLAS);
        }
      tuer(b, x + w / 2 - 7, G, 13, 17);
    }
    b.flaeche(86, G - 146, 1, 9, STAHL);
    b.kreis(86, G - 146, 1, LICHT_TIEF);
  });
}

/* ---------- Sonne, Mond und Übergang ---------- */

function zeichneUhr() {
  const s = new Bild(35, 35);
  sonne(s, 17, 17, 16);
  s.speichere('sonne');
  const m = new Bild(35, 35);
  mond(m, 17, 17, 16);
  m.speichere('mond');
  // Maske: Wo Farbe liegt, ist noch der vorige Abschnitt zu sehen
  const u = new Bild(320, 40);
  for (let y = 0; y < 40; y++) for (let x = 0; x < 320; x++) if ((y + 0.5) / 40 <= raster(x, y)) u.punkt(x, y, WEISS);
  u.speichere('uebergang');
}
if (!TAG) {
  zeichneGroessen();
  zeichneUhr();
}

if (!TAG) execFileSync(process.execPath, [fileURLToPath(import.meta.url), '--tag'], { stdio: 'inherit' });
