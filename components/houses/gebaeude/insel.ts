import { planeGebaeude, type Bauplan } from "./bauplan";
import { Zeichner, projiziere, toene, type Form, type P3, type Rahmen } from "./zeichner";
import { vereint, zeichneGebaeude } from "./zeichnung";

export interface PortfolioHaus {
  id: string;
  name: string;
  ort: string | null;
  /** Je Wohnung: vermietet? In der Reihenfolge von sortiereFuerGebaeude. */
  belegung: readonly boolean[];
  anschrift?: string;
  /** Quadratmeter; 0 oder leer, wenn unbekannt. */
  flaeche?: number;
  /** Monatlich in Euro; `leerstand` ist die Miete der leeren Wohnungen und in `soll` enthalten. */
  mieten?: { soll: number; proQm: number; leerstand: number };
}

export interface InselHaus {
  haus: PortfolioHaus;
  plan: Bauplan;
  /** Lage der Zeichnung auf der Insel. */
  rahmen: Rahmen;
  spitze: { x: number; y: number };
}

export interface Insel {
  id: string;
  ort: string | null;
  rahmen: Rahmen;
  boden: Form[];
  /** Von hinten nach vorn. */
  haeuser: InselHaus[];
  auto: { formen: Form[]; weg: { x: number; y: number }; dauer: number };
}

/** Mehr Häuser passen nicht auf eine Insel, ohne sich zu verdecken; ein großer Ort bekommt mehrere. */
export const MAX_JE_INSEL = 6;

const RAND = 18;
const GARTEN = 46;
const TIEFE = 76;
const VORNE = 16;
const STRASSE = 30;
const REIHE = RAND + TIEFE + VORNE + STRASSE;

const GRUEN = toene("gruen");
const HOLZ = toene("holz");
const PLATTE = { o: "rasen-o", l: "platte-l", r: "platte-r" };

const vergleich = new Intl.Collator("de-DE", { numeric: true });

export function planVon(haus: Pick<PortfolioHaus, "id" | "belegung">): Bauplan {
  return planeGebaeude(haus.id, haus.belegung.map((belegt, i) => ({ id: String(i), belegt })));
}

/** Ein Ort je Insel, große Orte auf mehrere verteilt; Häuser ohne Ort zuletzt. */
export function verteileAufInseln(haeuser: readonly PortfolioHaus[]): { ort: string | null; haeuser: PortfolioHaus[] }[] {
  const orte = new Map<string | null, PortfolioHaus[]>();
  for (const haus of haeuser) {
    const ort = haus.ort?.trim() || null;
    orte.set(ort, [...(orte.get(ort) ?? []), haus]);
  }
  return [...orte.entries()]
    .sort(([a], [b]) => (a === null ? 1 : b === null ? -1 : vergleich.compare(a, b)))
    .flatMap(([ort, liste]) => {
      const sortiert = liste.sort((a, b) => vergleich.compare(a.name, b.name));
      return Array.from({ length: Math.ceil(sortiert.length / MAX_JE_INSEL) }, (_, i) => ({
        ort,
        haeuser: sortiert.slice(i * MAX_JE_INSEL, (i + 1) * MAX_JE_INSEL),
      }));
    });
}

function park(z: Zeichner, x0: number, x1: number, y0: number) {
  const mitte = (x0 + x1) / 2;
  const [cx, cy] = projiziere([mitte, y0 + 40, 0]);
  z.formen.push(
    { d: `M${cx - 30} ${cy}a30 14 0 1 0 60 0a30 14 0 1 0 -60 0Z`, t: "weg-o", s: 2 },
    { d: `M${cx - 25} ${cy}a25 11 0 1 0 50 0a25 11 0 1 0 -50 0Z`, t: "wasser", s: 2 },
  );
  for (const [x, y, r] of [[x0 + 8, y0 + 8, 9], [x1 - 10, y0 + 14, 7.4], [x0 + 12, y0 + 70, 6]] as const) {
    z.quader(HOLZ, [x - 0.9, y - 0.9, 0], [x + 0.9, y + 0.9, r], 0);
    z.kugel(GRUEN, [x, y, r * 2], r);
  }
  // Bank
  z.quader(HOLZ, [mitte - 9, y0 + 74, 3], [mitte + 9, y0 + 79, 4.4], 2);
  z.quader(HOLZ, [mitte - 9, y0 + 73, 4.4], [mitte + 9, y0 + 74, 9], 2);
}

function zeichneAuto(ton: number, y: number): Form[] {
  const z = new Zeichner();
  const lack = [toene("akzent"), toene("stoff"), toene("ziegel"), toene("zier")][ton % 4];
  const karosserie = { o: `${lack.l}`, l: lack.l, r: lack.r };
  z.quader(toene("dunkel"), [0, y, 0], [22, y + 10, 2.4], 0);
  z.quader(karosserie, [0, y, 1.6], [22, y + 10, 6.4]);
  z.quader({ o: lack.l, l: "glas-l", r: "glas-r" }, [4, y + 0.8, 6.4], [16, y + 9.2, 11]);
  z.quader({ o: "licht-l", l: "licht-l", r: "licht-r" }, [22, y + 1, 3.4], [22.5, y + 3, 5], 0);
  z.quader({ o: "licht-l", l: "licht-l", r: "licht-r" }, [22, y + 7, 3.4], [22.5, y + 9, 5], 0);
  return z.formen;
}

/** Legt die Häuser eines Ortes in höchstens zwei Straßenzügen auf eine Insel, die höchsten nach hinten. */
export function planeInsel(ort: string | null, haeuser: readonly PortfolioHaus[]): Insel {
  const bauten = haeuser
    .map((haus) => ({ haus, plan: planVon(haus) }))
    .sort((a, b) => b.plan.hoehe - a.plan.hoehe || vergleich.compare(a.haus.name, b.haus.name));
  const reihen = bauten.length <= 3 ? 1 : 2;
  const spalten = Math.ceil(bauten.length / reihen);
  const zeilen = Array.from({ length: reihen }, (_, r) => bauten.slice(r * spalten, (r + 1) * spalten));
  const laenge = (zeile: typeof bauten) => zeile.reduce((summe, b) => summe + b.plan.breite + GARTEN, RAND);
  const breite = Math.max(...zeilen.map(laenge));
  const tiefe = reihen * REIHE + 8;

  const z = new Zeichner();
  z.quader({ o: "stein-o", l: "stein-l", r: "stein-r" }, [0, 0, -18], [breite, tiefe, -9]);
  z.quader(PLATTE, [0, 0, -9], [breite, tiefe, 0]);

  let rahmen = z.rahmen(2);
  const gelegt: InselHaus[] = [];
  zeilen.forEach((zeile, r) => {
    const front = r * REIHE + RAND + TIEFE;
    const strasse = front + VORNE;
    z.poly("weg-o", [[0, strasse - 7, 0], [breite, strasse - 7, 0], [breite, strasse + STRASSE, 0], [0, strasse + STRASSE, 0]], 2);
    z.poly("strasse-o", [[0, strasse, 0], [breite, strasse, 0], [breite, strasse + STRASSE - 6, 0], [0, strasse + STRASSE - 6, 0]], 2);
    const striche: P3[][] = [];
    const mitte = strasse + (STRASSE - 6) / 2;
    for (let x = 8; x + 10 < breite; x += 22) striche.push([[x, mitte - 0.7, 0], [x + 10, mitte - 0.7, 0], [x + 10, mitte + 0.7, 0], [x, mitte + 0.7, 0]]);
    z.polys("linie-o", striche);

    let x = RAND;
    for (const { haus, plan } of zeile) {
      const y = front - plan.tiefe;
      if (plan.typ !== "baustelle") {
        // Weg vom Eingang an der Giebelseite zur Straße
        const [w0, w1] = [x + plan.breite + 1, x + plan.breite + 13];
        const tuer = y + plan.tiefe / 2;
        z.poly("weg-o", [[w0, tuer - 8, 0], [w1, tuer - 8, 0], [w1, strasse - 7, 0], [w0, strasse - 7, 0]], 2);
      }
      const bild = zeichneGebaeude(plan, "klein");
      const [ox, oy] = projiziere([x, y, 0]);
      const lage = { ...bild.rahmen, x: bild.rahmen.x + ox, y: bild.rahmen.y + oy };
      gelegt.push({ haus, plan, rahmen: lage, spitze: { x: bild.spitze.x + ox, y: bild.spitze.y + oy } });
      rahmen = vereint(rahmen, lage);
      x += plan.breite + GARTEN;
    }
    if (breite - x > 70) park(z, x, breite - 6, front - TIEFE);
  });

  const spur = (reihen - 1) * REIHE + RAND + TIEFE + VORNE + 13;
  const strecke = breite - 24;
  const [wx, wy] = projiziere([strecke, 0, 0]);
  const ton = bauten[0].plan.saat;
  return {
    id: bauten.map((b) => b.haus.id).join(),
    ort,
    rahmen,
    boden: z.formen,
    haeuser: gelegt,
    auto: { formen: zeichneAuto(ton, spur), weg: { x: wx, y: wy }, dauer: Math.round(strecke / 22) },
  };
}
