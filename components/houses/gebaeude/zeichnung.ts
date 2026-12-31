import { ETAGE, SOCKEL, type Bauplan, type Block, type Einheit } from "./bauplan";
import { Zeichner, pfad, projiziere, toene, type Ebene, type Form, type P3, type Rahmen } from "./zeichner";

/** "voll" für die große Hausansicht, "klein" für das Portfolio (weniger Bauschmuck, weniger Pfade). */
export type Detailgrad = "voll" | "klein";

const WAND = toene("wand");
const ZIER = toene("zier");
const STEIN = toene("stein");
const DUNKEL = toene("dunkel");
const GRUEN = toene("gruen");
const HOLZ = toene("holz");
const STOFF = toene("stoff");
const ZIEGEL = toene("ziegel");

/** Halbe Breite der Pilaster zwischen zwei Wohnungen; die Öffnung einer Wohnung liegt dazwischen. */
const PILASTER = 3;

export interface EinheitZeichnung {
  einheit: Einheit;
  /** Dunkle Öffnung hinter der Fassadentafel. */
  loch: Form[];
  tafel: Form[];
  /** Fenster an der Giebelseite, falls die Wohnung dort liegt. */
  giebel: Form[];
}

export interface GebaeudeZeichnung {
  rahmen: Rahmen;
  /** Alles, was stehen bleibt: Wände, Schmuck, Dach. */
  bau: Form[];
  /** Liegt vor den Wohnungen: Dachterrasse, Bäume, Laterne. */
  davor: Form[];
  einheiten: EinheitZeichnung[];
  /** Punkt über dem Dach, für Schild und Rauch. */
  spitze: { x: number; y: number };
  schornstein: { x: number; y: number } | null;
}

/** Kleinster Rahmen um beide. */
export function vereint(a: Rahmen, b: Rahmen): Rahmen {
  const [x, y] = [Math.min(a.x, b.x), Math.min(a.y, b.y)];
  return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
}

const vordere = (plan: Bauplan): Ebene => ({ seite: "l", fest: plan.tiefe });
const seitliche = (plan: Bauplan, x: number): Ebene => ({ seite: "r", fest: x, vorn: plan.tiefe });

function fenster(z: Zeichner, e: Ebene, a0: number, z0: number, a1: number, z1: number, licht: boolean, detail: Detailgrad) {
  const s = e.seite;
  const glas = licht ? `licht-${s}` : `glas-${s}`;
  const mitte = (a0 + a1) / 2;
  const kaempfer = z0 + (z1 - z0) * 0.62;
  z.rechteck(`zier-${s}`, e, a0 - 1.2, z0 - 0.6, a1 + 1.2, z1 + 1.2, 2);
  z.rechteck(glas, e, a0, z0, a1, z1, 2);
  if (detail === "voll") {
    // Spiegelung nur auf dunklem Glas, wie in der Zeichnung des Anatomy-Skills
    if (!licht) {
      z.poly("glanz", [
        Zeichner.auf(e, a0 + 1.2, z0 + 1),
        Zeichner.auf(e, a0 + 3.6, z0 + 1),
        Zeichner.auf(e, a0 + 5, z1 - 1.5),
        Zeichner.auf(e, a0 + 2.6, z1 - 1.5),
      ], 0);
    }
  }
  z.polys(`zier-${s}`, [
    Zeichner.ecken(e, mitte - 0.45, z0, mitte + 0.45, z1),
    Zeichner.ecken(e, a0, kaempfer - 0.4, a1, kaempfer + 0.4),
  ]);
  z.leiste(ZIER, e, a0 - 2, z0 - 2.4, a1 + 2, z0 - 0.8, 1.8, 2);
  if (detail === "voll") {
    z.leiste(ZIER, e, a0 - 2, z1 + 1.4, a1 + 2, z1 + 3.2, 1.6, 2);
    z.leiste(ZIER, e, mitte - 1.4, z1 + 1, mitte + 1.4, z1 + 4.4, 2.4, 2);
  }
}

const geschosshoehe = (e: Einheit) => (e.geschosse > 1 ? (oeffnungVon(e).z1 - e.z0) / e.geschosse : e.z1 - e.z0);

/** Zwei Fenster je Geschoss auf einem Wandfeld. */
function fensterReihe(z: Zeichner, e: Ebene, a0: number, a1: number, einheit: Einheit, licht: boolean, detail: Detailgrad) {
  const hoehe = geschosshoehe(einheit);
  const breite = Math.min(11, (a1 - a0) * 0.28);
  const luft = (a1 - a0 - 2 * breite) / 3;
  for (let g = 0; g < einheit.geschosse; g++) {
    const u = einheit.z0 + g * hoehe;
    for (const a of [a0 + luft, a0 + 2 * luft + breite]) fenster(z, e, a, u + 7.4, a + breite, u + hoehe - 7.6, licht, detail);
  }
}

/** Ziegelfugen auf den Klinkerhäusern, Lagerfugen auf den Putzbauten. */
function fugen(z: Zeichner, e: Ebene, a0: number, z0: number, a1: number, z1: number, abstand: number) {
  const strecken: [P3, P3][] = [];
  for (let h = z0 + abstand; h < z1 - 0.5; h += abstand) strecken.push([Zeichner.auf(e, a0, h), Zeichner.auf(e, a1, h)]);
  z.linien(strecken);
}

function baueBlock(z: Zeichner, plan: Bauplan, block: Block, detail: Detailgrad) {
  const vorn = vordere(plan);
  const seite = seitliche(plan, block.x1);
  const t = plan.tiefe;
  const steil = plan.typ !== "mehrfamilienhaus";
  const unten = Math.max(block.z0, SOCKEL);

  if (block.z0 === 0) {
    z.quader(STEIN, [block.x0 - 1, 0, 0], [block.x1 + 1.5, t + 1.5, SOCKEL]);
    if (detail === "voll") {
      const front: Ebene = { seite: "l", fest: t + 1.5 };
      const rechts: Ebene = { seite: "r", fest: block.x1 + 1.5, vorn: t + 1.5 };
      fugen(z, front, block.x0 - 1, 0, block.x1 + 1.5, SOCKEL, 2.7);
      fugen(z, rechts, 0, 0, t + 1.5, SOCKEL, 2.7);
    }
  }

  z.rechteck("wand-l", vorn, block.x0, unten, block.x1, block.z1);
  z.rechteck("wand-r", seite, 0, unten, t, block.z1);
  if (detail === "voll") {
    const abstand = plan.ton === 1 ? 2.4 : 6.8;
    fugen(z, seite, 0, unten, t, block.z1, abstand);
  }

  // Geschossbänder
  if (!steil) {
    for (let h = block.z0 === 0 ? SOCKEL + ETAGE : block.z0; h < block.z1 - 1; h += ETAGE) {
      z.leiste(ZIER, seite, -1.4, h - 0.6, t, h + 1.2, 1.4, 2);
      z.leiste(ZIER, vorn, block.x0, h - 0.6, block.x1 + 1.4, h + 1.2, 1.4, 2);
    }
  }

  // Treppenhaus mit Eingang an der Giebelseite: so gehört jedes Feld der Fassade einer Wohnung
  const mitte = t / 2;
  if (block.z0 === 0) {
    for (let h = SOCKEL + 26; h + 16 < block.z1; h += steil ? 27 : ETAGE) {
      z.rechteck("zier-r", seite, mitte - 4.6, h - 1, mitte + 4.6, h + 15, 2);
      z.rechteck("glas-r", seite, mitte - 3.4, h, mitte + 3.4, h + 14, 2);
      z.polys("zier-r", [Zeichner.ecken(seite, mitte - 3.4, h + 6.6, mitte + 3.4, h + 7.4)]);
    }
    z.leiste(STEIN, seite, mitte - 9, 0, mitte + 9, 2.4, 6);
    z.rechteck("zier-r", seite, mitte - 7, 2.4, mitte + 7, 23, 1, 1.6);
    z.rechteck("tuer", seite, mitte - 5, 2.4, mitte + 5, 20.5, 1, 1.6);
    z.linien([[Zeichner.auf(seite, mitte, 2.4, 1.6), Zeichner.auf(seite, mitte, 20.5, 1.6)]]);
    z.leiste(ZIER, seite, mitte - 9, 23, mitte + 9, 25, 6);
  }

  // Pilaster zwischen den Wohnungen
  const raster = new Set(plan.einheiten.filter((e) => e.z0 >= block.z0 - 1 && e.z1 <= block.z1 + 1).flatMap((e) => [e.x0, e.x1]));
  for (const x of [...raster].sort((a, b) => a - b)) {
    const a0 = Math.max(block.x0, x - PILASTER);
    const a1 = Math.min(block.x1, x + PILASTER);
    z.leiste(ZIER, vorn, a0, unten, a1, block.z1, 1.2);
  }
  z.leiste(ZIER, seite, -1.2, unten, PILASTER, block.z1, 1.2);
  z.leiste(ZIER, seite, t - PILASTER, unten, t, block.z1, 1.2);
  if (detail === "voll" && !steil && block.z0 === 0) {
    // Eckquader wie am Vorbild
    for (let h = SOCKEL + 1; h + 4 < SOCKEL + ETAGE; h += 8) z.leiste(ZIER, seite, -2.4, h, 7, h + 4.4, 2.4, 2);
  }
}

function flachdach(z: Zeichner, plan: Bauplan, block: Block, detail: Detailgrad, begehbar: boolean) {
  const t = plan.tiefe;
  const [x0, x1, h] = [block.x0, block.x1, block.z1];
  // Kranzgesims mit Zahnschnitt
  z.quader(toene("stein"), [x0 - 1.5, -1.5, h - 1], [x1 + 2, t + 2, h + 2]);
  if (detail === "voll") {
    const vorn: Ebene = { seite: "l", fest: t + 2 };
    const seite: Ebene = { seite: "r", fest: x1 + 2, vorn: t + 2 };
    for (let a = t - 2; a > 2; a -= 5.6) z.leiste(ZIER, seite, a, h - 0.6, a + 2.6, h + 2, 1.6, 2);
    for (let a = x0; a < x1; a += 5.6) z.leiste(ZIER, vorn, a, h - 0.6, a + 2.6, h + 2, 1.6, 2);
  }
  z.quader(ZIER, [x0 - 4, -4, h + 2], [x1 + 4.5, t + 4.5, h + 5]);
  // Attika: Dachfläche liegt etwas tiefer, die beiden hinteren Innenkanten sind zu sehen
  const [ix0, iy0, ix1, iy1] = [x0 - 0.5, -0.5, x1 + 1, t + 1];
  z.poly("dach-o", [[ix0, iy0, h + 5], [ix1, iy0, h + 5], [ix1, iy1, h + 5], [ix0, iy1, h + 5]]);
  z.poly("stein-l", [[ix0, iy0, h + 5], [ix1, iy0, h + 5], [ix1, iy0 + 3.4, h + 5], [ix0 + 3.4, iy0 + 3.4, h + 5]], 2);
  z.poly("stein-r", [[ix0, iy0, h + 5], [ix0 + 3.4, iy0 + 3.4, h + 5], [ix0 + 3.4, iy1, h + 5], [ix0, iy1, h + 5]], 2);
  if (begehbar) return;

  const boden = h + 5;
  const breite = x1 - x0;
  const art = plan.saat >>> 4;
  if (art % 3 === 0) {
    // Solarmodule
    const reihen = Math.max(1, Math.floor(breite / 30));
    for (let i = 0; i < reihen; i++) {
      const x = x0 + 12 + i * 28;
      const ecken: P3[] = [[x, 18, boden + 7], [x + 20, 18, boden + 7], [x + 20, 34, boden + 1], [x, 34, boden + 1]];
      z.poly("dunkel-r", [[x + 20, 18, boden + 7], [x + 20, 34, boden + 1], [x + 20, 18, boden]]);
      z.poly("solar", ecken);
      z.linien([
        [[x + 6.7, 18, boden + 7], [x + 6.7, 34, boden + 1]],
        [[x + 13.3, 18, boden + 7], [x + 13.3, 34, boden + 1]],
        [[x, 26, boden + 4], [x + 20, 26, boden + 4]],
      ]);
    }
  } else if (art % 3 === 1) {
    // Oberlicht
    const x = x0 + breite * 0.3;
    z.quader(ZIER, [x, 26, boden], [x + 26, 46, boden + 4]);
    z.poly("glas-l", [[x + 2, 28, boden + 4], [x + 24, 28, boden + 4], [x + 24, 44, boden + 4], [x + 2, 44, boden + 4]], 2);
    z.linien([[[x + 9.3, 28, boden + 4], [x + 9.3, 44, boden + 4]], [[x + 16.6, 28, boden + 4], [x + 16.6, 44, boden + 4]]]);
  } else {
    // Dachgarten
    z.poly("gruen-o", [[x0 + 10, 14, boden], [x1 - 10, 14, boden], [x1 - 10, 48, boden], [x0 + 10, 48, boden]], 2);
    z.kugel(GRUEN, [x0 + 20, 24, boden + 5], 6);
    z.kugel(GRUEN, [x0 + breite * 0.6, 30, boden + 4], 4.6);
  }
  z.zylinder(DUNKEL, [x1 - 14, t - 18, boden], 2.6, 9);
}

function terrasse(z: Zeichner, plan: Bauplan, block: Block, darauf: Block) {
  const boden = block.z1 + 5;
  const t = plan.tiefe;
  const [x0, x1] = [darauf.x1 + 4, block.x1 - 3];
  z.poly("holz-o", [[x0, 8, boden], [x1, 8, boden], [x1, t - 6, boden], [x0, t - 6, boden]], 2);
  const dielen: [P3, P3][] = [];
  for (let y = 14; y < t - 6; y += 6) dielen.push([[x0, y, boden], [x1, y, boden]]);
  z.linien(dielen);
  z.kugel(GRUEN, [x0 + 8, 16, boden + 6], 5.4);
  // Sonnenschirm über einem Tisch
  const [sx, sy] = [(x0 + x1) / 2 + 2, t * 0.56];
  z.zylinder(ZIER, [sx, sy, boden], 5, 4);
  z.quader(DUNKEL, [sx - 0.4, sy - 0.4, boden + 4], [sx + 0.4, sy + 0.4, boden + 17], 0);
  const [cx, cy] = projiziere([sx, sy, boden + 17]);
  z.formen.push(
    { d: `M${cx - 12} ${cy + 3}Q${cx} ${cy - 14} ${cx + 12} ${cy + 3}Q${cx} ${cy + 9} ${cx - 12} ${cy + 3}Z`, t: "akzent-l", s: 1 },
    { d: `M${cx + 1} ${cy - 5.5}Q${cx + 8} ${cy - 3} ${cx + 12} ${cy + 3}Q${cx + 7} ${cy + 6} ${cx + 2} ${cy + 6}Z`, t: "akzent-r", s: 0 },
  );
}

function satteldach(z: Zeichner, plan: Bauplan, detail: Detailgrad) {
  const [w, t, h] = [plan.breite, plan.tiefe, plan.hoehe];
  const first = h + t * 0.5;
  const ue = 5;
  const traufe = h - 3;
  // Giebeldreieck
  z.poly("wand-r", [[w, t, h], [w, 0, h], [w, t / 2, first - 1]]);
  const seite = seitliche(plan, w);
  z.rechteck("zier-r", seite, t / 2 - 5, h + 4, t / 2 + 5, h + 16, 2);
  z.rechteck("glas-r", seite, t / 2 - 3.8, h + 5, t / 2 + 3.8, h + 15, 2);
  // Hintere Dachfläche ist verdeckt; Ortgang an der Giebelseite
  z.poly("ziegel-r", [[w + ue, -ue, traufe], [w + ue, t / 2, first + 2], [w + ue, t / 2, first - 2], [w + ue, -ue, traufe - 4]]);
  z.poly("ziegel-r", [[w + ue, t + ue, traufe], [w + ue, t / 2, first + 2], [w + ue, t / 2, first - 2], [w + ue, t + ue, traufe - 4]]);
  z.poly("ziegel-l", [[-ue, t + ue, traufe], [w + ue, t + ue, traufe], [w + ue, t / 2, first + 2], [-ue, t / 2, first + 2]]);
  z.poly("zier-l", [[-ue, t + ue, traufe - 3], [w + ue, t + ue, traufe - 3], [w + ue, t + ue, traufe], [-ue, t + ue, traufe]]);
  const reihen = detail === "voll" ? 11 : 6;
  const punkt = (x: number, f: number): P3 => [x, t + ue - f * (t / 2 + ue), traufe + f * (first + 2 - traufe)];
  z.linien(Array.from({ length: reihen - 1 }, (_, i) => [punkt(-ue, (i + 1) / reihen), punkt(w + ue, (i + 1) / reihen)] as const));
  // Dachfenster
  const df = (x: number) => z.poly("glas-l", [punkt(x, 0.38), punkt(x + 11, 0.38), punkt(x + 11, 0.68), punkt(x, 0.68)]);
  df(w * 0.22);
  if (w > 80) df(w * 0.66);
  // Schornstein, kurz vor dem First
  const [sx, sy] = [w * 0.62, t / 2 + 3];
  z.quader(ZIEGEL, [sx, sy, first - 6], [sx + 7, sy + 7, first + 12]);
  z.quader(ZIER, [sx - 1, sy - 1, first + 12], [sx + 8, sy + 8, first + 14]);
  const [rx, ry] = projiziere([sx + 3.5, sy + 3.5, first + 14]);
  return { x: rx, y: ry };
}

function baum(z: Zeichner, x: number, y: number, groesse: number) {
  z.quader(HOLZ, [x - 0.9, y - 0.9, 0], [x + 0.9, y + 0.9, 12 * groesse], 0);
  z.kugel(GRUEN, [x, y, 19 * groesse], 9 * groesse);
  z.kugel(GRUEN, [x + 1, y - 1, 28 * groesse], 6.4 * groesse);
}

function garten(z: Zeichner, plan: Bauplan) {
  const x = plan.breite + 20;
  baum(z, x, 8, 0.85 + ((plan.saat >>> 7) % 4) * 0.08);
  if ((plan.saat >>> 9) % 2) z.kugel(GRUEN, [x + 1, plan.tiefe * 0.27, 3.6], 4.6);
  // Laterne neben dem Eingang
  const y = plan.tiefe - 6;
  z.zylinder(DUNKEL, [x, y, 0], 1.8, 2);
  z.quader(DUNKEL, [x - 0.6, y - 0.6, 2], [x + 0.6, y + 0.6, 27], 0);
  z.kugel({ o: "licht-l", l: "licht-l", r: "licht-r" }, [x, y, 29], 2.8);
}

function baustelle(z: Zeichner, plan: Bauplan) {
  const [w, t] = [plan.breite, plan.tiefe];
  z.quader(STEIN, [0, 0, 0], [w, t, 3]);
  z.quader(ZIER, [6, 6, 3], [w - 6, 10, 15]);
  z.quader(ZIER, [6, 10, 3], [10, t - 6, 15]);
  for (let i = 0; i < 3; i++) z.quader(ZIEGEL, [w - 32 + i * 2, 24, 3 + i * 3.4], [w - 14 - i * 2, 36, 6.4 + i * 3.4]);
  z.quader(HOLZ, [20, t - 18, 3], [48, t - 14, 5]);
  z.quader(HOLZ, [24, t - 20, 5], [52, t - 16, 7]);
  // Absperrung
  for (const x of [8, w - 12]) z.quader(DUNKEL, [x, t + 9, 0], [x + 1.4, t + 10.4, 11], 0);
  const e: Ebene = { seite: "l", fest: t + 10.6 };
  z.rechteck("zier-l", e, 5, 6, w - 7, 11);
  const streifen: P3[][] = [];
  for (let a = 8; a < w - 13; a += 10) {
    streifen.push([Zeichner.auf(e, a, 6), Zeichner.auf(e, a + 5, 6), Zeichner.auf(e, a + 8, 11), Zeichner.auf(e, a + 3, 11)]);
  }
  z.polys("akzent-l", streifen);
}

/** Fassadenfeld einer Wohnung. Unter einem Satteldach verdeckt die überstehende Traufe den oberen Rand der Wand. */
export const oeffnungVon = (e: Einheit) => ({
  x0: e.x0 + PILASTER,
  x1: e.x1 - PILASTER,
  z0: e.z0 + 1.2,
  z1: e.z1 - (e.geschosse > 1 ? 11.5 : 0.8),
});

function zeichneEinheit(plan: Bauplan, einheit: Einheit, detail: Detailgrad): EinheitZeichnung {
  const vorn = vordere(plan);
  const t = plan.tiefe;
  const o = oeffnungVon(einheit);

  const loch = new Zeichner();
  loch.rechteck("tief", vorn, o.x0, o.z0, o.x1, o.z1, 2);

  const tafel = new Zeichner();
  tafel.rechteck("wand-l", vorn, o.x0, o.z0, o.x1, o.z1, 2);
  if (detail === "voll") fugen(tafel, vorn, o.x0, o.z0, o.x1, o.z1, plan.ton === 1 ? 2.4 : 6.8);
  fensterReihe(tafel, vorn, o.x0, o.x1, einheit, einheit.belegt, detail);

  const giebel = new Zeichner();
  if (einheit.amGiebel) {
    const seite = seitliche(plan, einheit.x1);
    const hoehe = geschosshoehe(einheit);
    for (let g = 0; g < einheit.geschosse; g++) {
      const u = einheit.z0 + g * hoehe;
      for (const a of [t * 0.14, t * 0.72]) fenster(giebel, seite, a, u + 7.4, a + 10, u + hoehe - 7.6, einheit.belegt, detail);
    }
  }
  return { einheit, loch: loch.formen, tafel: tafel.formen, giebel: giebel.formen };
}

export function zeichneGebaeude(plan: Bauplan, detail: Detailgrad): GebaeudeZeichnung {
  const z = new Zeichner();
  const davor = new Zeichner();
  let schornstein: GebaeudeZeichnung["schornstein"] = null;

  const [w, t] = [plan.breite, plan.tiefe];
  z.poly("schatten", [[8, t, 0], [w, t, 0], [w, 0, 0], [w + 24, 8, 0], [w + 24, t + 9, 0], [8, t + 9, 0]], 0);
  if (plan.typ === "baustelle") {
    baustelle(z, plan);
  } else if (plan.typ === "mehrfamilienhaus") {
    const [haupt, staffel] = plan.bloecke;
    baueBlock(z, plan, haupt, detail);
    flachdach(z, plan, haupt, detail, !!staffel);
    if (staffel) {
      baueBlock(z, plan, staffel, detail);
      flachdach(z, plan, staffel, detail, false);
      terrasse(davor, plan, haupt, staffel);
    }
    garten(davor, plan);
  } else {
    baueBlock(z, plan, plan.bloecke[0], detail);
    schornstein = satteldach(z, plan, detail);
    garten(davor, plan);
  }

  const dach = plan.typ === "mehrfamilienhaus" ? 6 : plan.typ === "baustelle" ? 16 : plan.tiefe * 0.5;
  const oben = plan.bloecke[plan.bloecke.length - 1] ?? { x0: 0, x1: plan.breite };
  const [sx, sy] = projiziere([(oben.x0 + oben.x1) / 2, plan.tiefe / 2, plan.hoehe + dach + (plan.typ === "mehrfamilienhaus" ? 22 : 8)]);
  return {
    rahmen: vereint(z.rahmen(), davor.formen.length > 0 ? davor.rahmen() : z.rahmen()),
    bau: z.formen,
    davor: davor.formen,
    einheiten: plan.einheiten.map((e) => zeichneEinheit(plan, e, detail)),
    spitze: { x: sx, y: sy },
    schornstein,
  };
}

export interface SchubladeZeichnung {
  /** Öffnung in der Fassade mit Blick in den leeren Schacht. */
  schacht: Form[];
  oeffnung: string;
  /** Sichtbarer Bereich der Schublade: alles vor der Fassade und was durch die Öffnung zu sehen ist. */
  sichtbar: string;
  innen: Form[];
  /** Fassade, Seitenwand und Decke: heben nach dem Herausfahren ab. */
  deckel: Form[];
  /** Weg beim Herausfahren, in Zeichnungseinheiten. */
  weg: { x: number; y: number };
  /** Herausgefahrene Wohnung mit etwas Luft: darauf zoomt die Kamera. */
  ziel: Rahmen;
}

/** Zimmer von hinten nach vorn; Größe nur nach Wohnfläche geschätzt, die Einrichtung ist Dekoration. */
function einrichten(z: Zeichner, e: Einheit, o: { x0: number; x1: number; z0: number }, y0: number, y1: number, groesse: number) {
  const { x0, x1 } = o;
  const b = o.z0 + 1.2;
  const breite = x1 - x0;
  const zimmer = groesse > 0 && groesse < 45 ? 1 : groesse < 85 ? 2 : 3;
  const teilung = zimmer === 1 ? [] : zimmer === 2 ? [0.42] : [0.36, 0.6];
  const yBei = (f: number) => y0 + f * (y1 - y0);

  const bettY = y0 + 3;
  if (e.belegt) {
    // Schlafen
    z.quader(HOLZ, [x0 + 3, bettY, b], [x0 + 5, bettY + 15, b + 8], 2);
    z.quader(ZIER, [x0 + 5, bettY, b], [x0 + 23, bettY + 15, b + 4], 2);
    z.quader(STOFF, [x0 + 11, bettY, b + 4], [x0 + 23.4, bettY + 15.4, b + 5], 2);
    z.quader(ZIER, [x0 + 5.6, bettY + 1.6, b + 4], [x0 + 9.6, bettY + 13.4, b + 5.6], 2);
    if (breite > 34) z.quader(HOLZ, [x1 - 9, y0 + 1.5, b], [x1 - 2, y0 + 7, b + 15], 2);
  } else {
    z.quader(HOLZ, [x0 + 6, bettY + 2, b], [x0 + 14, bettY + 10, b + 7], 2);
    z.quader(HOLZ, [x0 + 7, bettY + 3, b + 7], [x0 + 13, bettY + 9, b + 12], 2);
  }

  teilung.forEach((f, i) => {
    const y = yBei(f);
    // Halbhohe Schnittwand mit Türöffnung
    z.quader(ZIER, [x0 + 1.5, y, b], [x1 - 11, y + 1.4, b + 7], 2);
    if (i === 0 && zimmer === 3) {
      const [f0, f1] = [y + 1.4, yBei(teilung[1])];
      z.poly("fliese", [[x0 + 1.5, f0, b], [x1 - 11, f0, b], [x1 - 11, f1, b], [x0 + 1.5, f1, b]], 2);
      if (e.belegt) {
        z.quader(ZIER, [x0 + 3, f0 + 2, b], [x0 + 17, f0 + 9, b + 5], 2);
        z.poly("wasser", [[x0 + 4.2, f0 + 3.2, b + 5], [x0 + 15.8, f0 + 3.2, b + 5], [x0 + 15.8, f0 + 7.8, b + 5], [x0 + 4.2, f0 + 7.8, b + 5]], 2);
      }
    }
  });

  // Wohnen, vorn am Fenster
  const wy = yBei(teilung[teilung.length - 1] ?? 0.45) + 4;
  if (e.belegt) {
    z.poly("teppich", [[x0 + 7, wy, b], [x1 - 7, wy, b], [x1 - 7, wy + 17, b], [x0 + 7, wy + 17, b]], 2);
    z.quader(STOFF, [x0 + 2.5, wy, b], [x0 + 5, wy + 16, b + 8], 2);
    z.quader(STOFF, [x0 + 5, wy, b], [x0 + 11, wy + 16, b + 4.4], 2);
    z.quader(HOLZ, [x0 + 15, wy + 4, b], [x0 + 23, wy + 12, b + 3.4], 2);
    z.kugel(GRUEN, [x1 - 5, wy + 2, b + 6], 3.6);
  } else {
    z.quader(HOLZ, [x0 + breite * 0.45, wy + 3, b], [x0 + breite * 0.45 + 9, wy + 11, b + 6], 2);
  }
}

export function zeichneSchublade(plan: Bauplan, einheit: Einheit, groesse: number): SchubladeZeichnung {
  const t = plan.tiefe;
  const vorn = vordere(plan);
  const o = oeffnungVon(einheit);
  const hinten = 6;
  const abstand = t + 8;
  const p = (x: number, y: number, h: number) => projiziere([x, y, h]);

  const schacht = new Zeichner();
  schacht.rechteck("tief", vorn, o.x0, o.z0, o.x1, o.z1);
  schacht.poly("schacht-o", [[o.x0, hinten, o.z0], [o.x1, hinten, o.z0], [o.x1, t, o.z0], [o.x0, t, o.z0]], 0);
  schacht.poly("schacht-r", [[o.x0, t, o.z0], [o.x0, hinten, o.z0], [o.x0, hinten, o.z1], [o.x0, t, o.z1]], 0);

  const boden = o.z0 + 1.2;
  const bruestung = o.z0 + Math.min(6, (o.z1 - o.z0) * 0.2);
  const wandhoehe = Math.min(o.z1, o.z0 + ETAGE - 2);
  const innen = new Zeichner();
  innen.poly("holz-o", [[o.x0, hinten, boden], [o.x1, hinten, boden], [o.x1, t, boden], [o.x0, t, boden]]);
  const dielen: [P3, P3][] = [];
  for (let x = o.x0 + 4; x < o.x1; x += 4) dielen.push([[x, hinten, boden], [x, t, boden]]);
  innen.linien(dielen);
  // Rückwand und linke Wand in voller Höhe, die beiden vorderen nur als Brüstung: ein aufgeschnittenes Modell
  innen.poly("innen-l", [[o.x0, hinten, boden], [o.x1, hinten, boden], [o.x1, hinten, wandhoehe], [o.x0, hinten, wandhoehe]]);
  innen.poly("innen-r", [[o.x0, t, boden], [o.x0, hinten, boden], [o.x0, hinten, wandhoehe], [o.x0, t, wandhoehe]]);
  innen.poly("zier-o", [[o.x0 - 1.6, hinten - 1.6, wandhoehe], [o.x1, hinten - 1.6, wandhoehe], [o.x1, hinten, wandhoehe], [o.x0, hinten, wandhoehe], [o.x0, t, wandhoehe], [o.x0 - 1.6, t, wandhoehe]], 2);
  // Bild an der Wand
  innen.poly("akzent-r", [[o.x0, t * 0.72, boden + 13], [o.x0, t * 0.55, boden + 13], [o.x0, t * 0.55, boden + 23], [o.x0, t * 0.72, boden + 23]], 1);
  einrichten(innen, einheit, o, hinten, t, groesse);
  innen.quader(WAND, [o.x1 - 1.4, hinten, o.z0], [o.x1, t, bruestung]);
  innen.quader(WAND, [o.x0, t - 1.4, o.z0], [o.x1, t, bruestung]);

  const deckel = new Zeichner();
  const seite: Ebene = { seite: "r", fest: o.x1, vorn: t };
  deckel.rechteck("wand-r", seite, 0, bruestung, t - hinten, o.z1);
  deckel.rechteck("wand-l", vorn, o.x0, bruestung, o.x1, o.z1, 2);
  fugen(deckel, vorn, o.x0, bruestung, o.x1, o.z1, plan.ton === 1 ? 2.4 : 6.8);
  fensterReihe(deckel, vorn, o.x0, o.x1, einheit, einheit.belegt, "voll");
  deckel.poly("zier-o", [[o.x0, hinten, o.z1], [o.x1, hinten, o.z1], [o.x1, t, o.z1], [o.x0, t, o.z1]]);

  const [wx, wy] = projiziere([0, abstand, 0]);
  const weit = 3 * t;
  const r = innen.rahmen(10);
  return {
    schacht: schacht.formen,
    oeffnung: pfad([p(o.x0, t, o.z0), p(o.x1, t, o.z0), p(o.x1, t, o.z1), p(o.x0, t, o.z1)]),
    sichtbar: pfad([
      p(o.x1, t, o.z1),
      p(o.x1, t, o.z0),
      p(o.x1, weit, o.z0),
      p(o.x0, weit, o.z0),
      p(o.x0, weit, o.z1),
      p(o.x0, t, o.z1),
    ]),
    innen: innen.formen,
    deckel: deckel.formen,
    weg: { x: wx, y: wy },
    ziel: { x: r.x + wx, y: r.y + wy, w: r.w, h: r.h },
  };
}
