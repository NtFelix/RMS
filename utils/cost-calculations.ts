/**
 * Enhanced cost calculation functions for date-based Betriebskosten system
 */

import type { Mieter } from "@/lib/types";
import { calculateTenantOccupancy, isIsoDateOnly, toIsoDateOnly } from "./date-calculations";
import { computeWgFactorsByTenant, groupTenantsByApartment } from "./wg-cost-calculations";
import { isRechenbasis360, calculateTenantRechentage, type Rechenbasis } from "./rechentage";

type AmountDistribution = Record<string, { amount: number }>;

/**
 * Sum of physical apartment areas, counting each apartment once even when it has
 * several (WG or sequential) tenants. Fallback when the house area (gesamtFlaeche) is unknown.
 */
export function sumUniqueApartmentAreas(tenants: Mieter[]): number {
  let sum = 0;
  for (const group of groupTenantsByApartment(tenants).values()) {
    sum += group[0].Wohnungen?.groesse || 0;
  }
  return sum;
}

/**
 * Apartments for 'pro Wohnung': the house's count (vacant ones included), but never fewer than
 * the apartments the tenants live in, so a stale house count can't over-bill.
 */
export function effectiveApartmentCount(totalApartmentCount: number | null | undefined, tenants: Mieter[]): number {
  const tenantApartments = new Set(tenants.filter(tenant => tenant.wohnung_id).map(tenant => tenant.wohnung_id));
  return Math.max(totalApartmentCount || 0, tenantApartments.size);
}

/**
 * Calculate cost distribution based on area (pro Flaeche) with day-based weighting
 */

export function calculateProFlächeDistribution(
  tenants: Mieter[],
  totalCost: number,
  startdatum: string,
  enddatum: string,
  totalHouseArea?: number,
  // Precomputed computeWgFactorsByTenant(tenants, startdatum, enddatum, rechenbasis); pass it when
  // distributing several cost items over the same tenants to avoid recomputing it.
  wgFactors?: Record<string, number>,
  rechenbasis?: Rechenbasis
): AmountDistribution {
  const factors = wgFactors ?? computeWgFactorsByTenant(tenants, startdatum, enddatum, rechenbasis);

  // Each tenant's share of their apartment, splitting every day equally among the
  // co-tenants active that day (vacant days belong to no one). The factors of one
  // apartment sum to its occupied-day ratio (<= 1), so area × factor never stacks
  // the apartment's area for WG or sequential tenants.
  const areaOf = (tenant: Mieter) => tenant.Wohnungen?.groesse || 0;
  const totalWeightedArea = tenants.reduce((sum, t) => sum + areaOf(t) * (factors[t.id] || 0), 0);

  const denominator = totalHouseArea !== undefined && totalHouseArea !== null
    ? (totalHouseArea > 0 ? totalHouseArea : totalWeightedArea)
    : totalWeightedArea;

  return distributeByApartmentWeight(tenants, totalCost, areaOf, denominator, factors);
}

/**
 * Apartment cost (weight ÷ denominator × totalCost) allocated by each tenant's day share
 * (WG factor). Shared by the pro Fläche (weight = area) and pro Wohnung (weight = 1) keys.
 */
function distributeByApartmentWeight(
  tenants: Mieter[],
  totalCost: number,
  weightOf: (tenant: Mieter) => number,
  denominator: number,
  wgFactors: Record<string, number>
): AmountDistribution {
  const distribution: AmountDistribution = {};

  tenants.forEach(tenant => {
    distribution[tenant.id] = {
      amount: denominator > 0 ? (weightOf(tenant) / denominator) * totalCost * (wgFactors[tenant.id] || 0) : 0
    };
  });

  return distribution;
}


/** ISO date (`YYYY-MM-DD`) shifted by whole days. Pure UTC calendar arithmetic, so no time zone or DST shift can move the day. */
function shiftIsoDate(iso: string, days: number): string {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/**
 * The stay of a tenant cut to the days from `von` to `bis` (ISO, inclusive, `null` = open). The result is a pseudo tenant
 * for `daysOf`, so both calculation bases (calendar days, Rechentage) treat the cut like a move-in / move-out date. `null`
 * if nothing is left. A tenant without move-in stays as it is (it counts 0 days anyway).
 */
function cutStay(stay: Mieter, von: string | null, bis: string | null): Mieter | null {
  if (!stay.einzug || (von === null && bis === null)) return stay;
  const einzug = toIsoDateOnly(stay.einzug);
  const auszug = stay.auszug ? toIsoDateOnly(stay.auszug) : null;
  const neuerEinzug = von !== null && einzug < von ? von : einzug;
  const neuerAuszug = bis !== null && (auszug === null || auszug > bis) ? bis : auszug;
  if (neuerAuszug !== null && neuerEinzug > neuerAuszug) return null;
  return { ...stay, einzug: neuerEinzug, auszug: neuerAuszug };
}

/** Valid entries of a person count history, ascending by date (invalid entries are ignored, never guessed). */
function normalisierterPersonenVerlauf(verlauf: Mieter["personenzahl_verlauf"]): { gueltig_ab: string; anzahl: number }[] {
  if (!Array.isArray(verlauf)) return [];
  return verlauf
    .filter(eintrag => typeof eintrag?.gueltig_ab === "string" && isIsoDateOnly(eintrag.gueltig_ab) && Number.isFinite(eintrag.anzahl) && eintrag.anzahl >= 0)
    .sort((a, b) => a.gueltig_ab.localeCompare(b.gueltig_ab));
}

/**
 * Calculate cost distribution per person (pro Mieter) with day-based weighting: every person counts its days (Personentage).
 *
 * Persons per tenant:
 *  - without `personenzahl_verlauf`: every tenant row counts as one person; a merged tenancy (`personen_zeitraeume`, a couple with
 *    one contract) counts the days of each merged row. The behaviour before the person count feature.
 *  - with `personenzahl_verlauf` (entered "Personen im Haushalt" of the tenancy): the history is applied by segment. Before the first
 *    entry the rows count as above, but only the days of that segment. From an entry's date until the day before the next one (the
 *    last one is open) the days of the tenant inside the segment count `anzahl` times (0 = nobody). The days of the tenant stay the
 *    move-in to move-out of the tenant (of a merged tenancy: earliest move-in to latest move-out), so the history never extends a stay.
 */
export function calculateProMieterDistribution(
  tenants: Mieter[],
  totalCost: number,
  startdatum: string,
  enddatum: string,
  rechenbasis?: Rechenbasis
): AmountDistribution {
  const distribution: AmountDistribution = {};
  const is360 = isRechenbasis360({ rechenbasis });

  // Calculate total occupancy days (Rechentage on the 360-day basis) across all tenants
  let totalOccupancyDays = 0;
  const tenantOccupancies: Array<{
    tenant: Mieter;
    occupancyDays: number;
  }> = [];

  const daysOf = (stay: Mieter | null) => stay === null ? 0 : is360
    ? calculateTenantRechentage(stay, startdatum, enddatum).rechentage
    : calculateTenantOccupancy(stay, startdatum, enddatum).occupancyDays;

  // Person-days of the tenant rows (merged tenancy: every merged row), cut to the given days
  const rowDays = (tenant: Mieter, von: string | null, bis: string | null): number =>
    tenant.personen_zeitraeume?.length
      ? tenant.personen_zeitraeume.reduce((sum, stay) => sum + daysOf(cutStay({ ...tenant, einzug: stay.einzug, auszug: stay.auszug }, von, bis)), 0)
      : daysOf(cutStay(tenant, von, bis));

  tenants.forEach(tenant => {
    const verlauf = normalisierterPersonenVerlauf(tenant.personenzahl_verlauf);
    let occupancyDays: number;
    if (verlauf.length === 0) {
      occupancyDays = rowDays(tenant, null, null);
    } else {
      // Before the first entry: the rows count as before the feature
      occupancyDays = rowDays(tenant, null, shiftIsoDate(verlauf[0].gueltig_ab, -1));
      verlauf.forEach((eintrag, index) => {
        if (eintrag.anzahl === 0) return;
        const bis = index + 1 < verlauf.length ? shiftIsoDate(verlauf[index + 1].gueltig_ab, -1) : null;
        occupancyDays += eintrag.anzahl * daysOf(cutStay(tenant, eintrag.gueltig_ab, bis));
      });
    }
    totalOccupancyDays += occupancyDays;
    tenantOccupancies.push({ tenant, occupancyDays });
  });

  tenantOccupancies.forEach(({ tenant, occupancyDays }) => {
    const amount = totalOccupancyDays > 0 ? (occupancyDays / totalOccupancyDays) * totalCost : 0;

    distribution[tenant.id] = { amount };
  });

  return distribution;
}

/**
 * Calculate cost distribution per apartment (pro Wohnung) with day-based weighting
 */
export function calculateProWohnungDistribution(
  tenants: Mieter[],
  totalCost: number,
  startdatum: string,
  enddatum: string,
  // Apartments in the house, including ones vacant all period (like totalHouseArea for pro Fläche)
  totalApartmentCount?: number,
  // Precomputed computeWgFactorsByTenant(tenants, startdatum, enddatum, rechenbasis); pass it when
  // distributing several cost items over the same tenants to avoid recomputing it.
  wgFactors?: Record<string, number>,
  rechenbasis?: Rechenbasis
): AmountDistribution {
  // Tenants without an apartment can't be billed per apartment
  const apartmentTenants = tenants.filter(tenant => tenant.wohnung_id);
  const apartmentCount = effectiveApartmentCount(totalApartmentCount, apartmentTenants);
  const factors = wgFactors ?? computeWgFactorsByTenant(tenants, startdatum, enddatum, rechenbasis);

  // Every apartment gets the same share, split by day among the co-tenants active that day
  // (WG or sequential tenants). The factors of one apartment sum to its occupied-day ratio,
  // so a WG never counts as several apartments and the landlord bears vacant days.
  return distributeByApartmentWeight(apartmentTenants, totalCost, () => 1, apartmentCount, factors);
}