"use client";

import { useCallback, useRef, useState } from "react";
import type { House, SortDirection, SortKey } from "@/components/tables/house-table";
import { useObjekteSteuerung } from "@/components/objekte/objekte-rahmen";
import { HousesTab } from "./components/haeuser-houses-tab";
import { HouseBulkDeleteDialog } from "./components/house-bulk-delete-dialog";
import { useHaeuserListe } from "./components/use-haeuser-liste";
import { useHouseBulkActions } from "./components/use-house-bulk-actions";

interface HaeuserClientViewProps {
  enrichedHaeuser: House[];
  canCreate?: boolean;
  canEdit?: boolean;
  canDelete?: boolean;
}

export default function HaeuserClientView({
  enrichedHaeuser,
  canCreate = true,
  canEdit = true,
  canDelete = true,
}: HaeuserClientViewProps) {
  const [sortKey, setSortKey] = useState<SortKey>("name");
  const [sortDirection, setSortDirection] = useState<SortDirection>("asc");
  const tableReloadRef = useRef<() => void>(null);
  const refreshTable = useCallback(() => tableReloadRef.current?.(), []);

  const { werkzeuge, steuerung, bearbeiten } = useHaeuserListe(enrichedHaeuser, { canCreate, canDelete }, refreshTable);
  const {
    selectedHouses,
    showBulkDeleteConfirm,
    isBulkDeleting,
    dispatchBulk,
    handleBulkExport,
    handleBulkDelete,
    handleBulkDeleteClick,
  } = useHouseBulkActions(enrichedHaeuser, refreshTable);

  // Rail und Top-Bar gehören zum Layout (objekte): die Filter dorthin melden
  useObjekteSteuerung({ seite: "haeuser", ...steuerung });

  return (
    <div className="flex flex-1 flex-col">
      <HousesTab
        {...werkzeuge}
        sortKey={sortKey}
        sortDirection={sortDirection}
        onSortChange={(key, direction) => {
          setSortKey(key);
          setSortDirection(direction);
        }}
        selectedHouses={selectedHouses}
        onSelectionChange={(selected) => dispatchBulk({ type: "SET_SELECTED", payload: selected })}
        onClearSelection={() => dispatchBulk({ type: "SET_SELECTED", payload: new Set() })}
        onBulkExport={handleBulkExport}
        onBulkDeleteClick={handleBulkDeleteClick}
        flags={{ isBulkDeleting, canCreate, canEdit, canDelete }}
        onEdit={bearbeiten}
        tableReloadRef={tableReloadRef}
      />

      <HouseBulkDeleteDialog
        open={showBulkDeleteConfirm}
        onOpenChange={(open) => dispatchBulk({ type: "TOGGLE_BULK_DELETE_CONFIRM", payload: open })}
        count={selectedHouses.size}
        isDeleting={isBulkDeleting}
        onConfirm={() => handleBulkDelete()}
      />
    </div>
  );
}
