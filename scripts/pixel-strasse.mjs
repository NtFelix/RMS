/**
 * Straßenmotive der Pixel-Geschichten von Startseite, Preisen, MCP-Server und API: Häuser, Fenster, Bäume, Himmel.
 * Grundfarben, PNG-Ausgabe und Menschen stehen in pixel-kern.mjs.
 */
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
  WEISS,
  LICHT,
  LICHT_TIEF,
  HAUT,
  TAG,
  je,
  raster,
  wuerfel,
  Bild,
  wolke,
  verlauf,
} from './pixel-kern.mjs';

export const KATER = { '#': NACHT, o: LICHT };
export const GLAS = '#7f93a8';
export const GLAS_HELL = '#a9bccc';
export const GOLD = '#c98a2c';
const NACHTS = ['#0a0f22', '#0d1428', '#11182e', '#151e36', '#19243d', '#1d2a44', '#22314c'];
/** Oberste Farbe = --himmel im CSS, damit Seitenkopf und Bild ohne Kante ineinander übergehen. */
export const HIMMEL = je(
  ['#1e2a45', '#1f2c47', '#212f4a', '#24334e', '#283852', '#2d3e57', '#34465d'],
  ['#bfd2e2', '#c6d7e5', '#cedde9', '#d7e3ec', '#e1eaf0', '#eaf0f3', '#f1f3f3'],
);
export const HIMMEL_NACHT = NACHTS;

export const himmel = (b, h, r) => {
  for (let y = 0; y < h; y++) for (let x = 0; x < b.w; x++) b.punkt(x, y, verlauf(r, y / h, x, y));
};
export const sonne = (b, cx, cy, r, h = LICHT, t = LICHT_TIEF) => {
  for (let j = -r; j <= r; j++)
    for (let i = -r; i <= r; i++) if (Math.hypot(i, j) <= r) b.punkt(cx + i, cy + j, (i + j) / (2 * r) + (raster(i, j) - 0.5) * 0.4 > 0.3 ? t : h);
};
// Knapp neben KREIDE und NEBEL, damit die Dämmerung Mond und Hauswände unterscheiden kann
const MOND = '#f1f3f2';
const MOND_TIEF = '#cad4db';

/** Vollmond mit drei Kratern. */
export const mond = (b, cx, cy, r) => {
  sonne(b, cx, cy, r, MOND, MOND_TIEF);
  for (const [x, y, q] of [
    [-0.35, -0.3, 0.19],
    [0.3, 0.2, 0.25],
    [-0.2, 0.5, 0.12],
  ])
    b.kreis(Math.round(cx + x * r), Math.round(cy + y * r), Math.max(1, Math.round(q * r)), MOND_TIEF);
};
/** Tags Sonne, nachts Mond und Sterne. */
export const gestirn = (b, cx, cy, r, sterne = 90) => {
  if (TAG) return sonne(b, cx, cy, r);
  const z = wuerfel(31);
  for (let i = 0; i < sterne; i++) b.punkt(z() * b.w, z() * 130, z() < 0.3 ? LICHT : '#7d8fa2');
  mond(b, cx, cy, r);
};
/** Wolken über einer Szene, nachts nur als Schatten. */
export const wolken = (b, liste) => {
  for (const [x, y, w] of liste) wolke(b, x, y, w, je('#33445c', '#ffffff'), je('#2a3a53', '#dbe4ec'));
};
export const ferne = (b, y0, liste, c = je('#2a3a54', '#b9c6d2'), d = je('#3c4f69', '#a3b1bf')) => {
  for (const [x, w, h, spitz] of liste)
    for (let i = 0; i < w; i++) {
      const o = Math.round(y0 - h + (spitz ? Math.abs(i - w / 2) * 0.7 : 0));
      b.flaeche(x + i, o, 1, y0 - o, c);
      if (i % 7 === 3 && !spitz) for (let q = o + 5; q < y0 - 4; q += 8) b.flaeche(x + i, q, 2, 3, d);
    }
};
export const mix = (a, b, t) =>
  '#' +
  [1, 3, 5]
    .map((i) =>
      Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('');
/** Dämmerung über alles legen, was nicht selbst leuchtet. */
export const daemmern = (b, t, fest) => {
  const f = new Set([LICHT, LICHT_TIEF, ...fest]);
  b.farben = b.farben.map((c) => (!c || f.has(c) ? c : mix(c, '#141d36', t)));
};
/** Nachtfassung: legt Dämmerung über alles, was seit `himmelfarben` dazukam. Tags passiert nichts. */
export const nachts = (b, himmelfarben, t = 0.5, fest = []) => {
  if (!TAG) daemmern(b, t, [...himmelfarben, NACHT, HAUT, '#fbd27f', ...fest]);
};
/** Lichtkegel unter einer Laterne. Gehört nach die Dämmerung. */
export const kegel = (b, x, G) => {
  for (let j = 0; j < 56; j++)
    for (let i = -Math.round(j * 0.35) - 3; i <= Math.round(j * 0.35) + 3; i++) {
      const farbe = b.farben[b.daten[(G - 52 + j) * b.w + x + 1 + i]];
      if (farbe && farbe !== LICHT && farbe !== LICHT_TIEF) b.punkt(x + 1 + i, G - 52 + j, mix(farbe, LICHT_TIEF, j > 48 ? 0.16 : 0.24));
    }
};
export const fenster = (b, x, y, w, h, an) => {
  b.flaeche(x - 2, y - 2, w + 4, h + 4, WEISS);
  b.flaeche(x, y, w, h, an ? LICHT : GLAS);
  if (an) b.flaeche(x, y + Math.ceil(h * 0.6), w, Math.floor(h * 0.4), LICHT_TIEF);
  else for (let k = 0; k < 5; k++) b.punkt(x + w - 4 - k, y + 2 + k, GLAS_HELL);
  b.flaeche(x + (w >> 1) - 1, y, 2, h, WEISS);
  b.flaeche(x - 3, y + h + 2, w + 6, 2, STEIN);
};
export const putz = (b, x, y, w, h, c = '#eef2f5', fuge = '#dfe6eb') => {
  b.flaeche(x, y, w, h, c);
  for (let j = 6; j < h; j += 6) for (let i = j % 12 ? 0 : 7; i < w - 11; i += 14) b.flaeche(x + i, y + j, 5, 1, fuge);
  b.flaeche(x + w - 6, y, 6, h, '#cad4dc');
};
export const giebel = (b, mx, y, halb, h, c = '#5f7287') => {
  for (let i = 0; i < h; i++) {
    const q = Math.round((halb * (i + 4)) / (h + 3));
    b.flaeche(mx - q, y - h + i, q * 2, 1, i % 5 === 4 ? '#4c5f74' : c);
  }
  b.flaeche(mx - halb - 2, y, halb * 2 + 4, 4, STEIN);
  b.flaeche(mx - halb - 2, y, halb * 2 + 4, 1, NEBEL);
};
export const tuer = (b, x, y, w = 16, h = 26) => {
  b.flaeche(x - 2, y - h - 2, w + 4, h + 2, '#8c9cac');
  b.flaeche(x, y - h, w, h, SCHIEFER);
  b.flaeche(x + 3, y - h + 3, w - 6, 8, GLAS_HELL);
  b.flaeche(x + w - 4, y - 12, 2, 2, LICHT);
};
export const blatt = (b, x, y, w = 9, h = 11) => {
  b.flaeche(x, y, w, h, WEISS);
  b.flaeche(x + w - 1, y, 1, h, NEBEL);
  for (let q = y + 2; q < y + h - 2; q += 2) b.flaeche(x + 2, q, w - 4 - (q % 4 ? 1 : 0), 1, STAHL_HELL);
};
export const laterne = (b, x, G) => {
  b.flaeche(x, G - 52, 2, 52, SCHIEFER_HELL);
  b.flaeche(x - 2, G - 3, 6, 3, SCHIEFER_HELL);
  b.flaeche(x - 3, G - 60, 8, 8, LICHT);
  b.flaeche(x - 4, G - 62, 10, 2, SCHIEFER);
  b.flaeche(x - 3, G - 53, 8, 1, SCHIEFER);
};
export const baum = (b, x, G, r = 15) => {
  b.flaeche(x - 1, G - 34, 4, 34, STAHL);
  for (const [dx, dy, q] of [
    [0, -48, r],
    [-r * 0.7, -40, r * 0.7],
    [r * 0.8, -42, r * 0.7],
    [2, -58, r * 0.6],
  ]) {
    const R = Math.round(q);
    for (let j = -R; j <= R; j++)
      for (let i = -R; i <= R; i++)
        if (Math.hypot(i, j) <= R + 0.2) {
          const s = (i + j) / (2.4 * R) + (raster(x + i, j + 40) - 0.5) * 0.7;
          b.punkt(x + dx + i, G + dy + j, s > 0.35 ? '#5b7387' : s > -0.1 ? '#6a8397' : '#8fa6b7');
        }
  }
};
export const pflaster = (b, G, c = '#93a3b3', h = '#a5b3c1', d = '#8292a3') => {
  const z = wuerfel(G);
  b.flaeche(0, G, b.w, b.h - G, c);
  b.flaeche(0, G, b.w, 4, STEIN);
  b.flaeche(0, G, b.w, 1, NEBEL);
  for (let x = 0; x < b.w; x += 18) b.flaeche(x, G + 1, 1, 3, STAHL);
  for (let i = 0; i < (b.w * (b.h - G)) / 260; i++) b.flaeche(z() * b.w, G + 6 + z() * (b.h - G - 7), 3, 1, z() < 0.5 ? h : d);
};
export const zahnrad = (b, x, y, r, c, m) => {
  for (let a = 0; a < 8; a++) b.flaeche(x + Math.cos((a * Math.PI) / 4) * r - 2, y + Math.sin((a * Math.PI) / 4) * r - 2, 5, 5, c);
  b.kreis(x, y, r, c);
  b.kreis(x, y, Math.round(r * 0.45), m);
};
export const postauto = (b, x, G) => {
  b.kasten(x, G - 40, 46, 34, LICHT_TIEF, GOLD);
  b.flaeche(x + 1, G - 39, 44, 3, LICHT);
  b.flaeche(x + 46, G - 28, 20, 22, LICHT_TIEF);
  b.flaeche(x + 50, G - 25, 13, 10, '#dcecf5');
  b.flaeche(x + 12, G - 30, 20, 13, WEISS);
  for (let i = 0; i < 10; i++) {
    b.punkt(x + 12 + i, G - 30 + i * 0.7, STAHL);
    b.punkt(x + 31 - i, G - 30 + i * 0.7, STAHL);
  }
  for (const q of [14, 54]) {
    b.kreis(x + q, G - 5, 6, NACHT);
    b.kreis(x + q, G - 5, 2, STEIN);
  }
};
/** Der Assistent: kleiner Kasten mit Antenne und zwei Lichtern als Augen. */
export const roboter = (b, x, y, { arm = 'unten' } = {}) => {
  b.flaeche(x + 2, y - 4, 4, 4, SCHIEFER);
  b.flaeche(x + 10, y - 4, 4, 4, SCHIEFER);
  b.flaeche(x + 1, y - 1, 6, 1, NACHT);
  b.flaeche(x + 9, y - 1, 6, 1, NACHT);
  b.kasten(x, y - 17, 16, 13, STEIN_HELL, STAHL);
  b.flaeche(x + 1, y - 16, 14, 1, WEISS);
  b.flaeche(x + 5, y - 13, 6, 5, SCHIEFER);
  b.flaeche(x + 6, y - 12, 2, 1, LICHT);
  b.flaeche(x + 6, y - 10, 4, 1, LICHT_TIEF);
  b.kasten(x - 1, y - 31, 18, 13, NEBEL, STAHL);
  b.flaeche(x, y - 30, 16, 1, WEISS);
  b.flaeche(x + 2, y - 28, 12, 7, NACHT_HELL);
  b.flaeche(x + 4, y - 26, 2, 3, LICHT);
  b.flaeche(x + 10, y - 26, 2, 3, LICHT);
  b.flaeche(x + 5, y - 18, 6, 1, STAHL);
  b.flaeche(x + 7, y - 36, 1, 5, STAHL);
  b.kreis(x + 7, y - 37, 1, LICHT_TIEF);
  if (arm === 'rechts') {
    b.flaeche(x + 16, y - 15, 10, 2, STAHL);
    b.flaeche(x + 26, y - 16, 2, 4, SCHIEFER);
  } else if (arm === 'oben') {
    b.flaeche(x + 16, y - 22, 2, 8, STAHL);
    b.flaeche(x + 18, y - 24, 8, 2, STAHL);
    b.flaeche(x + 26, y - 25, 2, 4, SCHIEFER);
  } else b.flaeche(x + 16, y - 14, 2, 8, STAHL);
  b.flaeche(x - 2, y - 14, 2, 8, STAHL);
};
/** Streifen quer über die Seite, unten Gehweg. Hinter der Zeichnung bleibt es durchsichtig. */
export const streifen = (name, h, malen, abend = 0) => {
  const b = new Bild(640, h),
    G = h - 12,
    t = je(0.5, abend);
  malen(b, G);
  if (t) daemmern(b, t, [NACHT, HAUT]);
  b.flaeche(0, G, 640, 12, je('#33435a', t ? '#6f7f90' : STEIN));
  b.flaeche(0, G, 640, 1, je('#7d8fa2', t ? '#a7ad9f' : NEBEL));
  for (let x = 0; x < 640; x += 16) b.flaeche(x, G + 4, 8, 3, je('#43566a', t ? '#7d8b98' : STEIN_HELL));
  b.speichere(name);
};
export const zaun = (b, x0, x1, G) => {
  for (let x = x0; x < x1; x += 9) {
    b.flaeche(x, G - 18, 5, 18, WEISS);
    b.flaeche(x + 1, G - 20, 3, 2, WEISS);
    b.flaeche(x + 4, G - 18, 1, 18, NEBEL);
  }
  b.flaeche(x0, G - 14, x1 - x0, 2, NEBEL);
  b.flaeche(x0, G - 6, x1 - x0, 2, NEBEL);
};
