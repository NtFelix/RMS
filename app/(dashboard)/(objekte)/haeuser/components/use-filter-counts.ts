import { useMemo } from "react";
import type { House } from "@/components/tables/house-table";

export interface HouseFilterCounts {
  all: number;
  full: number;
  vacant: number;
}

/** Zähler der Filter-Einträge: dasselbe Prädikat wie in HouseTable. */
export function useFilterCounts(enrichedHaeuser: House[]): HouseFilterCounts {
  return useMemo(() => ({
    all: enrichedHaeuser.length,
    full: enrichedHaeuser.filter((h) => h.freeApartments === 0).length,
    vacant: enrichedHaeuser.filter((h) => (h.freeApartments ?? 0) > 0).length,
  }), [enrichedHaeuser]);
}
