import type { Haus } from "@/lib/data-fetching";

export interface WohnungSimple {
  id: string;
  haus_id?: string | null;
  groesse?: number | null;
}

export interface TenantSimple {
  id?: string;
  name?: string;
  wohnung_id?: string | null;
  einzug?: string | null;
  auszug?: string | null;
  nebenkosten?: Array<{ amount?: number | string; date?: string | number | Date }> | null;
}

export interface FinanceSimple {
  datum?: string | number | Date | null;
  betrag?: number | string | null;
}

export interface OverviewStats {
  totalCosts: number;
  categoryTotals: Record<string, number>;
  housesCoverage: number;
  uncoveredHouses: Haus[];
}

/** Zeitraum der Auswertungen: aktuelles Jahr, Vorjahr oder die letzten fünf Jahre */
export type YearTimeframe = "this" | "last" | "5y";

/** Zeitraum der Verlaufsdiagramme in Jahren */
export type YearSpan = 5 | 10 | 25;

export type PrognosisMode = "real" | "goal";
