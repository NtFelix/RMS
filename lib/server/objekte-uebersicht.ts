import { cache } from "react";
import { mieteProQm } from "@/lib/objekte-auswertung";
import { ladeObjekteBestand } from "@/lib/server/objekte-bestand";

/** Kennzahlen, Filter-Zähler und Namen für den gemeinsamen Rahmen von /haeuser und /wohnungen (Rail, Breadcrumb). */
export interface ObjekteUebersicht {
  /** false: ohne Leserecht oder nach einem Ladefehler; die Rail zeigt dann "–" statt einer falschen Null. */
  verfuegbar: boolean;
  haeuser: number;
  wohnungen: number;
  freieWohnungen: number;
  /** Durchschnittliche Miete pro m² über alle Wohnungen mit Größe; 0 ohne. */
  mieteProQm: number;
  hausFilter: { all: number; full: number; vacant: number };
  wohnungFilter: { all: number; free: number; rented: number };
  /** Namen für die Breadcrumb, nach id. */
  hausNamen: Record<string, string>;
  wohnungNamen: Record<string, string>;
}

export const LEERE_OBJEKTE_UEBERSICHT: ObjekteUebersicht = {
  verfuegbar: false,
  haeuser: 0,
  wohnungen: 0,
  freieWohnungen: 0,
  mieteProQm: 0,
  hausFilter: { all: 0, full: 0, vacant: 0 },
  wohnungFilter: { all: 0, free: 0, rented: 0 },
  hausNamen: {},
  wohnungNamen: {},
};

/**
 * Zahlen und Namen des Rahmens. Summen über Wohnungen gibt es wie in der Häusertabelle auch ohne wohnungen:ansehen,
 * ihre Namen nicht. Fehler führen zu fehlenden Zahlen statt zu einer Fehlerseite: der Rahmen soll die Seite nie
 * blockieren, und das Layout wird auch dann ausgeliefert, wenn die Seite darin umleitet.
 */
export const ladeObjekteUebersicht = cache(async (): Promise<ObjekteUebersicht> => {
  const bestand = await ladeObjekteBestand();
  if (bestand.status !== "ok") return LEERE_OBJEKTE_UEBERSICHT;
  const { haeuser, wohnungen, rechte } = bestand;

  const frei = wohnungen.filter((w) => !w.belegt);
  const hausMitLeerstand = new Set(frei.map((w) => w.hausId));
  // Wie useFilterCounts der Häuser-Seite: "voll belegt" = keine freie Wohnung (auch ein Haus ohne Wohnungen)
  const vacant = haeuser.filter((h) => hausMitLeerstand.has(h.id)).length;

  return {
    verfuegbar: true,
    haeuser: haeuser.length,
    wohnungen: wohnungen.length,
    freieWohnungen: frei.length,
    mieteProQm: mieteProQm(wohnungen) ?? 0,
    hausFilter: { all: haeuser.length, full: haeuser.length - vacant, vacant },
    wohnungFilter: { all: wohnungen.length, free: frei.length, rented: wohnungen.length - frei.length },
    hausNamen: Object.fromEntries(haeuser.map((h) => [h.id, h.name])),
    wohnungNamen: rechte.wohnungenAnsehen ? Object.fromEntries(wohnungen.map((w) => [w.id, w.name])) : {},
  };
});
