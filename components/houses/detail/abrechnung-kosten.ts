import { sumAllZaehlerValues } from "@/lib/zaehler-utils";
import type { OptimizedNebenkosten } from "@/types/optimized-betriebskosten";
import { datum } from "./format";

/** Kostenarten, Zählerkosten und Summe einer Abrechnung. */
export function abrechnungKosten(abrechnung: OptimizedNebenkosten) {
  const betraege = (abrechnung.betrag ?? []).map((b) => Number(b) || 0);
  const zaehlerkosten = sumAllZaehlerValues(abrechnung.zaehlerkosten);
  const gesamt = betraege.reduce((summe, b) => summe + b, 0) + zaehlerkosten;
  const flaeche = Number(abrechnung.gesamt_flaeche) || 0;
  return { betraege, zaehlerkosten, gesamt, proQm: flaeche > 0 ? gesamt / flaeche : null };
}

/** "01.04.2025 – 31.03.2026" */
export const abrechnungZeitraum = (a: OptimizedNebenkosten) => `${datum(a.startdatum)} – ${datum(a.enddatum)}`;
