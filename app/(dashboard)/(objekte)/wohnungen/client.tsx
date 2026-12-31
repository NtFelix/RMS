"use client";

import { useState, useCallback, useEffect, useEffectEvent, useMemo } from "react";
import { Download, Trash2, Building2, Loader2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ApartmentTable, type ApartmentSortKey, type SortDirection } from "@/components/tables/apartment-table";
import { createClient as createBrowserClient } from "@/utils/supabase/client";
import type { Wohnung } from "@/types/Wohnung";
import { useModalStore } from "@/hooks/use-modal-store";
import type { Apartment as ApartmentTableType } from "@/components/tables/apartment-table";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import {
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
import { ObjektePageBar } from "@/components/objekte/objekte-top-bar";
import { useObjekteSteuerung } from "@/components/objekte/objekte-rahmen";
import { formatBulkDeleteSuffix } from "@/lib/bulk-delete-summary";
import { starteLoeschenMitKautionen } from "@/lib/kautionen-loeschen";
import { buildCsvContent, downloadCsv } from "@/lib/csv-export";
import { APARTMENT_CSV_HEADERS, mapApartmentToCsvRow } from "@/lib/csv-export-mappers";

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

const SORT_OPTIONS: { value: ApartmentSortKey; label: string }[] = [
  { value: "name", label: "Name" },
  { value: "groesse", label: "Größe" },
  { value: "miete", label: "Miete" },
  { value: "pricePerSqm", label: "Miete pro m²" },
  { value: "haus", label: "Haus" },
  { value: "status", label: "Status" },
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
  const filterCounts = useMemo(() => {
    const free = apartments.filter((a) => a.status === "frei").length;
    return { all: apartments.length, free, rented: apartments.length - free };
  }, [apartments]);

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

  const handleBulkExport = useCallback(() => {
    const selectedApartmentsData = apartments.filter(a => selectedApartments.has(a.id))
    const csvContent = buildCsvContent(
      APARTMENT_CSV_HEADERS,
      selectedApartmentsData.map(mapApartmentToCsvRow)
    )
    downloadCsv(csvContent, `wohnungen_export_${new Date().toISOString().split('T')[0]}.csv`)

    toast({
      title: "Export erfolgreich",
      description: `${selectedApartments.size} Wohnungen exportiert.`,
      variant: "success",
    })
  }, [selectedApartments, apartments])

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

  // Effect Event: liest immer die aktuellen apartments/handleEditWohnung, ohne den Listener bei jeder Änderung neu zu registrieren
  const onEditApartmentEvent = useEffectEvent(async (event: Event) => {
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
  });

  useEffect(() => {
    const handleEditApartmentListener = (event: Event) => { void onEditApartmentEvent(event); };
    window.addEventListener('edit-apartment', handleEditApartmentListener);
    return () => window.removeEventListener('edit-apartment', handleEditApartmentListener);
  }, []);

  // Rail und Top-Bar gehören zum Layout (objekte): Ansicht und Filter dorthin melden
  useObjekteSteuerung({
    liste: "wohnungen",
    filter,
    setFilter,
    filterCounts: { ...filterCounts },
  });

  const addAction = (
    <AddApartmentButton onAdd={handleAddWohnung} disabled={isAddButtonDisabled} tooltip={buttonTooltipMessage} />
  );

  return (
    <div className="flex flex-1 flex-col">
      <ObjektePageBar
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
