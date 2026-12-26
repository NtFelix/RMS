"use client"

/**
 * AbrechnungModal - Optimized for performance
 * 
 * This modal has been optimized to use pre-loaded data from the get_abrechnung_modal_data
 * database function, eliminating individual data fetching calls within the modal.
 * 
 * Key optimizations:
 * - Uses pre-structured data passed via props (tenants, rechnungen, wasserzaehlerReadings)
 * - Eliminates redundant API calls during modal initialization
 * - Processes data efficiently using memoized calculations
 * 
 * @see .kiro/specs/betriebskosten-performance-optimization/tasks.md - Task 8
 */

import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { ExportAbrechnungDropdown } from "@/components/abrechnung/export-abrechnung-dropdown";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"; // Added Card imports
import { HoverCard, HoverCardTrigger, HoverCardContent } from "@/components/ui/hover-card";
import { CustomCombobox, ComboboxOption } from "@/components/ui/custom-combobox";
import type { Nebenkosten, Mieter, Wohnung, Rechnung, Zaehler, ZaehlerAblesung } from "@/lib/types";
import { GERMAN_MONTHS } from "@/lib/constants";
import { WATER_METER_TYPES } from "@/lib/zaehler-types";
import { sumZaehlerValues } from "@/lib/zaehler-utils";
import { getTenantMeterCost } from "@/utils/water-cost-calculations";
import { useEffect, useState, useMemo, useRef } from "react"; // Import useEffect, useState, useMemo, and useRef
import { useToast } from "@/hooks/use-toast";
import { FileDown, Droplet, Landmark, CheckCircle2, AlertCircle, ChevronDown, Archive, Wallet, Coins, Scale } from 'lucide-react'; // Added Wallet, Coins, Scale icons
import { Progress } from "@/components/ui/progress";
import { format } from "date-fns";
import { de } from "date-fns/locale";
import { usePostHog } from "posthog-js/react";

// Function to fetch customer billing address
const fetchCustomerBillingAddress = async () => {
  try {
    const response = await fetch('/api/stripe/customer');
    if (!response.ok) {
      throw new Error('Failed to fetch customer data');
    }
    const data = await response.json();
    return data.customer?.address || null;
  } catch (error) {
    console.error('Error fetching billing address:', error);
    return null;
  }
};
import { isoToGermanDate } from "@/utils/date-calculations"; // New import for number formatting

import { analysiereWgVerteilung, computeWgFactorsByTenant, getApartmentOccupants, type WgVerteilungJeWohnung } from "@/utils/wg-cost-calculations";
import { wgVerteilungHinweise } from "@/utils/vertragsflaeche-hinweise";
import { AbrechnungLadefehlerHinweis } from "@/components/finance/abrechnung-ladefehler-hinweis";
import type { AbrechnungLadefehler } from "@/types/optimized-betriebskosten";
import { formatNumber, formatMonthlyPrepayment } from "@/utils/format"; // New import for number formatting
import { roundToNearest5 } from "@/lib/utils";
import { calculateCompleteTenantResult, findUnrecognisedBerechnungsarten, isAreaBasedBerechnungsart } from "@/utils/abrechnung-calculations";
import { sumUniqueApartmentAreas } from "@/utils/cost-calculations";
import { isRechenbasis360 } from "@/utils/rechentage";
import type { TenantCalculationResult, RechentageDetails } from "@/types/optimized-betriebskosten";
import type { SingleTenantPdfPayload } from "@/lib/worker-client";


// Defined in Step 1:

// Local Rechnung interface removed

// Helper function for currency formatting
const formatCurrency = (value: number | null | undefined) => {
  if (value == null) return "-";
  return new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' }).format(value);
};

/**
 * Extracts city from an address string.
 * Attempts to find a city component by looking for parts that:
 * - Are not just a German postal code (5 digits)
 * - Have more than 2 characters
 * Falls back to the last part of the address if no clear city is found.
 * Returns empty string if no extraction is possible.
 * 
 * NOTE: This logic mirrors the worker's city extraction for consistency.
 * @see workers/mietevo-backend/src/index.ts - generateSingleTenantPDF
 */
const extractCityFromAddress = (address: string | null | undefined): string => {
  if (!address) return '';

  const parts = address.split(',').map(p => p.trim());
  // Attempt to find a part that looks like a city (not just a postal code or street number)
  const potentialCity = parts.find(p => !/^\d{5}$/.test(p) && p.length > 2);
  if (potentialCity) {
    return potentialCity;
  }
  // Fallback to the last part if no clear city is found
  if (parts.length > 0) {
    return parts[parts.length - 1];
  }
  return '';
};

// Financial calculation constants
const PREPAYMENT_BUFFER_MULTIPLIER = 1.1; // 10% buffer for prepayment calculation

const calculateOccupancy = (
  einzug: string | null | undefined,
  auszug: string | null | undefined,
  startdatum: string,
  enddatum: string
): { percentage: number, daysInPeriod: number, daysOccupied: number } => {
  if (!einzug) {
    const totalDays = Math.ceil((new Date(enddatum).getTime() - new Date(startdatum).getTime()) / (1000 * 3600 * 24)) + 1;
    return { percentage: 0, daysInPeriod: totalDays, daysOccupied: 0 };
  }

  const billingStartDate = new Date(startdatum);
  const billingEndDate = new Date(enddatum);
  const totalDaysInPeriod = Math.ceil((billingEndDate.getTime() - billingStartDate.getTime()) / (1000 * 3600 * 24)) + 1;

  const moveInDate = new Date(einzug);
  if (isNaN(moveInDate.getTime()) || moveInDate > billingEndDate) {
    return { percentage: 0, daysInPeriod: totalDaysInPeriod, daysOccupied: 0 };
  }

  let moveOutDate: Date | null = null;
  if (auszug) {
    const parsedMoveOut = new Date(auszug);
    if (!isNaN(parsedMoveOut.getTime())) {
      moveOutDate = parsedMoveOut;
    }
  }

  if (moveOutDate && moveOutDate < billingStartDate) {
    return { percentage: 0, daysInPeriod: totalDaysInPeriod, daysOccupied: 0 };
  }

  const effectivePeriodStart = moveInDate < billingStartDate ? billingStartDate : moveInDate;
  const effectivePeriodEnd = (!moveOutDate || moveOutDate > billingEndDate) ? billingEndDate : moveOutDate;

  if (effectivePeriodStart > effectivePeriodEnd) {
    return { percentage: 0, daysInPeriod: totalDaysInPeriod, daysOccupied: 0 };
  }

  // Calculate actual days occupied (simple day difference)
  const calculatedDaysOccupied = Math.ceil((effectivePeriodEnd.getTime() - effectivePeriodStart.getTime()) / (1000 * 3600 * 24)) + 1;

  const clampedDaysOccupied = Math.max(0, Math.min(calculatedDaysOccupied, totalDaysInPeriod));
  const percentage = totalDaysInPeriod > 0 ? (clampedDaysOccupied / totalDaysInPeriod) * 100 : 0;

  return {
    percentage: Math.max(0, Math.min(100, percentage)),
    daysInPeriod: totalDaysInPeriod,
    daysOccupied: clampedDaysOccupied,
  };
};

interface MonthlyVorauszahlung {
  monthName: string;
  amount: number;
  isActiveMonth: boolean;
}

interface TenantCostDetails {
  tenantId: string;
  tenantName: string;
  apartmentId: string;
  apartmentName: string;
  apartmentSize: number;
  costItems: Array<{
    costName: string;
    totalCostForItem: number; // Renamed from totalCost for clarity
    calculationType: string;
    tenantShare: number;
    pricePerSqm?: number; // New field added here
    verteiler?: string | number; // Added for distribution basis display
  }>;
  waterCost: {
    totalWaterCostOverall: number; // Renamed for clarity
    calculationType: string;
    tenantShare: number;
    consumption?: number;
  };
  totalTenantCost: number;
  vorauszahlungen: number; // Added for advance payments
  monthlyVorauszahlungen: MonthlyVorauszahlung[]; // New field for monthly breakdown
  finalSettlement: number; // Added for the final settlement amount
  // Add these new fields:
  occupancyPercentage: number;
  daysOccupied: number;
  daysInBillingPeriod: number;
  recommendedPrepayment?: number; // New field for recommended prepayment
  missingScheduleMonths?: number; // > 0 means some occupied months had no prepayment schedule
  // Tenant's raw move-in / move-out date, needed for the 360-basis rounding note
  einzug: string | null;
  auszug: string | null;
  // Set on the 360-day basis ('360_tage'); daysOccupied / daysInBillingPeriod are then Rechentage
  rechentage?: RechentageDetails;
}

interface AbrechnungModalProps {
  isOpen: boolean;
  onClose: () => void;
  nebenkostenItem: Nebenkosten | null;
  tenants: Mieter[];
  rechnungen: Rechnung[];
  meters?: Zaehler[]; // Updated to use new generic meter type
  readings?: ZaehlerAblesung[]; // Updated to use new generic reading type
  ownerName: string;
  ownerAddress: string;
  actualPayments?: any[]; // Actual financial entries
  ladefehler: AbrechnungLadefehler[] | undefined; // Tenancy data missing in this calculation, shown as a warning; required so no caller forgets it
}

export function AbrechnungModal({
  isOpen,
  onClose,
  nebenkostenItem,
  tenants,
  rechnungen,
  meters = [], // Default to empty array
  readings = [], // Default to empty array
  ownerName,
  ownerAddress,
  actualPayments = [], // Default to empty array
  ladefehler,
}: AbrechnungModalProps) {
  const posthog = usePostHog();
  const { toast } = useToast();
  const [calculatedTenantData, setCalculatedTenantData] = useState<TenantCostDetails[]>([]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isGeneratingPDF, setIsGeneratingPDF] = useState(false);

  // Ref for dropdown trigger
  const dropdownTriggerRef = useRef<HTMLButtonElement>(null);

  // Shared hover effect functions
  const applyDropdownHoverEffect = (isHovering: boolean, isDirectHover: boolean = true) => {
    const trigger = dropdownTriggerRef.current;
    if (!trigger || trigger.disabled) return;

    const intensity = isDirectHover ? 1 : 0.5; // Reduce intensity for indirect hover

    if (isHovering) {
      // Use the same accent color as other dropdown menus
      const accentColor = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim();
      const accentOpacity = 0.5 + (0.2 * intensity); // 50% to 70% opacity
      trigger.style.backgroundColor = `hsl(${accentColor} / ${accentOpacity})`;
      trigger.style.borderColor = `hsl(${accentColor} / ${accentOpacity + 0.1})`;
    } else {
      // Reset to default - use primary color for consistency
      const primaryColor = getComputedStyle(document.documentElement).getPropertyValue('--primary').trim();
      trigger.style.backgroundColor = `hsl(${primaryColor})`;
      trigger.style.borderColor = `hsl(${primaryColor})`;
    }
  };

  const applyMainButtonHoverEffect = (isHovering: boolean, isDirectHover: boolean = true, buttonElement?: HTMLButtonElement) => {
    // Find the button element if not provided
    const button = buttonElement || (dropdownTriggerRef.current?.parentElement?.querySelector('button[class*="pr-12"]') as HTMLButtonElement);
    if (!button || button.disabled) return;

    const intensity = isDirectHover ? 1 : 0.3; // Reduce intensity for indirect hover

    if (isHovering) {
      // Apply subtle brightness increase
      button.style.filter = `brightness(${1 + (0.1 * intensity)})`;
      button.style.transform = `scale(${1 + (0.02 * intensity)})`;
    } else {
      // Reset to default
      button.style.filter = 'brightness(1)';
      button.style.transform = 'scale(1)';
    }
  };

  // Higher-order wrapper function to handle export operations with loading state and error handling
  const handleExportOperation = async (
    exportFunction: () => Promise<void>,
    errorTitle: string,
    errorDescription: string
  ) => {
    setIsGeneratingPDF(true);
    try {
      await exportFunction();
    } catch (error) {
      console.error(`Export error:`, error);
      toast({
        title: errorTitle,
        description: errorDescription,
        variant: "destructive",
      });
    } finally {
      setIsGeneratingPDF(false);
    }
  };

  // Guard: ensure we always work with an array for tenants. Memoized so the
  // fallback `[]` is a stable reference across renders when tenants is not
  // an array — otherwise every memo/effect depending on safeTenants would
  // recompute on every render.
  const safeTenants = useMemo(() => Array.isArray(tenants) ? tenants : [], [tenants]);

  // Performance monitoring - log when modal opens with pre-loaded data
  useEffect(() => {
    if (isOpen && nebenkostenItem && tenants?.length > 0) {
      console.log(`[AbrechnungModal] Opened with pre-loaded data: ${tenants?.length || 0} tenants, ${rechnungen?.length || 0} rechnungen, ${meters?.length || 0} meters, ${readings?.length || 0} readings`);
    }
  }, [isOpen, nebenkostenItem, tenants, rechnungen, meters, readings]);

  // Debug: Log tenants whenever they change
  useEffect(() => {
    if (!isOpen) return;
    console.debug('[AbrechnungModal] tenants prop changed', {
      isOpen,
      nebenkostenId: nebenkostenItem?.id,
      tenantsCount: Array.isArray(tenants) ? tenants.length : 'n/a',
      firstTenant: Array.isArray(tenants) && tenants.length > 0 ? {
        id: tenants[0].id,
        name: tenants[0].name,
        wohnung_id: tenants[0].wohnung_id,
      } : null,
    });
  }, [isOpen, nebenkostenItem?.id, tenants]);

  // Calculate WG factors for all tenants (memoized to prevent unnecessary recalculations), and per apartment how its days
  // were split (contract areas, GH-17), for the notes in the WG block
  const { wgFactors, wgTageJeWohnung } = useMemo((): { wgFactors: Record<string, number>; wgTageJeWohnung: Record<string, WgVerteilungJeWohnung> } => {
    if (!tenants || tenants.length === 0) return { wgFactors: {}, wgTageJeWohnung: {} };

    if (!nebenkostenItem?.startdatum || !nebenkostenItem?.enddatum) {
      // Fallback to current year if date range is not available
      return { wgFactors: computeWgFactorsByTenant(tenants, new Date().getFullYear()), wgTageJeWohnung: {} };
    }
    const verteilung = analysiereWgVerteilung(tenants, nebenkostenItem.startdatum, nebenkostenItem.enddatum, nebenkostenItem.rechenbasis);
    return { wgFactors: verteilung.faktoren, wgTageJeWohnung: verteilung.tageJeWohnung };
  }, [tenants, nebenkostenItem?.startdatum, nebenkostenItem?.enddatum, nebenkostenItem?.rechenbasis]);

  const [selectedTenantId, setSelectedTenantId] = useState<string | null>(null);
  const [loadAllRelevantTenants, setLoadAllRelevantTenants] = useState<boolean>(false); // New state variable

  // Auto-select first tenant when modal opens
  useEffect(() => {
    if (isOpen && safeTenants.length > 0 && !selectedTenantId) {
      setSelectedTenantId(safeTenants[0].id);
    }
  }, [isOpen, safeTenants, selectedTenantId]);

  // Memoize the price per cubic meter calculation (using water types from zaehlerkosten/zaehlerverbrauch)
  const pricePerCubicMeter = useMemo(() => {
    if (!nebenkostenItem?.zaehlerkosten || !nebenkostenItem?.zaehlerverbrauch) {
      return 0;
    }
    const totalCost = sumZaehlerValues(nebenkostenItem.zaehlerkosten);
    const totalUsage = sumZaehlerValues(nebenkostenItem.zaehlerverbrauch);
    if (totalUsage <= 0) return 0;
    return totalCost / totalUsage;
  }, [nebenkostenItem?.zaehlerkosten, nebenkostenItem?.zaehlerverbrauch]);

  // Memoize the calculation function to avoid recreating it on every render
  const calculateCostsForTenant = useMemo(() => {
    if (!nebenkostenItem) return null;

    const startdatum = nebenkostenItem.startdatum || '';
    const enddatum = nebenkostenItem.enddatum || '';

    return (tenant: Mieter, _pricePerCubicMeter: number): TenantCostDetails => {
      const prepaymentMode = (nebenkostenItem as any).vorauszahlungs_art === 'ist' ? 'actual' : 'scheduled';

      const result = calculateCompleteTenantResult(
        tenant,
        nebenkostenItem!,
        safeTenants,
        meters,
        readings,
        actualPayments,
        prepaymentMode,
        rechnungen,
        // wgFactors falls back to the current year without a date range; only reuse it for a real period
        nebenkostenItem!.startdatum && nebenkostenItem!.enddatum ? wgFactors : undefined
      );

      return {
        tenantId: result.tenantId,
        tenantName: result.tenantName,
        apartmentId: tenant.wohnung_id || '',
        apartmentName: result.apartmentName,
        apartmentSize: result.apartmentSize,
        costItems: result.operatingCosts.costItems.map(ci => ({
          costName: ci.costName,
          totalCostForItem: ci.totalCostForItem,
          calculationType: ci.calculationType,
          tenantShare: ci.tenantShare,
          pricePerSqm: ci.pricePerSqm,
          verteiler: ci.distributionBasis
        })),
        waterCost: {
          totalWaterCostOverall: result.meterCosts.totalBuildingMeterCost,
          calculationType: "nach Verbrauch (Zähler)",
          tenantShare: result.meterCosts.totalCost,
          consumption: result.meterCosts.tenantConsumption
        },
        totalTenantCost: result.totalCosts,
        vorauszahlungen: result.prepayments.totalPrepayments,
        monthlyVorauszahlungen: result.prepayments.monthlyPayments.map(mp => {
          const [yr, mo] = mp.month.split('-').map(Number);
          return {
            monthName: `${GERMAN_MONTHS[mo - 1]} ${yr}`,
            amount: mp.amount,
            isActiveMonth: mp.isActiveMonth
          };
        }),
        finalSettlement: result.finalSettlement,
        occupancyPercentage: result.occupancyPercentage,
        daysOccupied: result.daysOccupied,
        daysInBillingPeriod: result.daysInPeriod,
        recommendedPrepayment: result.recommendedPrepayment,
        missingScheduleMonths: result.prepayments.missingScheduleMonths,
        einzug: tenant.einzug,
        auszug: tenant.auszug,
        rechentage: result.rechentage
      };
    };
  }, [nebenkostenItem, safeTenants, meters, readings, actualPayments, rechnungen, wgFactors]);

  // Optimized useEffect that uses pre-loaded data and memoized calculations
  useEffect(() => {
    if (!isOpen || !nebenkostenItem || !tenants || tenants.length === 0 || !calculateCostsForTenant) {
      setCalculatedTenantData([]);
      return;
    }

    if (loadAllRelevantTenants) {
      const allTenantsData = safeTenants.map(tenant => calculateCostsForTenant(tenant, pricePerCubicMeter));
      setCalculatedTenantData(allTenantsData);
    } else {
      if (!selectedTenantId) {
        setCalculatedTenantData([]); // Clear data if no tenant is selected
        return;
      }

      const activeTenant = safeTenants.find(t => t.id === selectedTenantId);
      if (!activeTenant) {
        setCalculatedTenantData([]); // Clear data if selected tenant not found
        return;
      }
      const singleTenantCalculatedData = calculateCostsForTenant(activeTenant, pricePerCubicMeter);
      setCalculatedTenantData([singleTenantCalculatedData]);
    }
  }, [isOpen, tenants, selectedTenantId, loadAllRelevantTenants, calculateCostsForTenant, pricePerCubicMeter]);

  // Ref to track which warning we already showed — prevents infinite re-render loop
  // (toast() triggers a state update internally; using a ref avoids adding toast to deps)
  const shownMissingWarningRef = useRef<string | null>(null);

  // Warn the user when calculated tenants have missing prepayment schedule data
  useEffect(() => {
    if (calculatedTenantData.length === 0) return;
    const affected = calculatedTenantData.filter(t => (t.missingScheduleMonths ?? 0) > 0);
    if (affected.length === 0) {
      shownMissingWarningRef.current = null; // reset when data is clean
      return;
    }
    // Only show toast once per unique set of affected tenants
    const signature = affected.map(t => t.tenantId).sort().join(',');
    if (shownMissingWarningRef.current === signature) return;
    shownMissingWarningRef.current = signature;
    toast({
      title: 'Fehlende Vorauszahlungsdaten',
      description: `Für ${affected.length} Mieter (${affected.map(t => t.tenantName).join(', ')}) fehlen Vorauszahlungseinträge. Betroffene Monate werden mit €0 gerechnet.`,
      variant: 'default',
      duration: 8000,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [calculatedTenantData]); // intentionally omit toast — it is stable but changes ref on every render

  // Calculate summary totals across all tenants when all data is loaded
  const summaryTotals = useMemo(() => {
    if (!loadAllRelevantTenants || calculatedTenantData.length === 0 || calculatedTenantData.length < safeTenants.length) {
      return null;
    }

    return calculatedTenantData.reduce((acc, tenant) => {
      acc.totalCosts += tenant.totalTenantCost;
      acc.totalPrepayments += tenant.vorauszahlungen;
      acc.totalSettlement += tenant.finalSettlement;
      return acc;
    }, { totalCosts: 0, totalPrepayments: 0, totalSettlement: 0 });
  }, [calculatedTenantData, loadAllRelevantTenants, safeTenants.length]);

  // Optimized PDF generation function with worker offloading
  const generateSettlementPDF = async (
    tenantData: TenantCostDetails | TenantCostDetails[],
    nebenkostenItem: Nebenkosten,
    ownerName: string,
    ownerAddress: string
  ) => {
    // Fetch billing address for the worker
    const billingAddress = await fetchCustomerBillingAddress();
    const currentPeriod = `${nebenkostenItem.startdatum}_${nebenkostenItem.enddatum}`;

    const { generatePDF } = await import('@/lib/worker-client');

    // Ensure dataForProcessing is an array
    const dataForProcessing = Array.isArray(tenantData) ? tenantData : [tenantData];

    let totalPages = 0;
    const clientStartTime = Date.now();

    for (const singleTenant of dataForProcessing) {
      const filename = `Abrechnung_${currentPeriod}_${singleTenant.tenantName.replace(/\s+/g, '_')}.pdf`;
      // Attempt to extract city from ownerAddress for houseCity
      // If we can find a valid city, pass it directly; otherwise the worker will derive it
      const houseCity = extractCityFromAddress(ownerAddress);

      const response = await generatePDF({
        tenantData: singleTenant,
        nebenkostenItem,
        ownerName,
        ownerAddress,
        houseCity,
        billingAddress,
        filename
      });

      // Extract page count from headers
      const pageCount = parseInt(response.headers.get('X-PDF-Page-Count') || '0', 10);
      totalPages += pageCount;

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
    }

    const clientEndTime = Date.now();

    posthog?.capture('pdf_exported', {
      document_type: 'abrechnung',
      export_method: dataForProcessing.length > 1 ? 'bulk' : 'single',
      tenant_count: dataForProcessing.length,
      period: currentPeriod,
      page_count: totalPages,
      processing_time_ms: clientEndTime - clientStartTime
    });
  };


  // ZIP generation function for multiple PDFs with worker offloading
  const generateSettlementZIP = async (
    tenantDataArray: TenantCostDetails[],
    nebenkostenItem: Nebenkosten,
    ownerName: string,
    ownerAddress: string
  ) => {
    const billingAddress = await fetchCustomerBillingAddress();
    const currentPeriod = `${nebenkostenItem.startdatum}_${nebenkostenItem.enddatum}`;

    const { generatePdfZIP } = await import('@/lib/worker-client');

    // Attempt to extract city from ownerAddress for houseCity
    // If we can find a valid city, pass it directly; otherwise the worker will derive it
    const houseCity = extractCityFromAddress(ownerAddress);

    // Prepare data for the worker: array of { name, data }. Typed against the same payload
    // generatePDF uses (minus filename, which the ZIP entry's own `name` covers) so a mismatch
    // with what the worker reads is caught here too, even though generatePdfZIP itself still
    // takes `data: any[]`.
    const zipData: Array<{ name: string; data: Omit<SingleTenantPdfPayload, 'filename'> }> = tenantDataArray.map(tenant => ({
      name: `Abrechnung_${currentPeriod}_${tenant.tenantName.replace(/\s+/g, '_')}`,
      data: {
        tenantData: tenant,
        nebenkostenItem,
        ownerName,
        ownerAddress,
        houseCity,
        billingAddress
      }
    }));

    try {
      const clientStartTime = Date.now();
      const response = await generatePdfZIP(zipData, `Abrechnung_${currentPeriod}_Alle_Mieter.zip`);
      const clientEndTime = Date.now();

      // Extract page count from headers
      const pageCount = parseInt(response.headers.get('X-PDF-Page-Count') || '0', 10);

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Abrechnung_${currentPeriod}_Alle_Mieter.zip`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);

      posthog?.capture('pdf_exported', {
        document_type: 'abrechnung',
        export_method: 'zip',
        tenant_count: tenantDataArray.length,
        period: currentPeriod,
        page_count: pageCount,
        processing_time_ms: clientEndTime - clientStartTime
      });
    } catch (error) {
      console.error('ZIP Worker failed:', error);
      toast({
        title: "Fehler",
        description: "Die ZIP-Generierung über den Worker ist fehlgeschlagen.",
        variant: "destructive",
      });
    }
  };


  // Memoize tenant options to avoid recreating on every render
  const tenantOptions: ComboboxOption[] = useMemo(() =>
    (Array.isArray(tenants) ? tenants : []).map(tenant => ({
      value: tenant.id,
      label: tenant.name,
    })), [tenants]
  );

  // A stored house area below the occupied apartments' area makes the pro Fläche shares sum to
  // more than the cost, so tell the user to correct it
  const areaMismatch = useMemo(() => {
    const houseArea = nebenkostenItem?.gesamtFlaeche || 0;
    const hasAreaItems = (nebenkostenItem?.berechnungsart || []).some(isAreaBasedBerechnungsart);
    if (!hasAreaItems || houseArea <= 0) return null;
    const occupiedArea = sumUniqueApartmentAreas(safeTenants);
    return occupiedArea > houseArea ? { houseArea, occupiedArea } : null;
  }, [nebenkostenItem?.berechnungsart, nebenkostenItem?.gesamtFlaeche, safeTenants]);

  // Cost items with an unknown Berechnungsart are billed by area; tell the user to fix them
  const unrecognisedBerechnungsarten = useMemo(
    () => nebenkostenItem ? findUnrecognisedBerechnungsarten(nebenkostenItem) : [],
    [nebenkostenItem]
  );

  const is360 = isRechenbasis360(nebenkostenItem);
  const periodSuffix = is360 ? ' (gerechnet mit 360 Tagen, 30-Tage-Monate)' : '';

  // A settlement's distribution key must be explainable (BGH VIII ZR 84/07): on the 360 basis,
  // list tenants whose move-in/move-out date was rounded to a Rechenpunkt, plus tenants left
  // with 0 Rechentage in the period.
  const roundedTenantsNote = useMemo(() => {
    if (!is360) return null;
    const parts: string[] = [];
    calculatedTenantData.forEach(tenant => {
      const r = tenant.rechentage;
      // Tenants without a move-in date count 0 on both bases; nothing was rounded for them
      if (!r || !tenant.einzug) return;
      const segments: string[] = [];
      if (r.einzugGerundet && r.einzugGerundetIso && tenant.einzug) {
        segments.push(`Einzug ${isoToGermanDate(tenant.einzug)} → gerechnet ab ${isoToGermanDate(r.einzugGerundetIso)}`);
      }
      if (r.auszugGerundet && r.auszugGerundetIso && tenant.auszug) {
        segments.push(`Auszug ${isoToGermanDate(tenant.auszug)} → gerechnet bis ${isoToGermanDate(r.auszugGerundetIso)}`);
      }
      if (r.rechentage === 0) segments.push('0 Rechentage');
      if (segments.length > 0) {
        parts.push(`${tenant.tenantName}: ${segments.join('; ')}`);
      }
    });
    return parts.length > 0 ? `Gerundete Mieterdaten: ${parts.join('; ')}` : null;
  }, [is360, calculatedTenantData]);

  if (!isOpen || !nebenkostenItem) {
    return null;
  }

  const handleLoadAllTenants = () => {
    setLoadAllRelevantTenants(true);
    setSelectedTenantId(null); // Clear single tenant selection
  };

  const handleTenantSelect = (value: string | null) => {
    setLoadAllRelevantTenants(false); // Disable "load all" mode
    setSelectedTenantId(value);
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-4xl md:max-w-5xl max-h-[90vh] overflow-y-auto max-md:grid-cols-[minmax(0,1fr)]">
        {/* max-md: die Rasterspalte darf nicht breiter als der Schirm werden; Platz für den Schließen-Knopf */}
        <DialogHeader className="max-md:px-8">
          <DialogTitle className="max-md:leading-snug">
            Betriebskostenabrechnung {isoToGermanDate(nebenkostenItem.startdatum)} bis {isoToGermanDate(nebenkostenItem.enddatum)}{periodSuffix} - Haus: {nebenkostenItem.Haeuser?.name || 'N/A'}
          </DialogTitle>
          <DialogDescription>
            Detaillierte Betriebskostenabrechnung für den Zeitraum {isoToGermanDate(nebenkostenItem.startdatum)} bis {isoToGermanDate(nebenkostenItem.enddatum)}{periodSuffix} mit Aufschlüsselung nach Mietern.
            {tenants.length > 0 && (
              <span className="block text-sm text-green-600 mt-1">
                ✓ Daten für {tenants.length} Mieter erfolgreich geladen
              </span>
            )}
            {areaMismatch && (
              <span className="block text-sm text-amber-600 dark:text-amber-500 mt-1">
                ⚠ Die hinterlegte Hausfläche ({formatNumber(areaMismatch.houseArea)} m²) ist kleiner als die Fläche der im Zeitraum vermieteten Wohnungen ({formatNumber(areaMismatch.occupiedArea)} m²). Kosten „pro Fläche“ werden trotzdem mit der hinterlegten Hausfläche berechnet, dadurch wird mehr als der Gesamtbetrag umgelegt. Bitte die Hausgröße prüfen.
              </span>
            )}
            {unrecognisedBerechnungsarten.length > 0 && (
              <span className="block text-sm text-amber-600 dark:text-amber-500 mt-1">
                ⚠ Für {unrecognisedBerechnungsarten.map(item => `„${item.costName}“`).join(', ')} ist keine gültige Berechnungsart hinterlegt. Diese Kosten werden „pro Fläche“ verteilt. Bitte die Berechnungsart in den Betriebskosten prüfen.
              </span>
            )}
            {roundedTenantsNote && (
              <span className="block text-sm text-muted-foreground mt-1">
                ℹ {roundedTenantsNote}
              </span>
            )}
          </DialogDescription>
        </DialogHeader>

        <AbrechnungLadefehlerHinweis ladefehler={ladefehler} />

        {tenants && tenants.length > 0 && (
          <div className="mt-4 mb-4"> {/* Adjusted margin for consistency */}
            <label htmlFor="tenant-combobox-trigger" className="block text-sm font-medium text-foreground mb-1">
              Mieter auswählen
            </label>
            <div className="flex items-center space-x-2 max-md:flex-col max-md:items-stretch max-md:gap-2 max-md:space-x-0">
              <CustomCombobox
                options={tenantOptions}
                value={selectedTenantId}
                onChange={handleTenantSelect} // Updated onChange handler
                placeholder="Mieter auswählen..."
                searchPlaceholder="Mieter suchen..."
                emptyText="Kein Mieter gefunden."
                width="w-full"
              />
              <Button variant="default" onClick={handleLoadAllTenants}> {/* Added onClick handler */}
                Alle relevanten Mieter laden
              </Button>
            </div>
          </div>
        )}

        {/* Global Summary Totals */}
        {summaryTotals && (
          <div className="mt-6 mb-2 grid grid-cols-1 sm:grid-cols-3 gap-4 animate-in fade-in slide-in-from-top-4 duration-500">
            <Card className="rounded-2xl shadow-xs">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Gesamtvolumen</CardTitle>
                <Coins className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{formatCurrency(summaryTotals.totalCosts)}</div>
                <p className="text-xs text-muted-foreground mt-1">Summe aller Mieter-Anteile</p>
              </CardContent>
            </Card>

            <Card className="rounded-2xl shadow-xs">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Vorauszahlungen</CardTitle>
                <Wallet className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{formatCurrency(summaryTotals.totalPrepayments)}</div>
                <p className="text-xs text-muted-foreground mt-1">Geleistete Zahlungen</p>
              </CardContent>
            </Card>

            <Card className="rounded-2xl shadow-xs">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">
                  {summaryTotals.totalSettlement >= 0 ? "Nachzahlung" : "Guthaben"}
                </CardTitle>
                <Scale className={`h-4 w-4 ${summaryTotals.totalSettlement >= 0 ? "text-red-500" : "text-emerald-500"}`} />
              </CardHeader>
              <CardContent>
                <div className={`text-2xl font-bold ${summaryTotals.totalSettlement >= 0 ? "text-red-600" : "text-emerald-600"}`}>
                  {formatCurrency(summaryTotals.totalSettlement)}
                </div>
                <p className="text-xs text-muted-foreground mt-1">Saldo über alle Mieter</p>
              </CardContent>
            </Card>
          </div>
        )}

        <div className="mt-4 space-y-6">
          {/* Message display logic updated */}
          {(!tenants || tenants.length === 0) && nebenkostenItem && (
            <p className="text-muted-foreground">Keine Mieter für diese Abrechnung vorhanden.</p>
          )}
          {(!tenants || tenants.length === 0) && !nebenkostenItem && (
            <p className="text-muted-foreground">Keine Nebenkostenabrechnungsdaten oder Mieter vorhanden.</p>
          )}
          {tenants && tenants.length > 0 && !selectedTenantId && !loadAllRelevantTenants && (
            <p className="text-muted-foreground">
              Bitte wählen Sie einen Mieter aus oder laden Sie alle relevanten Mieter, um die Details anzuzeigen.
            </p>
          )}
          {tenants && tenants.length > 0 && selectedTenantId && calculatedTenantData.length === 0 && !loadAllRelevantTenants && (
            <p className="text-muted-foreground">Berechne Daten für ausgewählten Mieter...</p>
          )}
          {tenants && tenants.length > 0 && loadAllRelevantTenants && calculatedTenantData.length === 0 && (
            <p className="text-muted-foreground">Alle relevanten Mieter werden geladen...</p>
          )}

          {calculatedTenantData.map((tenantData) => (
            <div key={tenantData.tenantId} className="mb-6 p-4 border rounded-lg shadow-xs max-md:p-3">
              <h3 className="text-xl font-semibold mb-3 text-foreground">
                Mieter: <span className="font-bold">{tenantData.tenantName}</span>
              </h3>
              <p className="text-sm text-muted-foreground mb-1">Wohnung: {tenantData.apartmentName}</p>
              <p className="text-sm text-muted-foreground mb-3">Fläche: {tenantData.apartmentSize} qm</p>

              {/* WG Roommates Info */}
              {!loadAllRelevantTenants && (
                <div className="mb-4 p-3 bg-muted/50 rounded-md border border-border">
                  <h4 className="text-sm font-medium text-foreground mb-2">Wohngemeinschaft (WG) Aufteilung</h4>
                  <div className="space-y-2">
                    {(() => {
                      // Get all roommates in this apartment
                      const roommates = getApartmentOccupants(tenants, tenantData.apartmentId);
                      // Notes on contract areas (why areas had no effect on some days, remaining area, vacancy); key as in groupTenantsByApartment
                      const flaechenHinweise = wgVerteilungHinweise(wgTageJeWohnung[tenantData.apartmentId || tenantData.tenantId], is360);
                      const hinweisListe = flaechenHinweise.length > 0 && (
                        <ul className="mt-2 space-y-1 text-xs text-muted-foreground" data-testid="wg-flaechen-hinweise">
                          {flaechenHinweise.map(text => <li key={text}><span className="font-medium">Vertragsfläche:</span> {text}</li>)}
                        </ul>
                      );

                      if (roommates.length <= 1) {
                        return (
                          <>
                            <p className="text-sm text-muted-foreground">
                              Keine Mitbewohner in dieser Wohnung gefunden.
                            </p>
                            {hinweisListe}
                          </>
                        );
                      }

                      // Use the pre-computed wgFactors

                      return (
                        <>
                          <p className="text-sm text-muted-foreground">
                            Diese Wohnung wird von {roommates.length} Personen bewohnt.
                            Die Flächenkosten werden entsprechend der Anwesenheit aufgeteilt:
                          </p>
                          <div className="mt-2 space-y-1">
                            {roommates.map(rm => (
                              <div key={rm.id} className="flex justify-between items-center text-sm max-md:gap-3">
                                <span className={rm.id === tenantData.tenantId ? "font-medium text-primary" : "text-muted-foreground"}>
                                  {rm.name} {rm.id === tenantData.tenantId && "(Sie)"}
                                </span>
                                <span className="font-mono">
                                  {Math.round((wgFactors[rm.id] || 0) * 100)}%
                                </span>
                              </div>
                            ))}
                          </div>
                          <p className="text-xs text-muted-foreground mt-2">
                            <span className="font-medium">Hinweis:</span> Die Prozentsätze ergeben zusammen höchstens 100% der Wohnungskosten
                            (der Rest ist Leerstand). Die Aufteilung basiert auf der Anwesenheit im Abrechnungszeitraum und, wo erfasst, auf der Vertragsfläche.
                          </p>
                          {hinweisListe}
                        </>
                      );
                    })()}
                  </div>
                </div>
              )}

              {/* Occupancy Progress Bar and Text */}
              <div className="my-3">
                <div className="flex justify-between mb-1 max-md:gap-3">
                  <span className="text-sm font-medium text-foreground">
                    Anwesenheit im Abrechnungszeitraum ({is360
                      ? `${tenantData.daysOccupied} von ${tenantData.daysInBillingPeriod} Rechentagen`
                      : `${tenantData.daysOccupied} / ${tenantData.daysInBillingPeriod} Tage`})
                  </span>
                  <span className="text-sm font-medium text-foreground">
                    {formatNumber(tenantData.occupancyPercentage)}%
                  </span>
                </div>
                <Progress value={tenantData.occupancyPercentage} className="w-full h-2" />
              </div>

              <hr className="my-3 border-border" />
              {/* Container for Info Cards */}
              <div className="flex flex-wrap justify-start gap-4 my-4">
                {/* Wasserkosten Info Card */}
                <HoverCard>
                  <HoverCardTrigger asChild>
                    <Card className="grow min-w-[220px] sm:min-w-[250px]">
                      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">Wasserkosten</CardTitle>
                        <Droplet className="h-5 w-5 text-muted-foreground" />
                      </CardHeader>
                      <CardContent>
                        <div className="text-2xl font-semibold text-foreground">
                          {formatCurrency(tenantData.waterCost.tenantShare)}
                        </div>
                      </CardContent>
                    </Card>
                  </HoverCardTrigger>
                  <HoverCardContent className="w-80 text-sm">
                    <div className="space-y-1">
                      <div>
                        <strong>Berechnungsmethode:</strong> {tenantData.waterCost.calculationType}
                      </div>
                      <div>
                        <strong>Gesamte Wasserkosten:</strong> {formatCurrency(tenantData.waterCost.totalWaterCostOverall)}
                      </div>
                      <div>
                        <strong>Anteil Mieter:</strong> {formatCurrency(tenantData.waterCost.tenantShare)}
                      </div>
                      {tenantData.waterCost.consumption != null && ( // Check for null or undefined
                        <div>
                          <strong>Verbrauch:</strong> {tenantData.waterCost.consumption} m³
                        </div>
                      )}
                    </div>
                  </HoverCardContent>
                </HoverCard>
                {/* Vorauszahlungen Info Card */}
                <HoverCard>
                  <HoverCardTrigger asChild>
                    <Card className="grow min-w-[220px] sm:min-w-[250px]">
                      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">Vorauszahlungen</CardTitle>
                        <Landmark className="h-5 w-5 text-muted-foreground" />
                      </CardHeader>
                      <CardContent>
                        <div className="text-2xl font-semibold text-foreground">
                          {formatCurrency(tenantData.vorauszahlungen)}
                        </div>
                      </CardContent>
                    </Card>
                  </HoverCardTrigger>
                  <HoverCardContent className="w-96 text-sm p-3">
                    <h4 className="font-semibold mb-2 text-center text-sm">Monatliche Vorauszahlungen</h4>
                    <div className="space-y-1">
                      <div className="flex justify-between border-b border-gray-200 pb-1">
                        <span className="text-xs font-medium">Monat</span>
                        <span className="text-xs font-medium">Zahlung</span>
                      </div>
                      {tenantData.monthlyVorauszahlungen.map((payment) => (
                        <div key={payment.monthName} className="flex justify-between py-0.5">
                          <span className="text-xs">{payment.monthName}</span>
                          <span className="text-xs font-medium">
                            {formatMonthlyPrepayment(payment, formatCurrency)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </HoverCardContent>
                </HoverCard>
                {/* Final Settlement Info Card */}
                {(() => {
                  const isNachzahlung = tenantData.finalSettlement >= 0;
                  const SettlementIcon = isNachzahlung ? AlertCircle : CheckCircle2;
                  const titleColor = isNachzahlung ? "text-red-700" : "text-green-700";
                  const amountColor = isNachzahlung ? "text-red-700" : "text-green-700";
                  const iconColor = isNachzahlung ? "text-red-500" : "text-green-500";

                  return (
                    <HoverCard>
                      <HoverCardTrigger asChild>
                        <Card className="grow min-w-[220px] sm:min-w-[250px] cursor-pointer">
                          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                            <CardTitle className={`text-sm font-medium ${titleColor}`}>
                              {isNachzahlung ? "Nachzahlung" : "Guthaben"}
                            </CardTitle>
                            <SettlementIcon className={`h-5 w-5 ${iconColor}`} />
                          </CardHeader>
                          <CardContent>
                            <div className={`text-2xl font-semibold ${amountColor}`}>
                              {formatCurrency(tenantData.finalSettlement)}
                            </div>
                          </CardContent>
                        </Card>
                      </HoverCardTrigger>
                      <HoverCardContent className="w-96 text-sm p-3">
                        <h4 className="font-semibold mb-1">Abrechnungsdetails</h4>
                        <div className="space-y-1">
                          <div className="flex justify-between">
                            <span>Gesamtkosten {isoToGermanDate(nebenkostenItem?.startdatum)} bis {isoToGermanDate(nebenkostenItem?.enddatum)}:</span>
                            <span>{formatCurrency(tenantData.totalTenantCost)}</span>
                          </div>
                          <div className="flex justify-between">
                            <span>Geleistete Vorauszahlungen:</span>
                            <span>{formatCurrency(tenantData.vorauszahlungen)}</span>
                          </div>
                          <div className="h-px bg-border my-1"></div>
                          <div className="flex justify-between font-semibold">
                            <span>{isNachzahlung ? "Nachzahlung" : "Guthaben"}:</span>
                            <span className={amountColor}>{formatCurrency(tenantData.finalSettlement)}</span>
                          </div>

                          {tenantData.recommendedPrepayment !== undefined && (
                            <>
                              <div className="h-px bg-border my-1"></div>
                              <h4 className="font-semibold mt-1 mb-1">Empfehlung für nächsten Zeitraum</h4>
                              <div className="space-y-0.5">
                                <div className="flex justify-between">
                                  <span>Empfohlene Vorauszahlung:</span>
                                  <span className="font-semibold">{formatCurrency(tenantData.recommendedPrepayment)}</span>
                                </div>
                                <div className="flex justify-between text-sm text-muted-foreground">
                                  <span>Monatliche Rate:</span>
                                  <span>{formatCurrency(tenantData.recommendedPrepayment / 12)}</span>
                                </div>
                                <div className="text-xs text-muted-foreground mt-0.5">
                                  (basierend auf {formatCurrency(tenantData.totalTenantCost)} + {Math.round((PREPAYMENT_BUFFER_MULTIPLIER - 1) * 100)}% Puffer)
                                </div>
                              </div>
                            </>
                          )}
                        </div>
                      </HoverCardContent>
                    </HoverCard>
                  );
                })()}
              </div>
              <Table data-mobile-cards>
                <TableHeader>
                  <TableRow>
                    <TableHead data-mobile="title" className="text-foreground">Kostenart</TableHead>
                    <TableHead className="text-foreground">Abrechnungsart</TableHead>
                    <TableHead className="text-foreground">Preis/qm</TableHead> {/* New Header */}
                    <TableHead className="text-right text-foreground">Anteil Mieter</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {tenantData.costItems.map((item, index) => (
                    <TableRow key={index} className={`${index % 2 === 0 ? "bg-muted/30" : ""} h-8 max-md:!h-auto max-md:!min-h-0`}>
                      <TableCell data-mobile="title" className="py-0.5 px-3 align-top h-8 max-md:h-auto">{item.costName}</TableCell>
                      <TableCell data-mobile={item.calculationType ? "meta" : "hide"} className="py-0.5 px-3 align-top h-8 max-md:h-auto">{item.calculationType}</TableCell>
                      <TableCell data-mobile={item.pricePerSqm ? "meta" : "hide"} data-mobile-label="Preis/qm" className="py-0.5 px-3 align-top h-8 max-md:h-auto">{item.pricePerSqm ? formatCurrency(item.pricePerSqm) : '-'}</TableCell> {/* New Cell */}
                      <TableCell data-mobile="value" className="text-right py-0.5 px-3 align-top h-8 max-md:h-auto">{formatCurrency(item.tenantShare)}</TableCell>
                    </TableRow>
                  ))}
                  {/* Wasserkosten row removed from here */}
                  <TableRow className="font-semibold bg-primary/10 border-t-2 border-border h-10 max-md:!h-auto max-md:!min-h-0">
                    <TableCell data-mobile="title" className="py-0.5 px-3 text-primary h-10 max-md:h-auto">Gesamtkosten Mieter</TableCell>
                    <TableCell data-mobile="hide" className="py-0.5 px-3 text-primary h-10"></TableCell> {/* For Abrechnungsart */}
                    <TableCell data-mobile="hide" className="py-0.5 px-3 text-primary h-10"></TableCell> {/* New empty cell for Preis/qm */}
                    <TableCell data-mobile="value" className="text-right py-0.5 px-3 text-primary h-10 max-md:h-auto">{formatCurrency(tenantData.totalTenantCost)}</TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </div>
          ))}
        </div>

        <DialogFooter className="mt-8 pt-4 border-t">
          <Button variant="outline" onClick={onClose} disabled={isGeneratingPDF}>
            Schließen
          </Button>

          {/* Export Button with Dropdown - Matches Create New button style */}
          <ExportAbrechnungDropdown
            onPdfClick={() => handleExportOperation(
              () => generateSettlementPDF(calculatedTenantData, nebenkostenItem!, ownerName, ownerAddress),
              "Fehler bei PDF-Generierung",
              "Ein Fehler ist beim Erstellen der PDF aufgetreten."
            )}
            onZipClick={async () => {
              try {
                if (!calculateCostsForTenant) {
                  toast({
                    title: "Fehler",
                    description: "Kostenberechnung konnte nicht initialisiert werden.",
                    variant: "destructive",
                  });
                  return;
                }

                // Always use all tenants for ZIP export, not just the filtered/selected ones
                const allTenants = tenants || [];

                // Calculate costs for all tenants using the memoized function
                const tenantCosts = allTenants.map(tenant =>
                  calculateCostsForTenant(tenant, pricePerCubicMeter)
                );

                await handleExportOperation(
                  () => generateSettlementZIP(tenantCosts, nebenkostenItem!, ownerName, ownerAddress),
                  "Fehler bei ZIP-Generierung",
                  "Ein Fehler ist beim Erstellen der ZIP-Datei aufgetreten."
                );
              } catch (error) {
                console.error('Error during ZIP export:', error);
                toast({
                  title: "Fehler",
                  description: "Bei der Vorbereitung des Exports ist ein Fehler aufgetreten.",
                  variant: "destructive",
                });
              }
            }}
            isGeneratingPDF={isGeneratingPDF}
            hasMultipleTenants={tenants?.length > 1}
            disabled={!tenants?.length}
            buttonText={isGeneratingPDF ? "Wird exportiert..." : "Exportieren"}
            buttonVariant="default"
          />
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
