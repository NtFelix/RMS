"use client";

import { useCallback, useReducer } from "react";
import { useRouter } from "next/navigation";
import type { House } from "@/components/tables/house-table";
import { toast } from "@/hooks/use-toast";
import { formatBulkDeleteSuffix } from "@/lib/bulk-delete-summary";
import { starteLoeschenMitKautionen } from "@/lib/kautionen-loeschen";
import { buildCsvContent, downloadCsv } from "@/lib/csv-export";
import { HOUSE_CSV_HEADERS, mapHouseToCsvRow } from "@/lib/csv-export-mappers";

interface BulkState {
  selectedHouses: Set<string>;
  showBulkDeleteConfirm: boolean;
  isBulkDeleting: boolean;
}

type BulkAction =
  | { type: "SET_SELECTED"; payload: Set<string> }
  | { type: "TOGGLE_BULK_DELETE_CONFIRM"; payload: boolean }
  | { type: "SET_BULK_DELETING"; payload: boolean }
  | { type: "RESET_BULK" };

function bulkReducer(state: BulkState, action: BulkAction): BulkState {
  switch (action.type) {
    case "SET_SELECTED":
      return { ...state, selectedHouses: action.payload };
    case "TOGGLE_BULK_DELETE_CONFIRM":
      return { ...state, showBulkDeleteConfirm: action.payload };
    case "SET_BULK_DELETING":
      return { ...state, isBulkDeleting: action.payload };
    case "RESET_BULK":
      return { selectedHouses: new Set(), showBulkDeleteConfirm: false, isBulkDeleting: false };
    default:
      return state;
  }
}

/** Auswahl und Sammelaktionen (Export, Löschen) der Häusertabelle. */
export function useHouseBulkActions(enrichedHaeuser: House[], refreshTable: () => void) {
  const router = useRouter();
  const [{ selectedHouses, showBulkDeleteConfirm, isBulkDeleting }, dispatchBulk] = useReducer(bulkReducer, {
    selectedHouses: new Set<string>(),
    showBulkDeleteConfirm: false,
    isBulkDeleting: false,
  });

  const handleBulkExport = useCallback(() => {
    const selectedHousesData = enrichedHaeuser.filter(h => selectedHouses.has(h.id))
    const csvContent = buildCsvContent(
      HOUSE_CSV_HEADERS,
      selectedHousesData.map(mapHouseToCsvRow)
    )
    downloadCsv(csvContent, `haeuser_export_${new Date().toISOString().split('T')[0]}.csv`)

    toast({
      title: "Export erfolgreich",
      description: `${selectedHouses.size} Häuser exportiert.`,
      variant: "success",
    })
  }, [selectedHouses, enrichedHaeuser])

  const handleBulkDelete = useCallback(async () => {
    if (selectedHouses.size === 0) {
      toast({
        title: "Keine Auswahl",
        description: "Bitte wählen Sie mindestens ein Haus zum Löschen aus.",
        variant: "destructive",
      });
      return;
    }

    dispatchBulk({ type: "SET_BULK_DELETING", payload: true });
    const selectedIds = Array.from(selectedHouses);

    try {
      const response = await fetch('/api/haeuser/bulk-delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: selectedIds }),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || 'Fehler beim Löschen der Häuser.');
      }

      // Teilerfolg (z. B. ein Mieter mit hinterlegter Kaution im Haus): die Route nennt die Gründe der abgelehnten Löschungen.
      const { successCount, reasons = [] } = await response.json();

      toast({
        title: "Erfolg",
        description: `${successCount} Häuser erfolgreich gelöscht${formatBulkDeleteSuffix(selectedIds.length - successCount, reasons)}`,
        variant: "success",
      });

      refreshTable();
      router.refresh();
    } catch (error) {
      console.error("Bulk delete error:", error);
      toast({
        title: "Fehler",
        description: error instanceof Error ? error.message : "Ein Fehler ist beim Löschen der Häuser aufgetreten.",
        variant: "destructive",
      });
    } finally {
      dispatchBulk({ type: "RESET_BULK" });
    }
  }, [selectedHouses, router, refreshTable]);

  // Zuerst die Auswirkung laden, dann EIN Dialog: ohne gebuchte Kaution die übliche Frage, sonst die Übersicht (ersetzt die Frage).
  // Abbruch der Übersicht löscht nichts und lässt die Auswahl erhalten.
  const handleBulkDeleteClick = useCallback(() => {
    void starteLoeschenMitKautionen("Haeuser", Array.from(selectedHouses), {
      einfach: () => dispatchBulk({ type: "TOGGLE_BULK_DELETE_CONFIRM", payload: true }),
      loeschen: handleBulkDelete,
    });
  }, [selectedHouses, handleBulkDelete]);

  return {
    selectedHouses,
    showBulkDeleteConfirm,
    isBulkDeleting,
    dispatchBulk,
    handleBulkExport,
    handleBulkDelete,
    handleBulkDeleteClick,
  };
}
