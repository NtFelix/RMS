"use client";

import { useState, useRef, useCallback } from "react";
import { useTabParams } from "@/hooks/use-tab-params";
import { House, type SortKey, type SortDirection } from "@/components/tables/house-table";
import { useModalStore } from "@/hooks/use-modal-store";
import { ObjektePageBar } from "@/components/objekte/objekte-top-bar";
import { useObjekteSteuerung } from "@/components/objekte/objekte-rahmen";
import { AddHouseButton, HousesTab } from "./components/haeuser-houses-tab";
import { OverviewTab } from "./components/haeuser-overview-tab";
import { HouseBulkDeleteDialog } from "./components/house-bulk-delete-dialog";
import { useHaeuserMetrics } from "./components/use-haeuser-metrics";
import { useHouseBulkActions } from "./components/use-house-bulk-actions";

interface HaeuserClientViewProps {
  enrichedHaeuser: House[];
  canCreate?: boolean;
  canEdit?: boolean;
  canDelete?: boolean;
}

type HaeuserTab = "houses" | "overview";
const VALID_HAEUSER_TABS = ["houses", "overview"] as const;

export default function HaeuserClientView({ enrichedHaeuser, canCreate = true, canEdit = true, canDelete = true }: HaeuserClientViewProps) {
  const [currentTab, setCurrentTab] = useTabParams<HaeuserTab>("houses", VALID_HAEUSER_TABS);
  const [filter, setFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [cityFilter, setCityFilter] = useState<string[]>([]);
  const [sortKey, setSortKey] = useState<SortKey>("name");
  const [sortDirection, setSortDirection] = useState<SortDirection>("asc");
  const tableReloadRef = useRef<() => void>(null);
  const openHouseModal = useModalStore((s) => s.openHouseModal);

  const refreshTable = useCallback(() => {
    if (tableReloadRef.current) {
      tableReloadRef.current();
    }
  }, []);

  const {
    selectedHouses,
    showBulkDeleteConfirm,
    isBulkDeleting,
    dispatchBulk,
    handleBulkExport,
    handleBulkDelete,
    handleBulkDeleteClick,
  } = useHouseBulkActions(enrichedHaeuser, refreshTable);
  const { summary, financialMetrics, efficiencyMetrics, filterCounts } = useHaeuserMetrics(enrichedHaeuser);

  const handleAdd = useCallback(() => {
    try {
      openHouseModal(undefined, refreshTable);
    } catch (error) {
      console.error('Error opening house modal:', error);
    }
  }, [openHouseModal, refreshTable]);

  const handleEdit = useCallback(
    (house: House) => {
      try {
        openHouseModal(house, refreshTable, canDelete);
      } catch (error) {
        console.error('Error opening house modal:', error);
      }
    },
    [openHouseModal, refreshTable, canDelete]
  );

  // Rail und Top-Bar gehören zum Layout (objekte): Ansicht und Filter dorthin melden
  useObjekteSteuerung({
    liste: "haeuser",
    tab: currentTab,
    setTab: setCurrentTab as (tab: string) => void,
    filter,
    setFilter,
    filterCounts: { ...filterCounts },
  });

  return (
    <div className="flex flex-col min-h-full">
      {currentTab === "houses" ? (
        <HousesTab
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          filter={filter}
          onFilterChange={setFilter}
          filterCounts={filterCounts}
          cityFilter={cityFilter}
          onCityFilterChange={setCityFilter}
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
          onAdd={handleAdd}
          onEdit={handleEdit}
          enrichedHaeuser={enrichedHaeuser}
          tableReloadRef={tableReloadRef}
        />
      ) : (
        <>
          <ObjektePageBar
            breadcrumbs={[{ label: "Objekte" }, { label: "Häuser" }, { label: "Übersicht" }]}
            actions={<AddHouseButton onAdd={handleAdd} canCreate={canCreate} />}
          />
          <div className="flex flex-col gap-4 p-4 sm:p-6">
            <OverviewTab
              enrichedHaeuser={enrichedHaeuser}
              summary={summary}
              financialMetrics={financialMetrics}
              efficiencyMetrics={efficiencyMetrics}
            />
          </div>
        </>
      )}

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
