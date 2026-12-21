/**
 * Isometrische Projektion (Azimut 45°, Elevation 30°, wie im Anatomy-Skill) und ein kleiner Zeichner, der gefüllte
 * Flächen von hinten nach vorn sammelt. Sichtbar sind Flächen nach oben ("o"), nach vorn (+y, links im Bild, "l")
 * und zur Seite (+x, rechts im Bild, "r").
 */

export type P3 = readonly [x: number, y: number, z: number];
export type P2 = readonly [x: number, y: number];
export type Rahmen = { x: number; y: number; w: number; h: number };

/** Eine Fläche: Pfad, Farbton (CSS-Variable --g-<ton>) und Kontur (0 keine, 1 Kante, 2 fein). */
export interface Form {
  d: string;
  t: string;
  s: 0 | 1 | 2;
}

const K = Math.SQRT1_2;
const HOCH = Math.sqrt(3) / 2;

export const projiziere = ([x, y, z]: P3): P2 => [(x - y) * K, (x + y) * K * 0.5 - z * HOCH];

const r1 = (n: number) => Math.round(n * 10) / 10;
export const pfad = (punkte: readonly P2[]) => `M${punkte.map(([x, y]) => `${r1(x)} ${r1(y)}`).join("L")}Z`;

export type Toene = { o: string; l: string; r: string };
export const toene = (name: string): Toene => ({ o: `${name}-o`, l: `${name}-l`, r: `${name}-r` });

/** Fassadenebene: "l" liegt bei y = fest (a läuft entlang x), "r" bei x = fest (a läuft von vorn nach hinten). */
export interface Ebene {
  seite: "l" | "r";
  fest: number;
  /** Nur "r": y der vorderen Kante, von der a gezählt wird. */
  vorn?: number;
}

export class Zeichner {
  readonly formen: Form[] = [];
  private x0 = Infinity;
  private y0 = Infinity;
  private x1 = -Infinity;
  private y1 = -Infinity;

  private merke(punkte: readonly P2[]) {
    for (const [x, y] of punkte) {
      this.x0 = Math.min(this.x0, x);
      this.y0 = Math.min(this.y0, y);
      this.x1 = Math.max(this.x1, x);
      this.y1 = Math.max(this.y1, y);
    }
  }

  rahmen(rand = 1): Rahmen {
    return { x: r1(this.x0 - rand), y: r1(this.y0 - rand), w: r1(this.x1 - this.x0 + 2 * rand), h: r1(this.y1 - this.y0 + 2 * rand) };
  }

  poly(t: string, punkte: readonly P3[], s: Form["s"] = 1) {
    const p = punkte.map(projiziere);
    this.merke(p);
    this.formen.push({ d: pfad(p), t, s });
  }

  /** Mehrere gleiche, sich nicht überdeckende Flächen als ein Pfad. */
  polys(t: string, flaechen: readonly (readonly P3[])[], s: Form["s"] = 0) {
    if (flaechen.length === 0) return;
    const alle = flaechen.map((f) => f.map(projiziere));
    alle.forEach((p) => this.merke(p));
    this.formen.push({ d: alle.map(pfad).join(""), t, s });
  }

  linien(strecken: readonly (readonly [P3, P3])[], s: 1 | 2 = 2) {
    if (strecken.length === 0) return;
    const d = strecken
      .map(([a, b]) => {
        const [p, q] = [projiziere(a), projiziere(b)];
        this.merke([p, q]);
        return `M${r1(p[0])} ${r1(p[1])}L${r1(q[0])} ${r1(q[1])}`;
      })
      .join("");
    this.formen.push({ d, t: "none", s });
  }

  quader(t: Toene, [ax, ay, az]: P3, [bx, by, bz]: P3, s: Form["s"] = 1) {
    this.poly(t.l, [[ax, by, az], [bx, by, az], [bx, by, bz], [ax, by, bz]], s);
    this.poly(t.r, [[bx, by, az], [bx, ay, az], [bx, ay, bz], [bx, by, bz]], s);
    this.poly(t.o, [[ax, ay, bz], [bx, ay, bz], [bx, by, bz], [ax, by, bz]], s);
  }

  /** Senkrechter Zylinder mit Kreisgrundfläche: Mantel in zwei Tönen, Deckel als Ellipse. */
  zylinder(t: Toene, [x, y, z]: P3, radius: number, hoehe: number) {
    const [cx, cy] = projiziere([x, y, z]);
    const oben = cy - hoehe * HOCH;
    const [rx, ry] = [radius, radius / 2];
    this.merke([[cx - rx, oben - ry], [cx + rx, cy + ry]]);
    this.formen.push(
      { d: `M${r1(cx - rx)} ${r1(oben)}V${r1(cy)}A${rx} ${ry} 0 0 0 ${r1(cx + rx)} ${r1(cy)}V${r1(oben)}Z`, t: t.l, s: 1 },
      { d: `M${r1(cx + rx * 0.2)} ${r1(oben)}V${r1(cy + ry * 0.98)}A${rx} ${ry} 0 0 0 ${r1(cx + rx)} ${r1(cy)}V${r1(oben)}Z`, t: t.r, s: 0 },
      { d: `M${r1(cx - rx)} ${r1(oben)}a${rx} ${ry} 0 1 0 ${2 * rx} 0a${rx} ${ry} 0 1 0 ${-2 * rx} 0Z`, t: t.o, s: 1 },
    );
  }

  /** Kugel aus drei Tönen, für Baumkronen und Büsche. */
  kugel(t: Toene, mitte: P3, radius: number) {
    const [cx, cy] = projiziere(mitte);
    const kreis = (x: number, y: number, r: number) =>
      `M${r1(x - r)} ${r1(y)}a${r1(r)} ${r1(r)} 0 1 0 ${r1(2 * r)} 0a${r1(r)} ${r1(r)} 0 1 0 ${r1(-2 * r)} 0Z`;
    this.merke([[cx - radius, cy - radius], [cx + radius, cy + radius]]);
    this.formen.push(
      { d: kreis(cx, cy, radius), t: t.r, s: 1 },
      { d: kreis(cx - radius * 0.14, cy - radius * 0.12, radius * 0.82), t: t.l, s: 0 },
      { d: kreis(cx - radius * 0.32, cy - radius * 0.34, radius * 0.42), t: t.o, s: 0 },
    );
  }

  /** Punkt auf einer Fassadenebene, um `vor` nach außen versetzt. */
  static auf(e: Ebene, a: number, z: number, vor = 0): P3 {
    return e.seite === "l" ? [a, e.fest + vor, z] : [e.fest + vor, (e.vorn ?? 0) - a, z];
  }

  rechteck(t: string, e: Ebene, a0: number, z0: number, a1: number, z1: number, s: Form["s"] = 1, vor = 0) {
    this.poly(t, Zeichner.ecken(e, a0, z0, a1, z1, vor), s);
  }

  static ecken(e: Ebene, a0: number, z0: number, a1: number, z1: number, vor = 0): P3[] {
    return [Zeichner.auf(e, a0, z0, vor), Zeichner.auf(e, a1, z0, vor), Zeichner.auf(e, a1, z1, vor), Zeichner.auf(e, a0, z1, vor)];
  }

  /** Vorstehende Leiste auf einer Fassade (Gesims, Fensterbank, Sturz, Pilaster). */
  leiste(t: Toene, e: Ebene, a0: number, z0: number, a1: number, z1: number, vor: number, s: Form["s"] = 1) {
    if (e.seite === "l") this.quader(t, [a0, e.fest, z0], [a1, e.fest + vor, z1], s);
    else this.quader(t, [e.fest, (e.vorn ?? 0) - a1, z0], [e.fest + vor, (e.vorn ?? 0) - a0, z1], s);
  }
}
