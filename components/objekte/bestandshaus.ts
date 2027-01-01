import { planeGebaeude, type Bauplan } from "@/components/houses/gebaeude/bauplan";
import type { ObjekteUebersicht } from "@/lib/server/objekte-uebersicht";

const ZEICHEN_WOHNUNGEN = 3;
type Bestand = Pick<ObjekteUebersicht, "wohnungen" | "freieWohnungen">;

/**
 * Fenster des gezeichneten Hauses: steht für den ganzen Bestand, nicht für ein bestimmtes Haus. Licht brennt etwa im
 * Anteil der belegten Wohnungen; ganz hell nur ohne Leerstand, ganz dunkel nur ohne Mieter.
 */
export function leuchtendeWohnungen({ wohnungen, freieWohnungen }: Bestand): number {
  const belegt = wohnungen - freieWohnungen;
  if (belegt <= 0) return 0;
  if (freieWohnungen === 0) return ZEICHEN_WOHNUNGEN;
  const anteil = Math.round((belegt / wohnungen) * ZEICHEN_WOHNUNGEN);
  return Math.min(ZEICHEN_WOHNUNGEN - 1, Math.max(1, anteil));
}

const HAEUSER = Array.from({ length: ZEICHEN_WOHNUNGEN + 1 }, (_, hell) => ({
  ...planeGebaeude(
    "uebersicht",
    Array.from({ length: ZEICHEN_WOHNUNGEN }, (_, i) => ({ id: `fenster-${i}`, belegt: i < hell })),
  ),
  ton: 1,
}));

/** Bauplan des Hauses in der Kennzahlen-Karte; je Belegungsstufe immer dasselbe Objekt (Gebaeude ist memo). */
export function bestandshaus(bestand: Bestand): Bauplan {
  return HAEUSER[leuchtendeWohnungen(bestand)];
}
