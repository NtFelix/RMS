"use client";

import { useState, useCallback, useEffect, useMemo } from "react";
import { Home, Key, Euro, Ruler, Download, Trash2, Building2, Loader2, BarChart3, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ApartmentTable, type ApartmentSortKey, type SortDirection } from "@/components/tables/apartment-table";
import { createClient as createBrowserClient } from "@/utils/supabase/client";
import type { Wohnung } from "@/types/Wohnung";
import { useModalStore } from "@/hooks/use-modal-store";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { Apartment as ApartmentTableType } from "@/components/tables/apartment-table";
import { StatCard } from "@/components/common/stat-card";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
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
  ToolbarPrimaryButton,
  SelectionPill,
  SelectionPillAction,
} from "@/components/dashboard/shell";
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogAction, AlertDialogCancel } from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "@/hooks/use-toast";
import { useRouter } from "next/navigation";
import { useOnboardingStore } from "@/hooks/use-onboarding-store";
import { useTabParams } from "@/hooks/use-tab-params";
import { ApartmentsSizeDonutChart, ApartmentsOccupancyDonutChart, ApartmentsRentPerSqmBarChart } from "@/components/dashboard/dashboard-charts-lazy";
import { formatBulkDeleteSuffix } from "@/lib/bulk-delete-summary";
import { starteLoeschenMitKautionen } from "@/lib/kautionen-loeschen";

// Props for the main client view component, matching what page.tsx will pass
interface WohnungenClientViewProps {
  initialWohnungenData: Wohnung[];
  housesData: { id: string; name: string }[];
  serverApartmentCount: number;
  serverApartmentLimit: number;
  serverUserIsEligibleToAdd: boolean;
  serverLimitReason: 'trial' | 'subscription' | 'none';
  canCreate?: boolean;
  canEdit?: boolean;
  canDelete?: boolean;
  canViewMeters?: boolean;
}

const currencyFormatter = new Intl.NumberFormat("de-DE", {
  style: "currency",
  currency: "EUR",
});
const decimalFormatter = new Intl.NumberFormat("de-DE", {
  style: "decimal",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const numberFormatter = new Intl.NumberFormat("de-DE");

const SORT_OPTIONS: { value: ApartmentSortKey; label: string }[] = [
  { value: "name", label: "Name" },
  { value: "groesse", label: "Größe" },
  { value: "miete", label: "Miete" },
  { value: "pricePerSqm", label: "Miete pro m²" },
  { value: "haus", label: "Haus" },
  { value: "status", label: "Status" },
];

const APARTMENT_FILTERS = [
  { value: "all" as const, label: "Alle Wohnungen" },
  { value: "free" as const, label: "Freie Wohnungen" },
  { value: "rented" as const, label: "Vermietete Wohnungen" },
];

function AddApartmentButton({
  onAdd,
  disabled,
  tooltip,
}: {
  onAdd: () => void;
  disabled: boolean;
  tooltip: string;
}) {
  const button = (
    <ToolbarPrimaryButton
      id="create-unit-btn"
      icon={Plus}
      aria-label="Wohnung hinzufügen"
      disabled={disabled}
      onClick={() => {
        useOnboardingStore.getState().completeStep('create-apartment-start');
        onAdd();
      }}
    >
      Neue Wohnung
    </ToolbarPrimaryButton>
  );

  if (!disabled || !tooltip) return button;

  // Disabled Buttons feuern keine Pointer-Events: Tooltip hängt am umgebenden span
  return (
    <TooltipProvider delayDuration={100}>
      <Tooltip>
        <TooltipTrigger asChild>
          <span className="inline-block cursor-not-allowed">{button}</span>
        </TooltipTrigger>
        <TooltipContent side="bottom" align="center" sideOffset={5} className="max-w-xs">
          {tooltip}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}


// This is the new main client component, previously WohnungenPageClientComponent in page.tsx
const VALID_WOHNUNGEN_TABS = ["apartments", "overview"] as const;

export default function WohnungenClientView({
  initialWohnungenData,
  housesData,
  serverApartmentCount,
  serverApartmentLimit,
  serverUserIsEligibleToAdd,
  serverLimitReason,
  canCreate = true,
  canEdit = true,
  canDelete = true,
  canViewMeters = true,
}: WohnungenClientViewProps) {
  const router = useRouter()
  const [currentTab, setCurrentTab] = useTabParams<"apartments" | "overview">("apartments", VALID_WOHNUNGEN_TABS);
  const [filter, setFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [houseFilter, setHouseFilter] = useState<string[]>([]);
  const [sortKey, setSortKey] = useState<ApartmentSortKey>("name");
  const [sortDirection, setSortDirection] = useState<SortDirection>("asc");
  const apartments = initialWohnungenData;
  const [selectedApartments, setSelectedApartments] = useState<Set<string>>(new Set());
  const [showBulkDeleteConfirm, setShowBulkDeleteConfirm] = useState(false);
  const [isBulkDeleting, setIsBulkDeleting] = useState(false);
  const [isAssignDialogOpen, setIsAssignDialogOpen] = useState(false);
  const [selectedHouse, setSelectedHouse] = useState<string>("none");
  const [isUpdating, setIsUpdating] = useState(false);
  const openWohnungModal = useModalStore((s) => s.openWohnungModal);

  // ======================= SUMMARY METRICS =======================
  const summary = useMemo(() => {
    const total = apartments.length;
    
    const stats = apartments.reduce((acc, a) => {
      const rent = a.miete ?? 0;
      if (a.status === "frei") {
        acc.freeCount++;
        acc.vacantRent += rent;
      } else {
        acc.occupiedRent += rent;
      }

      if (rent > 0) {
        acc.totalRent += rent;
        acc.rentCount++;
      }
      
      const size = a.groesse ?? 0;
      if (size > 0) {
        acc.totalSize += size;
        acc.sizeCount++;
        if (rent > 0) {
          acc.totalPricePerSqm += rent / size;
          acc.pricePerSqmCount++;
        }
      }
      
      return acc;
    }, {
      freeCount: 0,
      occupiedRent: 0,
      vacantRent: 0,
      totalRent: 0,
      rentCount: 0,
      totalSize: 0,
      sizeCount: 0,
      totalPricePerSqm: 0,
      pricePerSqmCount: 0
    });

    return {
      total,
      freeCount: stats.freeCount,
      rentedCount: total - stats.freeCount,
      occupiedRent: stats.occupiedRent,
      vacantRent: stats.vacantRent,
      avgRent: stats.rentCount ? stats.totalRent / stats.rentCount : 0,
      avgPricePerSqm: stats.pricePerSqmCount ? stats.totalPricePerSqm / stats.pricePerSqmCount : 0,
      totalSize: stats.totalSize,
      avgSize: stats.sizeCount ? stats.totalSize / stats.sizeCount : 0
    };
  }, [apartments]);

  const limitReached = serverApartmentCount >= serverApartmentLimit && serverApartmentLimit !== Infinity;
  const isAddButtonDisabled = !canCreate || !serverUserIsEligibleToAdd || limitReached;

  let buttonTooltipMessage = "";
  if (!canCreate) {
    buttonTooltipMessage = "Keine Berechtigung zum Erstellen";
  } else if (!serverUserIsEligibleToAdd) {
    buttonTooltipMessage = "Ein aktives Abonnement oder eine gültige Testphase ist erforderlich, um Wohnungen hinzuzufügen.";
  } else if (limitReached) {
    if (serverLimitReason === 'trial') {
      buttonTooltipMessage = `Maximale Anzahl an Wohnungen (${serverApartmentLimit}) für Ihre Testphase erreicht.`;
    } else if (serverLimitReason === 'subscription') {
      buttonTooltipMessage = `Sie haben die maximale Anzahl an Wohnungen (${serverApartmentLimit}) für Ihr aktuelles Abonnement erreicht.`;
    } else {
      buttonTooltipMessage = "Das Wohnungslimit ist erreicht.";
    }
  }

  // Zähler der Filter-Einträge: dasselbe Prädikat wie in ApartmentTable
  const filterCounts = useMemo(() => ({
    all: apartments.length,
    free: summary.freeCount,
    rented: summary.rentedCount,
  }), [apartments.length, summary.freeCount, summary.rentedCount]);

  // Häuser mit Anzahl ihrer Wohnungen, alphabetisch
  const houseOptions = useMemo(() => {
    const counts = new Map<string, number>();
    apartments.forEach((a) => {
      if (a.haus_id) counts.set(a.haus_id, (counts.get(a.haus_id) ?? 0) + 1);
    });
    return housesData
      .map((h) => ({ value: h.id, label: h.name, count: counts.get(h.id) ?? 0 }))
      .sort((a, b) => a.label.localeCompare(b.label, "de-DE"));
  }, [apartments, housesData]);

  const updateApartmentInList = useCallback((updatedApartment: Wohnung) => {
    router.refresh();
  }, [router]);

  const refreshTable = useCallback(async (): Promise<void> => {
    router.refresh();
    window.dispatchEvent(new CustomEvent('refresh-sidebar-insights'));
  }, [router]);

  // Dispatch initial statistics refresh to the sidebar on mount
  useEffect(() => {
    window.dispatchEvent(new CustomEvent('refresh-sidebar-insights'));
  }, []);

  const escapeCsvValue = useCallback((value: string | null | undefined): string => {
    if (!value) return ''
    const stringValue = String(value)
    if (stringValue.includes(',') || stringValue.includes('"') || stringValue.includes('\n') || stringValue.includes('\r')) {
      return `"${stringValue.replace(/"/g, '""')}"`
    }
    return stringValue
  }, [])

  const handleBulkExport = useCallback(() => {
    const selectedApartmentsData = apartments.filter(a => selectedApartments.has(a.id))

    const headers = ['Name', 'Größe (m²)', 'Miete (€)', 'Miete pro m²', 'Haus', 'Status']
    const csvHeader = headers.map(h => escapeCsvValue(h)).join(',')

    const csvRows = selectedApartmentsData.map(a => {
      const row = [
        a.name,
        a.groesse?.toString() || '',
        a.miete?.toString() || '',
        a.groesse && a.miete ? (a.miete / a.groesse).toFixed(2) : '',
        a.Haeuser?.name || '',
        a.status || ''
      ]
      return row.map(value => escapeCsvValue(value)).join(',')
    })

    const csvContent = [csvHeader, ...csvRows].join('\n')

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const link = document.createElement('a')
    const url = URL.createObjectURL(blob)
    link.href = url
    link.download = `wohnungen_export_${new Date().toISOString().split('T')[0]}.csv`
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 0)

    toast({
      title: "Export erfolgreich",
      description: `${selectedApartments.size} Wohnungen exportiert.`,
      variant: "success",
    })
  }, [selectedApartments, apartments, escapeCsvValue])

  const handleBulkDelete = useCallback(async () => {
    if (selectedApartments.size === 0) return;

    setIsBulkDeleting(true);
    const selectedIds = Array.from(selectedApartments);

    try {
      const response = await fetch('/api/apartments/bulk-delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: selectedIds }),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || 'Fehler beim Löschen der Wohnungen.');
      }

      // Teilerfolg (z. B. ein Mieter mit hinterlegter Kaution in der Wohnung): die Route nennt die Gründe der abgelehnten Löschungen.
      const { successCount, reasons = [] } = await response.json();

      setShowBulkDeleteConfirm(false);
      setSelectedApartments(new Set());

      toast({
        title: "Erfolg",
        description: `${successCount} Wohnungen erfolgreich gelöscht${formatBulkDeleteSuffix(selectedIds.length - successCount, reasons)}`,
        variant: "success",
      });

      await refreshTable();
      router.refresh();
    } catch (error) {
      console.error("Bulk delete error:", error);
      toast({
        title: "Fehler",
        description: error instanceof Error ? error.message : "Ein Fehler ist beim Löschen der Wohnungen aufgetreten.",
        variant: "destructive",
      });
    } finally {
      setIsBulkDeleting(false);
    }
  }, [selectedApartments, router, refreshTable]);

  // Zuerst die Auswirkung laden, dann EIN Dialog: ohne gebuchte Kaution die übliche Frage, sonst die Übersicht (ersetzt die Frage).
  const handleBulkDeleteClick = useCallback(() => {
    void starteLoeschenMitKautionen("Wohnungen", Array.from(selectedApartments), {
      einfach: () => setShowBulkDeleteConfirm(true),
      loeschen: handleBulkDelete,
    });
  }, [selectedApartments, handleBulkDelete]);

  const handleAssignHouse = useCallback(async () => {
    if (selectedHouse === "none") {
      toast({
        title: "Fehlende Auswahl",
        description: "Bitte wählen Sie ein Haus aus, um fortzufahren.",
        variant: "destructive"
      })
      return
    }

    setIsUpdating(true)

    try {
      const selectedIds = Array.from(selectedApartments)
      if (selectedIds.length === 0) return

      const response = await fetch('/api/apartments/bulk-update', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ids: selectedIds,
          updates: {
            haus_id: selectedHouse === "none" ? null : selectedHouse
          }
        })
      })

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}))
        throw new Error(errorData.error || 'Fehler beim Aktualisieren der Wohnungen.')
      }

      const { successCount } = await response.json()
      const failedCount = selectedIds.length - successCount

      if (successCount > 0) {
        toast({
          title: "Erfolgreich aktualisiert",
          description: `${successCount} von ${selectedIds.length} Wohnungen wurden erfolgreich aktualisiert.`,
          variant: "success"
        })
      }

      if (failedCount > 0) {
        toast({
          title: "Teilweise Fehler",
          description: `Bei ${failedCount} von ${selectedIds.length} Wohnungen ist ein Fehler aufgetreten.`,
          variant: "destructive"
        })
      }

      if (successCount > 0) {
        setIsAssignDialogOpen(false)
        setSelectedHouse("none")
        await refreshTable()
        setSelectedApartments(new Set())
        router.refresh()
      }
    } catch (error) {
      console.error("Fehler beim Aktualisieren der Wohnungen:", error)
      toast({
        title: "Fehler",
        description: "Es ist ein unerwarteter Fehler aufgetreten. Bitte versuchen Sie es später erneut.",
        variant: "destructive"
      })
    } finally {
      setIsUpdating(false)
    }
  }, [selectedHouse, selectedApartments, apartments, refreshTable, router]);

  const handleSuccess = useCallback((data: Wohnung) => {
    updateApartmentInList(data);
    refreshTable();
  }, [updateApartmentInList, refreshTable]);

  const handleAddWohnung = useCallback(() => {
    try {
      openWohnungModal(undefined, housesData, handleSuccess, serverApartmentCount, serverApartmentLimit, serverUserIsEligibleToAdd);
    } catch (error) {
      console.error('Error opening wohnung modal:', error);
    }
  }, [openWohnungModal, housesData, handleSuccess, serverApartmentCount, serverApartmentLimit, serverUserIsEligibleToAdd]);

  const handleEditWohnung = useCallback(async (apartment: ApartmentTableType) => {
    try {
      const existingApt = apartments.find(a => a.id === apartment.id);
      if (existingApt) {
        openWohnungModal(existingApt, housesData, handleSuccess, serverApartmentCount, serverApartmentLimit, serverUserIsEligibleToAdd);
        return;
      }

      const supabase = createBrowserClient();
      const { data: aptToEdit, error } = await supabase.from('Wohnungen').select('*, Haeuser(name)').eq('id', apartment.id).single();
      if (error || !aptToEdit) {
        console.error('Wohnung nicht gefunden oder Fehler:', error?.message);
        return;
      }
      const transformedApt = { ...aptToEdit, Haeuser: Array.isArray(aptToEdit.Haeuser) ? aptToEdit.Haeuser[0] : aptToEdit.Haeuser } as Wohnung;
      openWohnungModal(transformedApt, housesData, handleSuccess, serverApartmentCount, serverApartmentLimit, serverUserIsEligibleToAdd);
    } catch (error) {
      console.error('Fehler beim Laden der Wohnung für Bearbeitung:', error);
    }
  }, [apartments, openWohnungModal, housesData, handleSuccess, serverApartmentCount, serverApartmentLimit, serverUserIsEligibleToAdd]);

  useEffect(() => {
    const handleEditApartmentListener = async (event: Event) => {
      const customEvent = event as CustomEvent<{ id: string }>;
      const apartmentId = customEvent.detail?.id;
      if (!apartmentId) return;
      try {
        const existingApt = apartments.find(a => a.id === apartmentId);
        if (existingApt) {
          handleEditWohnung(existingApt);
          return;
        }

        const supabase = createBrowserClient();
        const { data: aptToEdit, error } = await supabase.from('Wohnungen').select('*, Haeuser(name)').eq('id', apartmentId).single();
        if (error || !aptToEdit) { console.error('Wohnung nicht gefunden oder Fehler:', error?.message); return; }
        const transformedApt = { ...aptToEdit, Haeuser: Array.isArray(aptToEdit.Haeuser) ? aptToEdit.Haeuser[0] : aptToEdit.Haeuser } as Wohnung;
        handleEditWohnung(transformedApt);
      } catch (error) { console.error('Fehler beim Laden der Wohnung für Event-Edit:', error); }
    };
    window.addEventListener('edit-apartment', handleEditApartmentListener);
    return () => window.removeEventListener('edit-apartment', handleEditApartmentListener);
  }, [apartments, handleEditWohnung]);

  const addAction = (
    <AddApartmentButton onAdd={handleAddWohnung} disabled={isAddButtonDisabled} tooltip={buttonTooltipMessage} />
  );

  return (
    <div className="flex flex-col min-h-full">
      <SecondaryRail title="Wohnungen">
        <RailSection label="Ansichten">
          <RailNavItem
            icon={Home}
            label="Wohnungen"
            active={currentTab === "apartments"}
            onClick={() => setCurrentTab("apartments")}
          />
          <RailNavItem
            icon={BarChart3}
            label="Übersicht"
            active={currentTab === "overview"}
            onClick={() => setCurrentTab("overview")}
          />
        </RailSection>

        <RailSection label="Kennzahlen">
          <RailStats>
            <RailStat
              layout="stacked"
              label="Wohnungen gesamt"
              value={numberFormatter.format(summary.total)}
              icon={<Home className="size-4 text-muted-foreground" />}
            />
            <RailStat
              layout="stacked"
              label="Frei / Vermietet"
              value={`${summary.freeCount} / ${summary.rentedCount}`}
              icon={<Key className="size-4 text-muted-foreground" />}
            />
            <RailStat
              layout="stacked"
              label="Ø Miete"
              value={currencyFormatter.format(summary.avgRent)}
              unit="/ Monat"
              icon={<Euro className="size-4 text-muted-foreground" />}
            />
            <RailStat
              layout="stacked"
              label="Ø Preis pro m²"
              value={`${decimalFormatter.format(summary.avgPricePerSqm)} €`}
              unit="/ m²"
              icon={<Ruler className="size-4 text-muted-foreground" />}
            />
          </RailStats>
        </RailSection>

        {currentTab === "apartments" && (
          <RailSection label="Filter">
            {APARTMENT_FILTERS.map(({ value, label }) => (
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

      {currentTab === "apartments" ? (
        <>
          <PageTopBar
            breadcrumbs={[{ label: "Objekte" }, { label: "Wohnungen" }]}
            tools={
              <>
                <ToolbarFilterMenu
                  groups={[
                    {
                      id: "status",
                      label: "Status",
                      options: [
                        { value: "free", label: "Frei", count: filterCounts.free },
                        { value: "rented", label: "Vermietet", count: filterCounts.rented },
                      ],
                      selected: filter === "all" ? [] : [filter],
                      onChange: (selected) => setFilter(selected[0] ?? "all"),
                    },
                    ...(houseOptions.length > 0
                      ? [{
                          id: "haus",
                          label: "Haus",
                          options: houseOptions,
                          selected: houseFilter,
                          multiple: true,
                          onChange: setHouseFilter,
                        }]
                      : []),
                  ]}
                  onReset={() => {
                    setFilter("all");
                    setHouseFilter([]);
                  }}
                />
                <ToolbarSortMenu
                  options={SORT_OPTIONS}
                  sortKey={sortKey}
                  direction={sortDirection}
                  onChange={(key, direction) => {
                    setSortKey(key as ApartmentSortKey);
                    setSortDirection(direction);
                  }}
                />
                <ToolbarSearch
                  data-testid="search-input"
                  placeholder="Wohnungen suchen…"
                  value={searchQuery}
                  onChange={setSearchQuery}
                />
              </>
            }
            actions={addAction}
          />
          <div className="flex flex-col gap-4 p-4 sm:p-6">
            <ApartmentTable
              filter={filter}
              searchQuery={searchQuery}
              houseFilter={houseFilter}
              sortKey={sortKey}
              sortDirection={sortDirection}
              onSortChange={(key, direction) => {
                setSortKey(key);
                setSortDirection(direction);
              }}
              initialApartments={apartments}
              onEdit={handleEditWohnung}
              onTableRefresh={refreshTable}
              selectedApartments={selectedApartments}
              onSelectionChange={setSelectedApartments}
              canEdit={canEdit}
              canDelete={canDelete}
              canViewMeters={canViewMeters}
            />
          </div>
          <SelectionPill
            count={selectedApartments.size}
            noun={["Wohnung", "Wohnungen"]}
            onClear={() => setSelectedApartments(new Set())}
          >
            <SelectionPillAction icon={Building2} onClick={() => setIsAssignDialogOpen(true)}>
              Haus zuweisen
            </SelectionPillAction>
            <SelectionPillAction icon={Download} onClick={handleBulkExport}>
              Exportieren
            </SelectionPillAction>
            <SelectionPillAction
              icon={isBulkDeleting ? Loader2 : Trash2}
              variant="destructive"
              onClick={handleBulkDeleteClick}
              disabled={isBulkDeleting || !canDelete}
              aria-label={`Löschen (${selectedApartments.size})`}
              className={isBulkDeleting ? "[&_svg]:animate-spin" : undefined}
            >
              {isBulkDeleting ? "Löschen…" : "Löschen"}
            </SelectionPillAction>
          </SelectionPill>
        </>
      ) : (
        <>
          <PageTopBar
            breadcrumbs={[{ label: "Objekte" }, { label: "Wohnungen" }, { label: "Übersicht" }]}
            actions={addAction}
          />
          <div className="flex flex-col gap-4 p-4 sm:p-6">
            <div className="flex flex-col gap-6 sm:gap-8 animate-in fade-in duration-300">
              {/* Wohnungen gesamt und Ø Preis pro m² stehen bereits in der Secondary Rail */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <StatCard
                  title="Leerstandsquote"
                  value={summary.total > 0 ? Number((summary.freeCount / summary.total * 100).toFixed(1)) : 0}
                  unit="%"
                  decimals
                  icon={<Key className="size-4 text-muted-foreground" />}
                  className="bg-gray-50 dark:bg-[#22272e] border border-gray-200 dark:border-[#3C4251] shadow-xs rounded-3xl"
                />
                <StatCard
                  title="Fläche Gesamt"
                  value={summary.totalSize}
                  unit="m²"
                  icon={<Home className="size-4 text-muted-foreground" />}
                  className="bg-gray-50 dark:bg-[#22272e] border border-gray-200 dark:border-[#3C4251] shadow-xs rounded-3xl"
                />
              </div>

              {/* Row 1: Details & Occupancy Chart */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <Card className="lg:col-span-7 bg-gray-50 dark:bg-[#22272e] border border-gray-200 dark:border-[#3C4251] shadow-xs rounded-[2rem] p-6">
                  <CardHeader className="px-0 pt-0">
                    <CardTitle className="text-base font-semibold">Wohnungsdetails & Mieteinnahmen</CardTitle>
                  </CardHeader>
                  <CardContent className="px-0 pb-0 space-y-4">
                    <div className="grid grid-cols-2 gap-4">
                      <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/20">
                        <span className="text-xs text-muted-foreground block mb-1">Mieteinnahmen (IST)</span>
                        <span className="text-xl font-bold text-emerald-600 dark:text-emerald-400">
                          {currencyFormatter.format(summary.occupiedRent)}
                        </span>
                      </div>
                      <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/20">
                        <span className="text-xs text-muted-foreground block mb-1">Leerstand (Potential)</span>
                        <span className="text-xl font-bold text-amber-600 dark:text-amber-400">
                          {currencyFormatter.format(summary.vacantRent)}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-col gap-2 max-h-[160px] overflow-y-auto pr-2">
                      <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Wohnungen</h4>
                      {apartments.map(a => (
                        <div key={a.id} className="flex justify-between items-center text-sm border-b border-gray-100 dark:border-gray-800 pb-2">
                          <span className="font-medium">{a.name} ({a.Haeuser?.name || 'Kein Haus'})</span>
                          <span className="text-muted-foreground text-xs">{a.groesse} m² • {currencyFormatter.format(a.miete ?? 0)}</span>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>

                <Card className="lg:col-span-5 bg-gray-50 dark:bg-[#22272e] border border-gray-200 dark:border-[#3C4251] shadow-xs rounded-[2rem] p-6 flex flex-col justify-between">
                  <CardHeader className="px-0 pt-0 pb-2">
                    <CardTitle className="text-base font-semibold">Belegungs- & Verfügbarkeitsstatus</CardTitle>
                  </CardHeader>
                  <CardContent className="px-0 pb-0 flex-1 min-h-[260px]">
                    <ApartmentsOccupancyDonutChart apartments={apartments} />
                  </CardContent>
                </Card>
              </div>

              {/* Row 2: Size Distribution Chart & €/m² Chart */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <Card className="lg:col-span-5 bg-gray-50 dark:bg-[#22272e] border border-gray-200 dark:border-[#3C4251] shadow-xs rounded-[2rem] p-6 flex flex-col justify-between">
                  <CardHeader className="px-0 pt-0 pb-2">
                    <CardTitle className="text-base font-semibold">Größenverteilung der Wohnungen</CardTitle>
                  </CardHeader>
                  <CardContent className="px-0 pb-0 flex-1 min-h-[260px]">
                    <ApartmentsSizeDonutChart apartments={apartments} />
                  </CardContent>
                </Card>

                <Card className="lg:col-span-7 bg-gray-50 dark:bg-[#22272e] border border-gray-200 dark:border-[#3C4251] shadow-xs rounded-[2rem] p-6 flex flex-col justify-between">
                  <CardHeader className="px-0 pt-0 pb-2">
                    <CardTitle className="text-base font-semibold">Durchschnittliche Quadratmetermiete nach Größenklasse</CardTitle>
                  </CardHeader>
                  <CardContent className="px-0 pb-0 flex-1 min-h-[260px]">
                    <ApartmentsRentPerSqmBarChart apartments={apartments} />
                  </CardContent>
                </Card>
              </div>
            </div>
          </div>
        </>
      )}

      <AlertDialog open={showBulkDeleteConfirm} onOpenChange={setShowBulkDeleteConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Mehrere Wohnungen löschen?</AlertDialogTitle>
            <AlertDialogDescription>
              Möchten Sie wirklich {selectedApartments.size} Wohnungen löschen? Diese Aktion kann nicht rückgängig gemacht werden.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isBulkDeleting}>Abbrechen</AlertDialogCancel>
            <AlertDialogAction onClick={() => handleBulkDelete()} disabled={isBulkDeleting} className="bg-red-600 hover:bg-red-700">
              {isBulkDeleting ? "Lösche..." : `${selectedApartments.size} Wohnungen löschen`}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={isAssignDialogOpen} onOpenChange={setIsAssignDialogOpen}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>Haus zuweisen</DialogTitle>
            <DialogDescription>
              Weisen Sie {selectedApartments.size} {selectedApartments.size === 1 ? 'ausgewählter Wohnung' : 'ausgewählten Wohnungen'} ein Haus zu.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid grid-cols-4 items-center gap-4">
              <Label htmlFor="house" className="text-right">
                Haus
              </Label>
              <Select
                value={selectedHouse}
                onValueChange={setSelectedHouse}
                disabled={isUpdating}
              >
                <SelectTrigger className="col-span-3">
                  <SelectValue placeholder="Haus auswählen" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Kein Haus</SelectItem>
                  {housesData.map((house) => (
                    <SelectItem key={house.id} value={house.id}>
                      {house.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsAssignDialogOpen(false)}
              disabled={isUpdating}
            >
              Abbrechen
            </Button>
            <Button
              type="button"
              onClick={handleAssignHouse}
              disabled={!selectedHouse || isUpdating}
            >
              {isUpdating ? 'Wird gespeichert...' : 'Zuweisen'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
