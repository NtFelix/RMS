"use client";

import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import dynamic from "next/dynamic";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useTabParams } from "@/hooks/use-tab-params";
import { X, FileSpreadsheet, Euro, Ruler, Activity, BarChart3 } from "lucide-react";
import { CreateAbrechnungDropdown } from "@/components/abrechnung/create-abrechnung-dropdown";
import { OperatingCostsTable, type OperatingCostsSortKey, type SortDirection } from "@/components/tables/operating-costs-table";
import { OperatingCostsBulkActionBar } from "@/components/finance/operating-costs-bulk-action-bar";
import {
  SecondaryRail,
  RailSection,
  RailNavItem,
  RailStats,
  RailStat,
  PageTopBar,
  ToolbarFilterMenu,
  ToolbarSortMenu,
  ToolbarSearch,
} from "@/components/dashboard/shell";

import { Haus } from "../../../lib/data-fetching"; // Ensure correct path
import { OptimizedNebenkosten } from "@/types/optimized-betriebskosten";
import { deleteNebenkosten as deleteNebenkostenServerAction } from "@/app/betriebskosten-actions"; // Fixed path
import ConfirmationAlertDialog from "@/components/ui/confirmation-alert-dialog";
import { useToast } from "@/hooks/use-toast";
import { useModalStore } from "@/hooks/use-modal-store"; // Added import
import { useRouter } from "next/navigation"; // Added import
import { BETRIEBSKOSTEN_GUIDE_COOKIE, BETRIEBSKOSTEN_GUIDE_VISIBILITY_CHANGED } from '@/constants/guide'; // Added import
import { setCookie } from "@/utils/cookies";
import { useOnboardingStore } from "@/hooks/use-onboarding-store";
import type { TenantSimple, FinanceSimple } from "./overview-tab";

// Übersicht-Tab in eigener Datei: recharts und framer-motion (und die Auswertungen dafür) werden erst beim Öffnen
// geladen. Der Platzhalter belegt die Fläche der ersten Karten-Zeile, damit beim Laden nichts springt.
const BetriebskostenOverview = dynamic(() => import("./overview-tab"), {
  ssr: false,
  loading: () => <div className="min-h-[450px]" aria-hidden="true" />,
});

// Kennzahlen in der Secondary Rail: mit Cent, wie die bisherigen Kennzahlen-Karten
const CURRENCY_FORMATTER_CENTS = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' });
const DECIMAL_FORMATTER = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

type BetriebskostenFilter = "all" | "current_year" | "previous";

const BETRIEBSKOSTEN_FILTERS: { value: BetriebskostenFilter; label: string }[] = [
  { value: "all", label: "Alle Abrechnungen" },
  { value: "current_year", label: "Aktuelles Jahr" },
  { value: "previous", label: "Vorherige Abrechnungen" },
];

const SORT_OPTIONS: { value: OperatingCostsSortKey; label: string }[] = [
  { value: "zeitraum", label: "Zeitraum" },
  { value: "haus", label: "Haus" },
  { value: "zaehlerkosten", label: "Zählerkosten" },
];

// Gleiches Prädikat für die Tabelle und die Zähler in Rail und Filtermenü
function matchesFilter(item: OptimizedNebenkosten, filter: BetriebskostenFilter, currentYear: number): boolean {
  if (filter === "current_year") {
    return Boolean(
      item.startdatum && item.enddatum &&
      item.startdatum <= `${currentYear}-12-31` && item.enddatum >= `${currentYear}-01-01`
    );
  }
  if (filter === "previous") {
    return Boolean(item.enddatum && item.enddatum < `${currentYear}-01-01`);
  }
  return true;
}


// Props for the main client view component
interface BetriebskostenClientViewProps {
  initialNebenkosten: OptimizedNebenkosten[];
  initialHaeuser: Haus[];
  initialTenants?: TenantSimple[];
  initialFinances?: FinanceSimple[];
  ownerName: string;
  /** Ob die Anleitung zu sehen ist (Cookie, vom Server gelesen); ohne Angabe wie bei fehlendem Cookie: sichtbar. */
  initialShowGuide?: boolean;
  canCreate?: boolean;
  canEdit?: boolean;
  canDelete?: boolean;
  canViewMeters?: boolean;
}

const VALID_BETRIEBSKOSTEN_TABS = ["costs", "overview"] as const;

export default function BetriebskostenClientView({
  initialNebenkosten,
  initialHaeuser,
  initialTenants = [],
  initialFinances = [],
  ownerName,
  initialShowGuide = true,
  canCreate = true,
  canEdit = true,
  canDelete = true,
  canViewMeters = true,
}: BetriebskostenClientViewProps) {
  const [currentTab, setCurrentTab] = useTabParams<"costs" | "overview">("costs", VALID_BETRIEBSKOSTEN_TABS);
  const [filter, setFilter] = useState<BetriebskostenFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedHouseId, setSelectedHouseId] = useState<string>("all");
  const [sortKey, setSortKey] = useState<OperatingCostsSortKey>("zeitraum");
  const [sortDirection, setSortDirection] = useState<SortDirection>("desc");
  const [selectedItems, setSelectedItems] = useState<Set<string>>(new Set());
  // isModalOpen and editingNebenkosten are now managed by useModalStore
  const [isDeleteAlertOpen, setIsDeleteAlertOpen] = useState(false);
  const selectedItemIdForDeleteRef = useRef<string | null>(null);
  const openBetriebskostenModal = useModalStore((s) => s.openBetriebskostenModal); // Selector: the page does not re-render on other store changes
  const { toast } = useToast();
  // Define router for potential refresh, though modal might handle it
  const router = useRouter();
  const tableRef = useRef<HTMLDivElement | null>(null);
  // Vom Server aus dem Cookie gelesen (page.tsx): Server-HTML und Hydration stimmen überein, kein Mounted-Gate nötig
  const [showGuide, setShowGuide] = useState(initialShowGuide);
  // The short tour explains the same page: one explanation at a time
  const isTourRunning = useOnboardingStore((s) => s.stationIndex !== null);

  // Compute stats for operating costs dashboard
  const nebenkostenStats = useMemo(() => {
    if (!initialNebenkosten || initialNebenkosten.length === 0) {
      return {
        totalCosts: 0,
        billsCount: 0,
        avgCostPerBill: 0,
        avgCostPerSqm: 0,
        categoryTotals: {} as Record<string, number>,
        housesCoverage: 0,
        uncoveredHouses: initialHaeuser,
      }
    }

    let totalCosts = 0
    const categoryTotals: Record<string, number> = {}
    const houseIdsWithNebenkosten = new Set<string>()

    initialNebenkosten.forEach(item => {
      if (item.haeuser_id) {
        houseIdsWithNebenkosten.add(item.haeuser_id)
      }

      const arten = item.nebenkostenart || []
      const betraege = item.betrag || []
      let billSum = 0

      arten.forEach((art: string, idx: number) => {
        const amount = Number(betraege[idx] || 0)
        if (amount > 0) {
          billSum += amount
          const cleanArt = art.trim()
          categoryTotals[cleanArt] = (categoryTotals[cleanArt] || 0) + amount
        }
      })

      if (item.zaehlerkosten) {
        Object.entries(item.zaehlerkosten).forEach(([key, val]) => {
          const amount = Number(val || 0)
          if (amount > 0) {
            totalCosts += amount
            const capitalizedKey = key.charAt(0).toUpperCase() + key.slice(1)
            categoryTotals[capitalizedKey] = (categoryTotals[capitalizedKey] || 0) + amount
          }
        })
      }

      totalCosts += billSum
    })

    const billsCount = initialNebenkosten.length
    const avgCostPerBill = billsCount > 0 ? Math.round(totalCosts / billsCount) : 0

    const totalArea = initialHaeuser.reduce((sum, h) => {
      let displaySize = 0;
      if (h.groesse && !isNaN(Number(h.groesse))) {
        displaySize = Number(h.groesse)
      }
      return sum + displaySize
    }, 0)

    const avgCostPerSqm = totalArea > 0 ? Number((totalCosts / totalArea).toFixed(2)) : 0
    
    const housesCoverage = initialHaeuser.length > 0
      ? Math.round((houseIdsWithNebenkosten.size / initialHaeuser.length) * 100)
      : 0

    const uncoveredHouses = initialHaeuser.filter(h => !houseIdsWithNebenkosten.has(h.id))

    return {
      totalCosts,
      billsCount,
      avgCostPerBill,
      avgCostPerSqm,
      categoryTotals,
      housesCoverage,
      uncoveredHouses,
    }
  }, [initialNebenkosten, initialHaeuser])



  const filteredNebenkosten = useMemo(() => {
    let result = initialNebenkosten;

    if (selectedHouseId && selectedHouseId !== "all") {
      result = result.filter(item => item.haeuser_id === selectedHouseId);
    }
    if (searchQuery) {
      result = result.filter(item =>
        item.startdatum?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.enddatum?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.haus_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (item.nebenkostenart && item.nebenkostenart.join(" ").toLowerCase().includes(searchQuery.toLowerCase()))
      );
    }
    if (filter !== "all") {
      const currentYear = new Date().getFullYear();
      result = result.filter(item => matchesFilter(item, filter, currentYear));
    }
    return result;
  }, [searchQuery, filter, initialNebenkosten, selectedHouseId]);

  // Zähler der Filter-Einträge: dasselbe Prädikat wie in der Tabelle, über alle Abrechnungen
  const filterCounts = useMemo(() => {
    const currentYear = new Date().getFullYear();
    return {
      all: initialNebenkosten.length,
      current_year: initialNebenkosten.filter(item => matchesFilter(item, "current_year", currentYear)).length,
      previous: initialNebenkosten.filter(item => matchesFilter(item, "previous", currentYear)).length,
    };
  }, [initialNebenkosten]);

  const houseOptions = useMemo(() => {
    const counts = new Map<string, number>();
    initialNebenkosten.forEach(item => {
      if (item.haeuser_id) counts.set(item.haeuser_id, (counts.get(item.haeuser_id) ?? 0) + 1);
    });
    return initialHaeuser.map(haus => ({ value: haus.id, label: haus.name, count: counts.get(haus.id) ?? 0 }));
  }, [initialNebenkosten, initialHaeuser]);

  const handleSortChange = useCallback((key: OperatingCostsSortKey, direction: SortDirection) => {
    setSortKey(key);
    setSortDirection(direction);
  }, []);

  const handleClearSelection = useCallback(() => setSelectedItems(new Set()), []);

  // Auswahl nur über die sichtbaren Zeilen: nach Filter, Suche oder Löschen zählt die Pille keine unsichtbaren Einträge
  // und der Massen-Löschvorgang trifft nur, was in der Tabelle steht.
  const visibleSelectedItems = useMemo(() => {
    if (selectedItems.size === 0) return selectedItems;
    const visibleIds = new Set(filteredNebenkosten.map(item => item.id));
    return new Set([...selectedItems].filter(id => visibleIds.has(id)));
  }, [selectedItems, filteredNebenkosten]);

  const handleOpenCreateModal = useCallback((templateType: 'blank' | 'previous' | 'default' = 'blank') => {
    // Pass initialHaeuser and a success callback (e.g., to refresh data)
    openBetriebskostenModal(
      templateType !== 'blank' ? { useTemplate: templateType } : null,
      initialHaeuser,
      () => {
        // This callback is called on successful save from the modal
        router.refresh();
      }
    );
  }, [openBetriebskostenModal, initialHaeuser, router]);

  const handleOpenBlankModal = useCallback(() => handleOpenCreateModal('blank'), [handleOpenCreateModal]);
  const handleOpenPreviousTemplateModal = useCallback(() => handleOpenCreateModal('previous'), [handleOpenCreateModal]);
  const handleOpenDefaultTemplateModal = useCallback(() => handleOpenCreateModal('default'), [handleOpenCreateModal]);

  const handleOpenCreateModalForHouse = useCallback((houseId: string) => {
    openBetriebskostenModal(
      { haeuser_id: houseId },
      initialHaeuser,
      () => {
        router.refresh();
      }
    );
  }, [openBetriebskostenModal, initialHaeuser, router]);

  const handleOpenEditModal = useCallback((item: OptimizedNebenkosten) => {
    // Convert OptimizedNebenkosten to Nebenkosten format for the modal
    const nebenkostenItem = {
      ...item,
      Haeuser: { name: item.haus_name },
      gesamtFlaeche: item.gesamt_flaeche,
      anzahlWohnungen: item.anzahl_wohnungen,
      anzahlMieter: item.anzahl_mieter
    };
    openBetriebskostenModal(nebenkostenItem, initialHaeuser, () => {
      router.refresh(); // Example refresh
    });
  }, [openBetriebskostenModal, initialHaeuser, router]);

  // handleCloseModal is no longer needed as the modal store handles closing.

  const openDeleteAlert = useCallback((itemId: string) => {
    selectedItemIdForDeleteRef.current = itemId;
    setIsDeleteAlertOpen(true);
  }, []);

  const handleDeleteDialogOnOpenChange = useCallback((open: boolean) => {
    setIsDeleteAlertOpen(open);
    if (!open) {
      selectedItemIdForDeleteRef.current = null;
    }
  }, []);

  const executeDelete = useCallback(async () => {
    const itemId = selectedItemIdForDeleteRef.current;
    if (!itemId) return;
    const result = await deleteNebenkostenServerAction(itemId);
    if (result.success) {
      toast({
        title: "Erfolg",
        description: "Nebenkosten-Eintrag erfolgreich gelöscht.",
        variant: "success"
      });
      router.refresh();
    } else {
      toast({
        title: "Fehler",
        description: result.message || "Eintrag konnte nicht gelöscht werden.",
        variant: "destructive",
      });
    }
  }, [toast, router]);

  const scrollToTable = useCallback(() => {
    tableRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  // React to settings changes via custom event
  useEffect(() => {
    const handler = (e: Event) => {
      const customEvent = e as CustomEvent<{ hidden: boolean }>;
      if (customEvent.detail && typeof customEvent.detail.hidden === 'boolean') {
        setShowGuide(!customEvent.detail.hidden);
      } else {
        console.warn('Received betriebskosten-guide-visibility-changed event without expected detail.hidden boolean');
      }
    };
    window.addEventListener(BETRIEBSKOSTEN_GUIDE_VISIBILITY_CHANGED, handler as EventListener);
    return () => window.removeEventListener(BETRIEBSKOSTEN_GUIDE_VISIBILITY_CHANGED, handler as EventListener);
  }, []);

  const handleDismissGuide = useCallback(() => {
    setCookie(BETRIEBSKOSTEN_GUIDE_COOKIE, 'true', 365);
    setShowGuide(false);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(BETRIEBSKOSTEN_GUIDE_VISIBILITY_CHANGED, { detail: { hidden: true } }));
    }
  }, []);

  // Instruction steps data
  const instructionSteps = [
    {
      id: 1,
      title: 'Abrechnung anlegen',
      description: 'Erstelle eine neue Betriebskostenabrechnung für ein Jahr und ein Haus.',
    },
    {
      id: 2,
      title: 'Drei-Punkte-Menü öffnen',
      description: 'Klicke auf die drei Punkte (⋮) in der Aktionen-Spalte einer Abrechnungszeile.',
    },
    {
      id: 3,
      title: 'Zähler eintragen',
      description: 'Wähle "Zähler" aus dem Menü und erfasse die Zählerstände.',
    },
    {
      id: 4,
      title: 'Übersicht prüfen',
      description: 'Wähle "Übersicht" um Details und Plausibilitäten zu kontrollieren.',
    },
    {
      id: 5,
      title: 'Abrechnung erstellen',
      description: 'Wähle "Abrechnung erstellen" um die finale Abrechnung pro Mieter zu generieren.',
    }
  ];

  const isOverview = currentTab === "overview";

  return (
    <div className="flex flex-col min-h-full">
      <SecondaryRail title="Betriebskosten">
        <RailSection label="Ansichten">
          <RailNavItem
            icon={FileSpreadsheet}
            label="Betriebskosten"
            active={currentTab === "costs"}
            onClick={() => setCurrentTab("costs")}
          />
          <RailNavItem
            icon={BarChart3}
            label="Übersicht"
            active={isOverview}
            onClick={() => setCurrentTab("overview")}
          />
        </RailSection>

        <RailSection label="Kennzahlen">
          <RailStats>
            <RailStat
              layout="stacked"
              label="Gesamtkosten"
              value={CURRENCY_FORMATTER_CENTS.format(nebenkostenStats.totalCosts)}
              icon={<Euro className="size-4 text-muted-foreground" />}
            />
            <RailStat
              layout="stacked"
              label="Abrechnungen"
              value={nebenkostenStats.billsCount}
              icon={<FileSpreadsheet className="size-4 text-muted-foreground" />}
            />
            <RailStat
              layout="stacked"
              label="Ø Index pro m²"
              value={`${DECIMAL_FORMATTER.format(nebenkostenStats.avgCostPerSqm)} €`}
              icon={<Ruler className="size-4 text-muted-foreground" />}
            />
            <RailStat
              layout="stacked"
              label="Ø je Abrechnung"
              value={CURRENCY_FORMATTER_CENTS.format(nebenkostenStats.avgCostPerBill)}
              icon={<Activity className="size-4 text-muted-foreground" />}
            />
          </RailStats>
        </RailSection>

        {!isOverview && (
          <RailSection label="Filter">
            {BETRIEBSKOSTEN_FILTERS.map(({ value, label }) => (
              <RailNavItem
                key={value}
                data-testid={`filter-${value}`}
                label={label}
                active={filter === value}
                count={filterCounts[value]}
                onClick={() => setFilter(value)}
              />
            ))}
          </RailSection>
        )}
      </SecondaryRail>

      <PageTopBar
        breadcrumbs={[
          { label: "Finanzen" },
          { label: "Betriebskosten" },
          ...(isOverview ? [{ label: "Übersicht" }] : []),
        ]}
        tools={
          isOverview ? undefined : (
            <>
              <ToolbarFilterMenu
                groups={[
                  {
                    id: "zeitraum",
                    label: "Zeitraum",
                    options: [
                      { value: "current_year", label: "Aktuelles Jahr", count: filterCounts.current_year },
                      { value: "previous", label: "Vorherige Abrechnungen", count: filterCounts.previous },
                    ],
                    selected: filter === "all" ? [] : [filter],
                    onChange: (selected) => setFilter((selected[0] as BetriebskostenFilter | undefined) ?? "all"),
                  },
                  ...(houseOptions.length > 0
                    ? [{
                        id: "haus",
                        label: "Haus",
                        options: houseOptions,
                        selected: selectedHouseId === "all" ? [] : [selectedHouseId],
                        onChange: (selected: string[]) => setSelectedHouseId(selected[0] ?? "all"),
                      }]
                    : []),
                ]}
                onReset={() => {
                  setFilter("all");
                  setSelectedHouseId("all");
                }}
              />
              <ToolbarSortMenu
                options={SORT_OPTIONS}
                sortKey={sortKey}
                direction={sortDirection}
                onChange={(key, direction) => handleSortChange(key as OperatingCostsSortKey, direction)}
              />
              <ToolbarSearch
                data-testid="search-input"
                placeholder="Abrechnungen suchen…"
                value={searchQuery}
                onChange={setSearchQuery}
              />
            </>
          )
        }
        actions={
          <CreateAbrechnungDropdown
            toolbar
            onBlankClick={handleOpenBlankModal}
            onPreviousClick={handleOpenPreviousTemplateModal}
            onTemplateClick={handleOpenDefaultTemplateModal}
            buttonText="Neue Abrechnung"
            canCreate={canCreate}
          />
        }
      />

      <div className="flex flex-col gap-4 p-4 sm:p-6">
        {currentTab === "costs" ? (
          <>
            {/* Instruction Guide */}
            {showGuide && !isTourRunning && (
              <Card className="bg-gray-50 dark:bg-[#22272e] border border-gray-200 dark:border-[#3C4251] shadow-xs rounded-[2rem]">
                <CardHeader className="pb-4 max-md:px-4 max-md:pt-4">
                  <div className="flex items-start justify-between max-md:flex-col-reverse max-md:items-stretch">
                    <div>
                      <CardTitle className="text-lg">Anleitung: Betriebskostenabrechnung</CardTitle>
                      <p className="text-sm text-muted-foreground mt-1">
                        Folge diesen Schritten, um eine vollständige Betriebskostenabrechnung zu erstellen
                      </p>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={handleDismissGuide}
                      className="text-muted-foreground -mt-1 max-md:-mr-2 max-md:h-10 max-md:self-end"
                    >
                      <X className="size-4 mr-1" /> Ausblenden
                    </Button>
                  </div>
                </CardHeader>
                <CardContent className="max-md:px-4 max-md:pb-4">
                  <div className="flex flex-col gap-4">
                    {instructionSteps.map((step, index) => (
                      <div key={step.id} className="flex gap-4">
                        <div className="shrink-0 size-8 rounded-full bg-primary/10 dark:bg-primary/30 flex items-center justify-center">
                          <span className="text-sm font-semibold text-primary dark:text-primary-foreground">{index + 1}</span>
                        </div>
                        <div className="flex-1 pt-0.5">
                          <h4 className="font-medium text-sm mb-1">{step.title}</h4>
                          <p className="text-sm text-muted-foreground">{step.description}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="mt-6 pt-4 border-t border-gray-200 dark:border-gray-700 flex gap-3 max-md:flex-col">
                    <CreateAbrechnungDropdown
                      onBlankClick={handleOpenBlankModal}
                      onPreviousClick={handleOpenPreviousTemplateModal}
                      onTemplateClick={handleOpenDefaultTemplateModal}
                      className="flex-1 max-md:h-auto max-md:min-h-10 max-md:w-full max-md:flex-none max-md:whitespace-normal"
                      buttonText="Neue Abrechnung erstellen"
                      canCreate={canCreate}
                      triggerId={null}
                    />
                    <Button
                      variant="outline"
                      onClick={scrollToTable}
                      className="flex-1 max-md:w-full max-md:flex-none"
                    >
                      Zur Tabelle springen
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}

            <div ref={tableRef}>
              <OperatingCostsTable
                nebenkosten={filteredNebenkosten}
                onEdit={handleOpenEditModal}
                onDeleteItem={openDeleteAlert}
                ownerName={ownerName}
                selectedItems={selectedItems}
                onSelectionChange={setSelectedItems}
                sortKey={sortKey}
                sortDirection={sortDirection}
                onSortChange={handleSortChange}
                canEdit={canEdit}
                canDelete={canDelete}
                canViewMeters={canViewMeters}
              />
            </div>
          </>
        ) : (
          <BetriebskostenOverview
            nebenkosten={initialNebenkosten}
            haeuser={initialHaeuser}
            tenants={initialTenants}
            finances={initialFinances}
            stats={nebenkostenStats}
            onCreateForHouse={handleOpenCreateModalForHouse}
          />
        )}
      </div>

      <ConfirmationAlertDialog
        isOpen={isDeleteAlertOpen}
        onOpenChange={handleDeleteDialogOnOpenChange}
        onConfirm={executeDelete}
        title="Löschen Bestätigen"
        description="Sind Sie sicher, dass Sie diesen Nebenkosten-Eintrag löschen möchten? Diese Aktion kann nicht rückgängig gemacht werden."
        confirmButtonText="Löschen"
        cancelButtonText="Abbrechen"
        confirmButtonVariant="destructive"
      />

      {!isOverview && (
        <OperatingCostsBulkActionBar
          selectedItems={visibleSelectedItems}
          nebenkosten={filteredNebenkosten}
          onClearSelection={handleClearSelection}
          canDelete={canDelete}
        />
      )}
    </div>
  );
}
