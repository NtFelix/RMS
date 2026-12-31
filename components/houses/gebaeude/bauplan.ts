/**
 * Bauplan eines Hauses aus seinen Wohnungen: reine Geometrie ohne Zeichnung. Maße in Welteinheiten, x entlang der
 * Fassade, y in die Tiefe (Fassade bei y = tiefe), z nach oben. Die Lage einer Wohnung im Gebäude ist schematisch:
 * sie folgt der Etage im Namen ("EG", "2. OG", "Dachgeschoss"), soweit einer da ist, sonst dem Namen.
 */

export interface GebaeudeWohnung {
  id: string;
  belegt: boolean;
}

export interface Einheit extends GebaeudeWohnung {
  etage: number;
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  /** Stockwerke, über die die Wohnung reicht (Einfamilien- und Doppelhaus: 2). */
  geschosse: number;
  /** Liegt an der sichtbaren Giebelseite, hat dort also auch Fenster. */
  amGiebel: boolean;
}

export interface Block {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

export type GebaeudeTyp = "baustelle" | "einfamilienhaus" | "doppelhaus" | "mehrfamilienhaus";

export interface Bauplan {
  typ: GebaeudeTyp;
  breite: number;
  tiefe: number;
  /** Höhe ohne Dach. */
  hoehe: number;
  /** Hauptbau und, bei einer nicht vollen obersten Etage, das Staffelgeschoss darauf. */
  bloecke: Block[];
  einheiten: Einheit[];
  /** Fassadenton 0–3 und Zufallszahl für kleine Unterschiede; fest je Haus. */
  ton: number;
  saat: number;
}

export const SOCKEL = 8;
export const ETAGE = 34;
const FELD = 44;
const TIEFE = 76;
const MAX_ETAGEN = 10;

/** 2 Wohnungen je Etage bis vier, sonst 3; erst ein sehr großes Haus wird breiter statt immer höher. */
export function wohnungenProEtage(anzahl: number): number {
  if (anzahl <= 4) return 2;
  return Math.max(3, Math.ceil(anzahl / MAX_ETAGEN));
}

/** Stabile Zahl aus der Haus-Id (FNV-1a): dasselbe Haus sieht überall und immer gleich aus. */
export function saatAus(id: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 0x01000193);
  return h >>> 0;
}

export function planeGebaeude(id: string, wohnungen: readonly GebaeudeWohnung[]): Bauplan {
  const saat = saatAus(id);
  const basis = { ton: saat % 4, saat };
  const anzahl = wohnungen.length;

  if (anzahl === 0) {
    return { ...basis, typ: "baustelle", breite: 72, tiefe: 60, hoehe: 0, bloecke: [], einheiten: [] };
  }

  if (anzahl <= 2) {
    const feld = anzahl === 1 ? 72 : 54;
    const breite = feld * anzahl;
    const hoehe = SOCKEL + 2 * 33;
    return {
      ...basis,
      typ: anzahl === 1 ? "einfamilienhaus" : "doppelhaus",
      breite,
      tiefe: 64,
      hoehe,
      bloecke: [{ x0: 0, x1: breite, z0: 0, z1: hoehe }],
      einheiten: wohnungen.map((w, i) => ({
        id: w.id,
        belegt: w.belegt,
        etage: 0,
        geschosse: 2,
        x0: i * feld,
        x1: (i + 1) * feld,
        z0: SOCKEL,
        z1: hoehe,
        amGiebel: i === anzahl - 1,
      })),
    };
  }

  const proEtage = wohnungenProEtage(anzahl);
  const volle = Math.floor(anzahl / proEtage);
  const rest = anzahl % proEtage;
  const breite = proEtage * FELD;
  const dachkante = SOCKEL + volle * ETAGE;
  const bloecke: Block[] = [{ x0: 0, x1: breite, z0: 0, z1: dachkante }];
  if (rest > 0) bloecke.push({ x0: 0, x1: rest * FELD, z0: dachkante, z1: dachkante + ETAGE });

  return {
    ...basis,
    typ: "mehrfamilienhaus",
    breite,
    tiefe: TIEFE,
    hoehe: bloecke[bloecke.length - 1].z1,
    bloecke,
    einheiten: wohnungen.map((w, i) => {
      const etage = Math.floor(i / proEtage);
      const feld = i % proEtage;
      return {
        id: w.id,
        belegt: w.belegt,
        etage,
        geschosse: 1,
        x0: feld * FELD,
        x1: (feld + 1) * FELD,
        z0: SOCKEL + etage * ETAGE,
        z1: SOCKEL + (etage + 1) * ETAGE,
        amGiebel: feld === (etage < volle ? proEtage : rest) - 1,
      };
    }),
  };
}

const vergleich = new Intl.Collator("de-DE", { numeric: true });

/** Etage aus dem Namen; ohne erkennbare Etage zwischen den Obergeschossen und dem Dach. */
export function etageAusName(name: string): number {
  const n = name.toLowerCase();
  if (/keller|souterrain|untergeschoss|\bug\b/.test(n)) return -1;
  if (/erdgeschoss|parterre|\beg\b/.test(n)) return 0;
  const og = /(\d+)\.?\s*(?:og\b|obergeschoss|stock|etage)/.exec(n);
  if (og) return Number(og[1]);
  if (/dach|penthouse|\bdg\b/.test(n)) return 1000;
  return 500;
}

/** Reihenfolge der Wohnungen im Gebäude, von unten links nach oben rechts. Portfolio und Hausansicht nutzen dieselbe. */
export function sortiereFuerGebaeude<T extends { name: string }>(wohnungen: readonly T[]): T[] {
  return [...wohnungen].sort((a, b) => etageAusName(a.name) - etageAusName(b.name) || vergleich.compare(a.name, b.name));
}
