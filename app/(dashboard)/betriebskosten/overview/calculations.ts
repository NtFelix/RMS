import type { Haus } from "@/lib/data-fetching";
import type { OptimizedNebenkosten } from "@/types/optimized-betriebskosten";
import { getLatestNebenkostenAmount } from "@/utils/tenant-payment-calculations";
import { formatCurrency } from "@/utils/format";
import { formatCalendarDate } from "./format";
import type { FinanceSimple, PrognosisMode, TenantSimple, WohnungSimple, YearSpan, YearTimeframe } from "./types";

// Auswertungen der Betriebskosten-Übersicht als reine Funktionen: die Karten rufen sie in useMemo auf.

const MS_PER_DAY = 1000 * 60 * 60 * 24;
const UNKNOWN_HOUSE = "Unbekanntes Haus";
const ENERGY_KEYWORDS = ['heiz', 'gas', 'wasser', 'wärme', 'energie'];

function sumPositiveZaehlerkosten(item: OptimizedNebenkosten): number {
  let sum = 0;
  if (item.zaehlerkosten) {
    Object.values(item.zaehlerkosten).forEach((val) => {
      const amount = Number(val || 0);
      if (amount > 0) sum += amount;
    });
  }
  return sum;
}

/** Summe aller positiven Beträge und Zählerkosten einer Abrechnung */
function itemCostFromBetraege(item: OptimizedNebenkosten): number {
  let sum = 0;
  (item.betrag || []).forEach(amount => { if (Number(amount) > 0) sum += Number(amount); });
  return sum + sumPositiveZaehlerkosten(item);
}

/** Wie itemCostFromBetraege, zählt aber nur Beträge, zu denen eine Nebenkostenart existiert */
function itemCostFromArten(item: OptimizedNebenkosten): number {
  const betraege = item.betrag || [];
  let billSum = 0;
  (item.nebenkostenart || []).forEach((_art, idx) => {
    const amount = Number(betraege[idx] || 0);
    if (amount > 0) billSum += amount;
  });
  return billSum + sumPositiveZaehlerkosten(item);
}

function isInTimeframe(startdatum: string | null | undefined, timeframe: YearTimeframe, currentYear: number): boolean {
  if (!startdatum) return true;
  const year = new Date(startdatum).getFullYear();
  if (timeframe === "this") return year === currentYear;
  if (timeframe === "last") return year === currentYear - 1;
  if (timeframe === "5y") return year >= currentYear - 4;
  return true;
}

/** Plausibilitäts-Audit: Ø Kosten pro m² und Monat im Portfolio */
export function computeAuditStats(nebenkosten: OptimizedNebenkosten[], haeuser: Haus[], timeframe: YearTimeframe) {
  const currentYear = new Date().getFullYear();
  const filteredItems = nebenkosten.filter(item => isInTimeframe(item.startdatum, timeframe, currentYear));

  let totalCosts = 0;
  filteredItems.forEach(item => { totalCosts += itemCostFromBetraege(item); });

  const totalArea = haeuser.reduce((sum, h) => {
    let displaySize = 0;
    if (h.groesse && !isNaN(Number(h.groesse))) displaySize = Number(h.groesse);
    return sum + displaySize;
  }, 0);

  const yearsCount = timeframe === "5y" ? 5 : 1;
  const avgMonthlySqmCost = totalArea > 0 ? (totalCosts / totalArea / (12 * yearsCount)) : 0;

  return {
    avgMonthlySqmCost,
    totalCosts,
    count: filteredItems.length
  };
}

function isEnergyCost(art: string): boolean {
  const lower = art.toLowerCase();
  return ENERGY_KEYWORDS.some(keyword => lower.includes(keyword));
}

export interface EnergyTrendPoint {
  year: number;
  energy: number;
  operational: number;
  energyShare: number;
  operationalShare: number;
  displayTotal: string;
}

/** Energie- vs. Betriebskosten je Jahr (langfristiger Trend) */
export function computeEnergyTrend(nebenkosten: OptimizedNebenkosten[], span: YearSpan): EnergyTrendPoint[] {
  const currentYear = new Date().getFullYear();
  const startYear = currentYear - (span - 1);

  const yearlyMap: Record<number, { year: number; energy: number; operational: number }> = {};
  for (let y = startYear; y <= currentYear; y++) {
    yearlyMap[y] = { year: y, energy: 0, operational: 0 };
  }

  nebenkosten.forEach(item => {
    if (!item.startdatum) return;
    const year = new Date(item.startdatum).getFullYear();
    if (year < startYear || year > currentYear) return;

    const betraege = item.betrag || [];
    (item.nebenkostenart || []).forEach((art, idx) => {
      const amount = Number(betraege[idx] || 0);
      if (isEnergyCost(art)) {
        yearlyMap[year].energy += amount;
      } else {
        yearlyMap[year].operational += amount;
      }
    });
  });

  return Object.values(yearlyMap).map(d => {
    const total = d.energy + d.operational;
    return {
      ...d,
      energyShare: total > 0 ? (d.energy / total) * 100 : 0,
      operationalShare: total > 0 ? (d.operational / total) * 100 : 0,
      displayTotal: formatCurrency(total)
    };
  });
}

/** Durchschnittliche Anteile (in %) von Energie- und Betriebskosten über den Zeitraum */
export function computeEnergyAverages(trend: EnergyTrendPoint[]) {
  if (trend.length === 0) return { energy: 0, operational: 0 };

  let totalEnergy = 0;
  let totalOperational = 0;
  let totalAll = 0;
  trend.forEach(d => {
    totalEnergy += d.energy;
    totalOperational += d.operational;
    totalAll += (d.energy + d.operational);
  });

  return {
    energy: totalAll > 0 ? Math.round((totalEnergy / totalAll) * 100) : 0,
    operational: totalAll > 0 ? Math.round((totalOperational / totalAll) * 100) : 0
  };
}

/** Kosten je Haus, umgerechnet auf die Summe der Wohnungsflächen des Hauses */
export function computeHouseAdjustedCosts(nebenkosten: OptimizedNebenkosten[], wohnungen: WohnungSimple[]): Record<string, number> {
  const houseApartmentSizes: Record<string, number> = {};
  wohnungen.forEach((w) => {
    if (w.haus_id) {
      houseApartmentSizes[w.haus_id] = (houseApartmentSizes[w.haus_id] || 0) + (w.groesse || 0);
    }
  });

  const houseAdjustedCosts: Record<string, number> = {};
  nebenkosten.forEach(item => {
    const houseName = item.haus_name || UNKNOWN_HOUSE;
    const sqmCost = itemCostFromArten(item) / (item.gesamt_flaeche || 1);
    const apartmentsAreaSum = houseApartmentSizes[item.haeuser_id] || 0;
    houseAdjustedCosts[houseName] = (houseAdjustedCosts[houseName] || 0) + sqmCost * apartmentsAreaSum;
  });
  return houseAdjustedCosts;
}

/** Gesamtkosten je Haus für den Kostenanteil-Donut, absteigend sortiert */
export function computeHouseShares(nebenkosten: OptimizedNebenkosten[]) {
  const houseCostsMap: Record<string, number> = {};
  let totalAllTimeCosts = 0;

  nebenkosten.forEach(item => {
    const houseName = item.haus_name || UNKNOWN_HOUSE;
    const totalItemCost = itemCostFromArten(item);
    houseCostsMap[houseName] = (houseCostsMap[houseName] || 0) + totalItemCost;
    totalAllTimeCosts += totalItemCost;
  });

  const houseShares = Object.entries(houseCostsMap)
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value);

  return { houseShares, totalAllTimeCosts };
}

function itemYear(item: OptimizedNebenkosten): number {
  if (item.startdatum) {
    const parsedYear = new Date(item.startdatum).getFullYear();
    if (!isNaN(parsedYear)) return parsedYear;
  }
  return new Date().getFullYear();
}

/** Jährliche Kosten je Haus für das Entwicklungs-Diagramm (ohne das allererste Jahr mit Daten) */
export function computeYearlyDevelopment(nebenkosten: OptimizedNebenkosten[], span: YearSpan) {
  if (!nebenkosten || nebenkosten.length === 0) {
    return { yearlyDevelopment: [], houseNames: [] };
  }

  const yearlyHouseMap: Record<number, Record<string, number>> = {};
  const allHouses = new Set<string>();

  nebenkosten.forEach(item => {
    const houseName = item.haus_name || UNKNOWN_HOUSE;
    allHouses.add(houseName);
    const year = itemYear(item);
    if (!yearlyHouseMap[year]) {
      yearlyHouseMap[year] = {};
    }
    yearlyHouseMap[year][houseName] = (yearlyHouseMap[year][houseName] || 0) + itemCostFromArten(item);
  });

  const houseNames = Array.from(allHouses);
  const currentYear = new Date().getFullYear();
  const absoluteFirstYear = Object.keys(yearlyHouseMap).map(Number).sort((a, b) => a - b)[0];

  const years: number[] = [];
  let i = 0;
  while (years.length < span) {
    const year = currentYear - i;
    if (year !== absoluteFirstYear) {
      years.push(year);
    }
    i++;
    if (i > 100) break; // Safety guard
  }
  years.sort((a, b) => a - b);

  const yearlyDevelopment = years.map(year => {
    const dataPoint: Record<string, string | number> = { year: String(year) };
    let yearTotal = 0;
    houseNames.forEach(houseName => {
      const cost = yearlyHouseMap[year]?.[houseName] || 0;
      dataPoint[houseName] = cost;
      yearTotal += cost;
    });
    dataPoint.total = yearTotal;
    return dataPoint;
  });

  return { yearlyDevelopment, houseNames };
}

/** Kostenarten für den Verteilungs-Donut: die fünf größten, der Rest als "Andere" */
export function computeCategoriesData(categoryTotals: Record<string, number>) {
  const raw = Object.entries(categoryTotals).reduce((acc, [name, value]) => {
    if (value > 0) {
      acc.push({ name, value });
    }
    return acc;
  }, [] as { name: string; value: number }[]);

  raw.sort((a, b) => b.value - a.value);

  if (raw.length <= 6) return raw;
  const top5 = raw.slice(0, 5);
  const others = raw.slice(5).reduce((sum, d) => sum + d.value, 0);
  return [...top5, { name: "Andere", value: others }];
}

export type DeadlineStatus = 'green' | 'amber' | 'red' | 'done';

export interface SettlementDeadline {
  id: string;
  houseId: string;
  houseName: string;
  year: number;
  daysRemaining: number;
  status: DeadlineStatus;
  deadlineDate: string;
  isMissing: boolean;
}

function deadlineStatus(daysRemaining: number): DeadlineStatus {
  if (daysRemaining < 0) return 'done';
  if (daysRemaining <= 30) return 'red';
  if (daysRemaining <= 90) return 'amber';
  return 'green';
}

function daysUntil(date: Date, today: Date): number {
  return Math.ceil((date.getTime() - today.getTime()) / MS_PER_DAY);
}

/**
 * Verjährungs-Radar: 12-Monats-Fristen der vorhandenen Abrechnungen plus fehlende Abrechnungen des Vorjahres,
 * dringendste zuerst (abgelaufene am Ende), höchstens vier.
 */
export function computeDeadlines(nebenkosten: OptimizedNebenkosten[], haeuser: Haus[]): SettlementDeadline[] {
  if (!nebenkosten) return [];
  const today = new Date();
  const currentYear = today.getFullYear();
  const lastYear = currentYear - 1;

  const existingSettlementHouseIds = new Set<string>();
  nebenkosten.forEach(item => {
    if (item.enddatum && new Date(item.enddatum).getFullYear() === lastYear) {
      existingSettlementHouseIds.add(item.haeuser_id);
    }
  });

  const existingDeadlines: SettlementDeadline[] = nebenkosten.map(item => {
    let end = new Date();
    if (item.enddatum) {
      const parsedEnd = new Date(item.enddatum);
      if (!isNaN(parsedEnd.getTime())) end = parsedEnd;
    }
    const deadlineDate = new Date(end.getFullYear() + 1, end.getMonth(), end.getDate());
    const daysRemaining = daysUntil(deadlineDate, today);

    return {
      id: item.id,
      houseId: item.haeuser_id,
      houseName: item.haus_name || UNKNOWN_HOUSE,
      year: end.getFullYear(),
      daysRemaining,
      status: deadlineStatus(daysRemaining),
      deadlineDate: formatCalendarDate(deadlineDate),
      isMissing: false
    };
  });

  // Häuser ohne begonnene Abrechnung für das Vorjahr: Frist ist das Ende des laufenden Jahres, immer kritisch
  const missingDeadlineDate = new Date(currentYear, 11, 31);
  const missingDeadlines: SettlementDeadline[] = haeuser
    .filter(h => !existingSettlementHouseIds.has(h.id))
    .map(h => ({
      id: `missing-${h.id}`,
      houseId: h.id,
      houseName: h.name,
      year: lastYear,
      daysRemaining: daysUntil(missingDeadlineDate, today),
      status: 'red',
      deadlineDate: formatCalendarDate(missingDeadlineDate),
      isMissing: true
    }));

  return [...existingDeadlines, ...missingDeadlines].sort((a, b) => {
    // Abgelaufene ans Ende, sonst nach verbleibenden Tagen
    if (a.daysRemaining < 0 && b.daysRemaining >= 0) return 1;
    if (a.daysRemaining >= 0 && b.daysRemaining < 0) return -1;
    return a.daysRemaining - b.daysRemaining;
  }).slice(0, 4);
}

function selectedYearsFor(timeframe: YearTimeframe, currentYear: number): number[] {
  if (timeframe === "this") return [currentYear];
  if (timeframe === "last") return [currentYear - 1];
  return [0, 1, 2, 3, 4].map(offset => currentYear - offset);
}

/** Soll-Vorauszahlungen laut Mietverträgen, anteilig nach Monaten der Mietdauer im jeweiligen Jahr */
function computeGoalPrepayments(tenants: TenantSimple[], selectedYears: number[]): number {
  let total = 0;
  selectedYears.forEach(year => {
    const yearStart = new Date(year, 0, 1);
    const yearEnd = new Date(year, 11, 31);

    tenants.forEach(t => {
      const moveIn = t.einzug ? new Date(t.einzug) : null;
      const moveOut = t.auszug ? new Date(t.auszug) : null;

      // Mieter war in diesem Jahr nicht aktiv
      if (moveIn && moveIn > yearEnd) return;
      if (moveOut && moveOut < yearStart) return;

      // Grob nach Monaten; ohne Einzug gilt der Mieter seit jeher als eingezogen
      const startMonth = (moveIn && moveIn.getFullYear() === year) ? moveIn.getMonth() : 0;
      const endMonth = (moveOut && moveOut.getFullYear() === year) ? moveOut.getMonth() : 11;
      const activeMonthsInYear = Math.max(0, endMonth - startMonth + 1);

      total += getLatestNebenkostenAmount(t.nebenkosten) * activeMonthsInYear;
    });
  });
  return total;
}

/** Tatsächlich verbuchte Zahlungen (Ist) in den gewählten Jahren */
function computeRealPrepayments(finances: FinanceSimple[], selectedYears: number[]): number {
  const years = new Set(selectedYears);
  return finances.reduce((sum, f) => {
    if (!f.datum) return sum;
    if (years.has(new Date(f.datum).getFullYear())) return sum + (Number(f.betrag) || 0);
    return sum;
  }, 0);
}

export interface PrognosisInput {
  nebenkosten: OptimizedNebenkosten[];
  tenants: TenantSimple[];
  finances: FinanceSimple[];
  mode: PrognosisMode;
  timeframe: YearTimeframe;
}

/** Saldo-Prognose: Kosten gegen Soll- oder Ist-Vorauszahlungen im gewählten Zeitraum */
export function computePrognosis({ nebenkosten, tenants, finances, mode, timeframe }: PrognosisInput) {
  if (!nebenkosten) {
    return {
      netBalance: 0,
      totalGoalPrepayments: 0,
      totalRealPrepayments: 0,
      totalActualCosts: 0,
      coveragePct: 0,
      balancePct: 0
    };
  }

  const currentYear = new Date().getFullYear();
  const selectedYears = selectedYearsFor(timeframe, currentYear);
  const totalGoalPrepayments = computeGoalPrepayments(tenants, selectedYears);
  const totalRealPrepayments = computeRealPrepayments(finances, selectedYears);

  let totalActualCosts = 0;
  nebenkosten
    .filter(item => isInTimeframe(item.startdatum, timeframe, currentYear))
    .forEach(item => { totalActualCosts += itemCostFromBetraege(item); });

  const activePrepayments = mode === "goal" ? totalGoalPrepayments : totalRealPrepayments;
  const netBalance = totalActualCosts - activePrepayments;

  // Deckung: Anteil der Kosten, der durch Vorauszahlungen gedeckt ist
  let coveragePct = activePrepayments > 0 ? 100 : 0;
  if (totalActualCosts > 0) {
    coveragePct = Math.min(100, Math.round((activePrepayments / totalActualCosts) * 100));
  }

  // Liquidität: Abstand von 0 in Prozent der Kosten (negativ: Nachzahlung nötig, positiv: Überschuss)
  const balancePct = totalActualCosts > 0
    ? Math.round(((activePrepayments - totalActualCosts) / totalActualCosts) * 100)
    : 0;

  return {
    netBalance,
    totalGoalPrepayments,
    totalRealPrepayments,
    totalActualCosts,
    coveragePct,
    balancePct
  };
}
