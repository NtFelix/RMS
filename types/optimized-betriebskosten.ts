/**
 * Optimized TypeScript types for betriebskosten performance optimization
 * 
 * These types support the new database functions and optimized data structures
 * as defined in the betriebskosten-performance-optimization spec.
 * 
 * Key improvements:
 * - OptimizedNebenkosten: Includes pre-calculated house metrics to eliminate O(n) database calls
 * - WasserzaehlerModalData: Structured data for efficient modal loading
 * - AbrechnungModalData: Consolidated data for Abrechnung modal operations
 * 
 * @see .kiro/specs/betriebskosten-performance-optimization/design.md
 */

import type { Nebenkosten, Mieter, Zaehler, ZaehlerAblesung, Rechnung, Finanzen, HaeuserAddress } from "@/lib/types";
import type { Rechenbasis } from "@/utils/rechentage";

/**
 * OptimizedNebenkosten extends the existing Nebenkosten type with calculated fields
 * returned by the get_nebenkosten_with_metrics database function.
 * This eliminates the need for individual getHausGesamtFlaeche calls.
 */
export type OptimizedNebenkosten = {
  // Existing database fields (unchanged from Nebenkosten table)
  id: string;
  startdatum: string; // ISO date string (YYYY-MM-DD)
  enddatum: string;   // ISO date string (YYYY-MM-DD)
  nebenkostenart: string[] | null;
  betrag: number[] | null;
  berechnungsart: string[] | null;
  zaehlerkosten: Record<string, number> | null; // JSONB: { [zaehlerTyp]: cost }
  zaehlerverbrauch: Record<string, number> | null; // JSONB: { [zaehlerTyp]: usage }
  haeuser_id: string;
  erstellt_von: string;

  // Calculated fields returned by database function (not stored in tables)
  haus_name: string;
  gesamt_flaeche: number;
  anzahl_wohnungen: number;
  anzahl_mieter: number;

  // Compatibility fields for existing components
  Haeuser?: HaeuserAddress | null;
  gesamtFlaeche?: number;
  anzahlWohnungen?: number;
  anzahlMieter?: number;
  vorauszahlungs_art?: 'soll' | 'ist';
  rechenbasis?: Rechenbasis;
};

/**
 * MeterModalData represents the structured data returned by the
 * get_meter_modal_data database function for efficient modal loading.
 * This replaces multiple separate server action calls with a single database function call.
 */
export type MeterModalData = {
  mieter_id: string;
  mieter_name: string;
  wohnung_name: string;
  wohnung_groesse: number;
  meter_id: string;
  meter_type: string;
  custom_id: string | null;
  current_reading: {
    ablese_datum: string | null;
    zaehlerstand: number | null;
    verbrauch: number | null;
  } | null;
  previous_reading: {
    ablese_datum: string;
    zaehlerstand: number;
    verbrauch: number;
  } | null;
};

/**
 * AbrechnungModalData represents the structured data returned by the
 * get_abrechnung_modal_data database function for efficient Abrechnung modal loading.
 * This consolidates all required data for the modal into a single database call.
 */
export type AbrechnungModalData = {
  nebenkosten_data: Nebenkosten;  // From existing Nebenkosten table
  tenants: Mieter[];              // From existing Mieter table
  rechnungen: Rechnung[];         // From existing Rechnungen table
  meters: Zaehler[];        // From Zaehler table (generic)
  readings: ZaehlerAblesung[];     // From Zaehler_Ablesungen table (generic)
  actualPayments?: Finanzen[];    // Actual financial entries if in IST mode
  houseApartments?: HouseApartment[]; // All apartments of the house, vacant ones included
  ladefehler?: AbrechnungLadefehler[]; // Tenancy data that is missing in this calculation (only set when something failed)
};

/**
 * Why the tenancy data of an Abrechnung (shared tenancies, contract areas) is missing or incomplete. The calculation still
 * runs without it, so the UI must show it: the amounts can be wrong. Texts: `ladefehlerHinweise`.
 */
export type AbrechnungLadefehler =
  | "ZEITRAUM_UNGUELTIG"
  | "ZUORDNUNG_NICHT_GELADEN"
  | "FLAECHE_NICHT_GELADEN"
  | "RESTFLAECHE_NICHT_GELADEN"
  | "GRUPPIERUNG_FEHLER"
  | "CLIENT";

/** An apartment of the house, as needed for vacancy costs */
export type HouseApartment = {
  id: string;
  name: string;
  groesse: number | null;
};

/**
 * Response type for optimized server actions that use database functions
 */
export type OptimizedActionResponse<T> = {
  success: boolean;
  data?: T;
  message?: string;
};

/**
 * Answer of getMeterModalDataAction. Without mieter:ansehen (or if that check failed) `data` is empty and
 * `tenantAccess: false` says that this is "no access" and not "no tenants"; `permissionCheckFailed: true` is added
 * only if the check itself failed (see withheldTenantFields in lib/tenant-view-access).
 */
export type MeterModalResponse = OptimizedActionResponse<MeterModalData[]> & {
  tenantAccess?: false;
  permissionCheckFailed?: true;
};

/**
 * Parameters for the get_nebenkosten_with_metrics database function
 */
export type GetNebenkostenWithMetricsParams = {
  erstellt_von: string;
};

/**
 * Parameters for the get_meter_modal_data database function
 */
export type GetMeterModalDataParams = {
  nebenkosten_id: string;
  erstellt_von: string;
  meter_types?: string[];
};

/**
 * Parameters for the get_abrechnung_modal_data database function
 */
export type GetAbrechnungModalDataParams = {
  nebenkosten_id: string;
  erstellt_von: string;
};

/**
 * Utility type for safe RPC calls to database functions
 */
export type SafeRpcCallResult<T> = {
  success: boolean;
  data?: T;
  message?: string;
};

/**
 * Enhanced WasserzaehlerFormEntry that includes additional data from optimized queries
 */
export type OptimizedWasserzaehlerFormEntry = {
  mieter_id: string;
  mieter_name: string;
  wohnung_name: string;
  wohnung_groesse: number;
  ablese_datum: string | null;
  zaehlerstand: number | string;
  verbrauch: number | string;
  previous_reading?: {
    ablese_datum: string;
    zaehlerstand: number;
    verbrauch: number;
  } | null;
};

/**
 * Enhanced form data structure for optimized Wasserzähler operations
 */
export type OptimizedWasserzaehlerFormData = {
  entries: OptimizedWasserzaehlerFormEntry[];
  nebenkosten_id: string;
};

/**
 * Type guard to check if data is OptimizedNebenkosten
 */
export function isOptimizedNebenkosten(data: any): data is OptimizedNebenkosten {
  return (
    data !== null &&
    data !== undefined &&
    typeof data === 'object' &&
    typeof data.id === 'string' &&
    typeof data.haus_name === 'string' &&
    typeof data.gesamt_flaeche === 'number' &&
    typeof data.anzahl_wohnungen === 'number' &&
    typeof data.anzahl_mieter === 'number'
  );
}

/**
 * Type guard to check if data is MeterModalData
 */
export function isMeterModalData(data: any): data is MeterModalData {
  return (
    data !== null &&
    data !== undefined &&
    typeof data === 'object' &&
    typeof data.mieter_id === 'string' &&
    typeof data.mieter_name === 'string' &&
    typeof data.wohnung_name === 'string' &&
    typeof data.wohnung_groesse === 'number' &&
    typeof data.meter_id === 'string'
  );
}

/**
 * Type guard to check if data is AbrechnungModalData
 */
export function isAbrechnungModalData(data: any): data is AbrechnungModalData {
  return (
    data !== null &&
    data !== undefined &&
    typeof data === 'object' &&
    data.nebenkosten_data !== null &&
    data.nebenkosten_data !== undefined &&
    typeof data.nebenkosten_data === 'object' &&
    Array.isArray(data.tenants) &&
    Array.isArray(data.rechnungen) &&
    Array.isArray(data.meters) && // Updated check
    Array.isArray(data.readings) // Updated check
  );
}

// ============================================================================
// ENHANCED ABRECHNUNG CALCULATION TYPES
// ============================================================================

/**
 * Detailed cost breakdown for operating costs (excluding water)
 */
export type OperatingCostBreakdown = {
  costItems: Array<{
    costName: string;
    totalCostForItem: number;
    calculationType: string;
    tenantShare: number;
    pricePerSqm?: number;
    distributionBasis?: string | number;
  }>;
  totalCost: number;
};

/**
 * Meter cost calculation details
 */
export type MeterCostBreakdown = {
  totalBuildingMeterCost: number;
  totalBuildingConsumption: number;
  pricePerUnit: number;
  tenantConsumption: number;
  totalCost: number;
  meterReading?: {
    previousReading: number;
    currentReading: number;
    consumptionPeriod: string;
  };
};

/**
 * Prepayment calculation with monthly breakdown
 */
export type PrepaymentBreakdown = {
  monthlyPayments: Array<{
    month: string;
    amount: number;
    isActiveMonth: boolean;
    occupancyPercentage: number;
  }>;
  totalPrepayments: number;
  averageMonthlyPayment: number;
  /**
   * Number of occupied months for which no prepayment schedule entry was found.
   * Only relevant in 'scheduled' mode. > 0 means the billing statement
   * may be incomplete because contract data is missing for those months.
   */
  missingScheduleMonths?: number;
};

/**
 * Occupancy calculation result
 */
export type OccupancyCalculation = {
  percentage: number;
  daysOccupied: number;
  daysInPeriod: number;
  moveInDate?: string;
  moveOutDate?: string;
  effectivePeriodStart: string;
  effectivePeriodEnd: string;
  /**
   * Set on the 360-day basis ('360_tage'). daysOccupied and daysInPeriod are then Rechentage
   * (e.g. 75 of 360), and effectivePeriodStart/End are the rounded, billed days.
   */
  rechentage?: RechentageDetails;
};

/**
 * How a tenant's Rechentage came about, for the rounding note in the dialog and the PDF
 * (a settlement must explain its distribution key, BGH VIII ZR 84/07).
 */
export type RechentageDetails = {
  rechentage: number;
  totalRechentage: number;
  /** Inclusive calendar days the Rechentage stand for; empty when rechentage is 0 */
  billedFromIso: string;
  billedToIso: string;
  /** Whether rounding moved the move-in / move-out date */
  einzugGerundet: boolean;
  auszugGerundet: boolean;
  /** Rounded move-in (first billed day) / move-out (last billed day), when inside the period */
  einzugGerundetIso?: string;
  auszugGerundetIso?: string;
};

/**
 * Complete calculation result for a single tenant
 */
export type TenantCalculationResult = {
  tenantId: string;
  tenantName: string;
  apartmentName: string;
  apartmentSize: number;
  occupancyPercentage: number;
  daysOccupied: number;
  daysInPeriod: number;
  operatingCosts: OperatingCostBreakdown;
  meterCosts: MeterCostBreakdown;
  totalCosts: number;
  prepayments: PrepaymentBreakdown;
  finalSettlement: number;
  recommendedPrepayment?: number;
  /** Set on the 360-day basis; daysOccupied / daysInPeriod are then Rechentage */
  rechentage?: RechentageDetails;
};

/**
 * Summary statistics for all tenant calculations
 */
export type AbrechnungSummary = {
  totalTenants: number;
  totalOperatingCosts: number;
  totalMeterCosts: number;
  totalPrepayments: number;
  totalSettlements: number;
  averageSettlement: number;
  tenantsWithRefund: number;
  tenantsWithAdditionalPayment: number;
};

/**
 * Complete result of the abrechnung calculation process
 */
export type AbrechnungCalculationResult = {
  nebenkostenId: string;
  calculationDate: string;
  billingPeriod: {
    startDate: string;
    endDate: string;
  };
  propertyInfo: {
    houseName: string;
    totalArea: number;
    apartmentCount: number;
  };
  tenantCalculations: TenantCalculationResult[];
  summary: AbrechnungSummary;
  calculationOptions: {
    includeRecommendations?: boolean;
    validateWaterReadings?: boolean;
    calculateMonthlyBreakdown?: boolean;
    prepaymentMode?: 'scheduled' | 'actual';
  };
};

/**
 * Validation result for calculation input data
 */
export type CalculationValidationResult = {
  isValid: boolean;
  errors: string[];
  warnings: string[];
};

/**
 * Parameters for enhanced abrechnung calculation
 */
export type AbrechnungCalculationOptions = {
  includeRecommendations?: boolean;
  validateWaterReadings?: boolean;
  calculateMonthlyBreakdown?: boolean;
  generatePdfPreview?: boolean;
  saveCalculationResults?: boolean;
  prepaymentMode?: 'scheduled' | 'actual';
};

/**
 * Type guard to check if data is TenantCalculationResult
 */
export function isTenantCalculationResult(data: any): data is TenantCalculationResult {
  return (
    data !== null &&
    data !== undefined &&
    typeof data === 'object' &&
    typeof data.tenantId === 'string' &&
    typeof data.tenantName === 'string' &&
    typeof data.totalCosts === 'number' &&
    typeof data.finalSettlement === 'number' &&
    data.operatingCosts !== null &&
    data.meterCosts !== null &&
    data.prepayments !== null
  );
}

/**
 * Type guard to check if data is AbrechnungCalculationResult
 */
export function isAbrechnungCalculationResult(data: any): data is AbrechnungCalculationResult {
  return (
    data !== null &&
    data !== undefined &&
    typeof data === 'object' &&
    typeof data.nebenkostenId === 'string' &&
    typeof data.calculationDate === 'string' &&
    data.billingPeriod !== null &&
    data.propertyInfo !== null &&
    Array.isArray(data.tenantCalculations) &&
    data.summary !== null
  );
}