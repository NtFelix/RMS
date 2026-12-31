"use client";

import { useMemo } from "react";
import type { House } from "@/components/tables/house-table";
import { formatPlzOrt } from "@/lib/address";

const safeParseFloat = (val: unknown): number => {
  if (typeof val === "number") return val;
  const str = String(val || "0").trim();
  if (str.includes(",")) {
    return parseFloat(str.replace(/\./g, "").replace(/,/g, "."));
  }
  return parseFloat(str) || 0;
};

export interface HaeuserSummary {
  totalHouses: number;
  totalApartments: number;
  freeApartments: number;
  avgSize: number;
  avgRent: number;
  totalSize: number;
  totalRent: number;
}

export interface FinancialMetrics {
  sollMiete: number;
  istMiete: number;
  leerstandskosten: number;
  vacancyRate: number;
}

export interface EfficiencyListItem {
  id: string;
  name: string;
  size: number;
  rentPerSqm: number;
  percentageOfTarget: number;
  ort?: string | null;
  totalApartments: number;
  freeApartments: number;
}

export interface EfficiencyMetrics {
  portfolioAvg: number;
  highestHouse: { name: string; value: number };
  lowestHouse: { name: string; value: number };
  list: EfficiencyListItem[];
}

export interface HouseFilterCounts {
  all: number;
  full: number;
  vacant: number;
}

function useSummary(enrichedHaeuser: House[]): HaeuserSummary {
  return useMemo(() => {
    const totals = enrichedHaeuser.reduce(
      (acc, h) => {
        const apts = h.totalApartments ?? 0;
        const free = h.freeApartments ?? 0;
        const sizeVal = safeParseFloat(h.size);
        const rentVal = safeParseFloat(h.rent);

        acc.totalApartments += apts;
        acc.freeApartments += free;
        if (!isNaN(sizeVal)) acc.totalSize += sizeVal;
        if (!isNaN(rentVal)) acc.totalRent += rentVal;

        return acc;
      },
      { totalApartments: 0, freeApartments: 0, totalSize: 0, totalRent: 0 }
    );

    const totalHouses = enrichedHaeuser.length;
    const avgSize = totalHouses > 0 ? Math.round(totals.totalSize / totalHouses) : 0;
    const avgRent = totalHouses > 0 ? Math.round(totals.totalRent / totalHouses) : 0;

    return { totalHouses, ...totals, avgSize, avgRent };
  }, [enrichedHaeuser]);
}

function useFinancialMetrics(enrichedHaeuser: House[]): FinancialMetrics {
  return useMemo(() => {
    let totalSollMiete = 0;
    let totalIstMiete = 0;
    let totalLeerstandskosten = 0;

    enrichedHaeuser.forEach(h => {
      const rentNum = safeParseFloat(h.rent);
      const totalApts = h.totalApartments || 0;
      const freeApts = h.freeApartments || 0;

      totalSollMiete += rentNum;
      if (totalApts > 0) {
        const occupiedApts = totalApts - freeApts;
        totalIstMiete += rentNum * (occupiedApts / totalApts);
        totalLeerstandskosten += rentNum * (freeApts / totalApts);
      }
    });

    return {
      sollMiete: totalSollMiete,
      istMiete: totalIstMiete,
      leerstandskosten: totalLeerstandskosten,
      vacancyRate: totalSollMiete > 0 ? (totalLeerstandskosten / totalSollMiete) * 100 : 0
    };
  }, [enrichedHaeuser]);
}

const TARGET_SQM_RENT = 15;

function useEfficiencyMetrics(enrichedHaeuser: House[]): EfficiencyMetrics {
  return useMemo(() => {
    let highestHouse = { name: "N/A", value: 0 };
    let lowestHouse = { name: "N/A", value: Infinity };
    const list: EfficiencyListItem[] = [];

    let totalSqm = 0;
    let totalRent = 0;

    enrichedHaeuser.forEach(h => {
      const sizeNum = safeParseFloat(h.size);
      const rentNum = safeParseFloat(h.rent);

      if (sizeNum > 0 && rentNum > 0) {
        const rentPerSqm = rentNum / sizeNum;
        totalSqm += sizeNum;
        totalRent += rentNum;

        list.push({
          id: h.id,
          name: h.name,
          size: sizeNum,
          rentPerSqm,
          percentageOfTarget: Math.min(Math.round((rentPerSqm / TARGET_SQM_RENT) * 100), 100),
          ort: formatPlzOrt(h.plz, h.ort),
          totalApartments: h.totalApartments || 0,
          freeApartments: h.freeApartments || 0
        });

        if (rentPerSqm > highestHouse.value) {
          highestHouse = { name: h.name, value: rentPerSqm };
        }
        if (rentPerSqm < lowestHouse.value) {
          lowestHouse = { name: h.name, value: rentPerSqm };
        }
      }
    });

    const portfolioAvg = totalSqm > 0 ? totalRent / totalSqm : 0;
    if (lowestHouse.value === Infinity) {
      lowestHouse = { name: "N/A", value: 0 };
    }

    list.sort((a, b) => b.rentPerSqm - a.rentPerSqm);

    return {
      portfolioAvg,
      highestHouse,
      lowestHouse,
      list: list.slice(0, 8)
    };
  }, [enrichedHaeuser]);
}

// Zähler der Filter-Einträge: dasselbe Prädikat wie in HouseTable
function useFilterCounts(enrichedHaeuser: House[]): HouseFilterCounts {
  return useMemo(() => ({
    all: enrichedHaeuser.length,
    full: enrichedHaeuser.filter((h) => h.freeApartments === 0).length,
    vacant: enrichedHaeuser.filter((h) => (h.freeApartments ?? 0) > 0).length,
  }), [enrichedHaeuser]);
}

/** Kennzahlen der Häuser-Seite (Rail, Filter-Zähler, Übersicht), abgeleitet aus der Häuserliste. */
export function useHaeuserMetrics(enrichedHaeuser: House[]) {
  const summary = useSummary(enrichedHaeuser);
  const financialMetrics = useFinancialMetrics(enrichedHaeuser);
  const efficiencyMetrics = useEfficiencyMetrics(enrichedHaeuser);
  const filterCounts = useFilterCounts(enrichedHaeuser);
  return { summary, financialMetrics, efficiencyMetrics, filterCounts };
}
