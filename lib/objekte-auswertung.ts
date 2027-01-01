import type { BestandWohnung, ObjekteRechte } from "@/lib/server/objekte-bestand";

/** Auswertung über Häuser und Wohnungen (/objekte?tab=overview), auf dem Server berechnet und fertig zum Anzeigen. */
export interface Auswertung {
  gesamt: Summe;
  /** null ohne haeuser:ansehen */
  haeuser: AuswertungHaus[] | null;
  /** null ohne wohnungen:ansehen */
  wohnungen: { groessen: Groessenklasse[]; ohneGroesse: number; leerstand: LeereWohnung[] } | null;
}

export interface Summe {
  wohnungen: number;
  belegt: number;
  /** Miete aller Wohnungen im Monat, auch der leeren */
  soll: number;
  /** Miete der leeren Wohnungen */
  leerstand: number;
  /** Summe der Wohnungsgrößen; die eigene Größe eines Hauses kann davon abweichen und zählt hier nicht */
  flaeche: number;
  /** null, solange keine Wohnung eine Größe hat */
  proQm: number | null;
}

export interface AuswertungHaus extends Summe {
  /** null: Wohnungen, die keinem Haus zugeordnet sind */
  id: string | null;
  name: string;
  ort: string | null;
  /** Leer ohne wohnungen:ansehen */
  einheiten: { id: string; name: string; groesse: number; miete: number; belegt: boolean }[];
}

export interface Groessenklasse {
  name: string;
  anzahl: number;
  proQm: number | null;
}

export interface LeereWohnung {
  id: string;
  name: string;
  hausId: string | null;
  hausName: string | null;
  miete: number;
}

/** So viele leere Wohnungen nennt die Auswertung einzeln, die teuersten zuerst. */
export const LEERSTAND_EINZELN = 5;

const GROESSEN = [
  { name: "unter 45 m²", bis: 45 },
  { name: "45–75 m²", bis: 75 },
  { name: "75–100 m²", bis: 100 },
  { name: "ab 100 m²", bis: Infinity },
];

type Einheit = Pick<BestandWohnung, "groesse" | "miete">;

const summe = <T,>(liste: readonly T[], wert: (eintrag: T) => number) => liste.reduce((s, eintrag) => s + wert(eintrag), 0);

/** Miete geteilt durch Fläche; Wohnungen ohne Größe zählen auf beiden Seiten nicht mit. */
export function mieteProQm(wohnungen: readonly Einheit[]): number | null {
  const mitGroesse = wohnungen.filter((w) => w.groesse > 0);
  return mitGroesse.length > 0 ? summe(mitGroesse, (w) => w.miete) / summe(mitGroesse, (w) => w.groesse) : null;
}

function summiere(wohnungen: readonly BestandWohnung[]): Summe {
  return {
    wohnungen: wohnungen.length,
    belegt: wohnungen.filter((w) => w.belegt).length,
    soll: summe(wohnungen, (w) => w.miete),
    leerstand: summe(wohnungen, (w) => (w.belegt ? 0 : w.miete)),
    flaeche: summe(wohnungen, (w) => w.groesse),
    proQm: mieteProQm(wohnungen),
  };
}

export function berechneAuswertung(
  haeuser: readonly { id: string; name: string; ort: string | null }[],
  wohnungen: readonly BestandWohnung[],
  rechte: ObjekteRechte,
): Auswertung {
  const jeHaus = new Map<string | null, BestandWohnung[]>(haeuser.map((h) => [h.id, []]));
  for (const w of wohnungen) {
    // Ein Haus, das nicht geladen ist, zählt wie keines: sonst fehlte die Wohnung in der Tabelle, aber nicht in der Summe
    const schluessel = w.hausId !== null && jeHaus.has(w.hausId) ? w.hausId : null;
    const liste = jeHaus.get(schluessel);
    if (liste) liste.push(w);
    else jeHaus.set(schluessel, [w]);
  }

  const zeile = (id: string | null, name: string, ort: string | null): AuswertungHaus => {
    const eigene = jeHaus.get(id) ?? [];
    return {
      id,
      name,
      ort,
      ...summiere(eigene),
      einheiten: rechte.wohnungenAnsehen
        ? eigene
            .map((w) => ({ id: w.id, name: w.name, groesse: w.groesse, miete: w.miete, belegt: w.belegt }))
            .sort((a, b) => a.name.localeCompare(b.name, "de-DE", { numeric: true }))
        : [],
    };
  };

  const hausNamen = new Map(haeuser.map((h) => [h.id, h.name]));
  const mitGroesse = wohnungen.filter((w) => w.groesse > 0);

  return {
    gesamt: summiere(wohnungen),
    haeuser: rechte.haeuserAnsehen
      ? [
          ...haeuser.map((h) => zeile(h.id, h.name, h.ort)),
          ...(jeHaus.has(null) ? [zeile(null, "Ohne Haus", null)] : []),
        ]
      : null,
    wohnungen: rechte.wohnungenAnsehen
      ? {
          groessen: GROESSEN.map(({ name, bis }, i) => {
            const ab = i === 0 ? 0 : GROESSEN[i - 1].bis;
            const klasse = mitGroesse.filter((w) => w.groesse >= ab && w.groesse < bis);
            return { name, anzahl: klasse.length, proQm: mieteProQm(klasse) };
          }),
          ohneGroesse: wohnungen.length - mitGroesse.length,
          leerstand: wohnungen
            .filter((w) => !w.belegt)
            .sort((a, b) => b.miete - a.miete)
            .slice(0, LEERSTAND_EINZELN)
            .map((w) => ({
              id: w.id,
              name: w.name,
              hausId: w.hausId,
              hausName: (w.hausId && hausNamen.get(w.hausId)) || null,
              miete: w.miete,
            })),
        }
      : null,
  };
}
