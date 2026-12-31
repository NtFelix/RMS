"use client";

import { useState, useRef, useCallback, useEffect, useMemo } from "react";
import { useTabParams } from "@/hooks/use-tab-params";
import { House, type SortKey, type SortDirection } from "@/components/tables/house-table";
import { useModalStore } from "@/hooks/use-modal-store";
import { ObjektePageBar } from "@/components/objekte/objekte-top-bar";
import { useHausVorschau, useObjekteSteuerung } from "@/components/objekte/objekte-rahmen";
import { HAEUSER_ANSICHTEN, HAEUSER_START, gemerkteHaeuserAnsicht, merkeHaeuserAnsicht, type HaeuserAnsicht } from "@/components/houses/ansicht";
import { Portfolio, type HausHuelle } from "@/components/houses/gebaeude/portfolio";
import { HouseContextMenu } from "@/components/houses/house-context-menu";
import { filterHaeuser } from "@/components/houses/filter-haeuser";
import { formatPlzOrt } from "@/lib/address";
import { AddHouseButton, HaeuserWerkzeuge, HousesTab } from "./components/haeuser-houses-tab";
import { OverviewTab } from "./components/haeuser-overview-tab";
import { HouseBulkDeleteDialog } from "./components/house-bulk-delete-dialog";
import { useHaeuserMetrics } from "./components/use-haeuser-metrics";
import { useHouseBulkActions } from "./components/use-house-bulk-actions";

interface HaeuserClientViewProps {
  enrichedHaeuser: House[];
  /** Zuletzt gewählte Ansicht laut Cookie; gilt, wenn die Adresse keine nennt. */
  startAnsicht?: HaeuserAnsicht;
  canCreate?: boolean;
  canEdit?: boolean;
  canDelete?: boolean;
}

const anschriftVon = (h: House) => [h.strasse, formatPlzOrt(h.plz, h.ort)].filter(Boolean).join(", ");

export default function HaeuserClientView({
  enrichedHaeuser,
  startAnsicht = HAEUSER_START,
  canCreate = true,
  canEdit = true,
  canDelete = true,
}: HaeuserClientViewProps) {
  // Die Wahl im Browser vor dem Wert vom Server: ohne Einwilligung kennt der Server sie nicht
  const [gemerkt, setGemerkt] = useState(() => gemerkteHaeuserAnsicht() ?? startAnsicht);
  const [currentTab, setCurrentTab] = useTabParams<HaeuserAnsicht>(gemerkt, HAEUSER_ANSICHTEN);
  if (currentTab !== gemerkt) setGemerkt(currentTab);
  useEffect(() => merkeHaeuserAnsicht(currentTab), [currentTab]);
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

  // Für den Übergang ins Haus: das Gebäude steht dort schon, bevor die Daten des Hauses da sind
  const vorschau = useMemo(
    () =>
      enrichedHaeuser.map((h) => ({
        id: h.id,
        name: h.name,
        anschrift: anschriftVon(h),
        belegung: h.belegung ?? [],
      })),
    [enrichedHaeuser],
  );

  const portfolioHaeuser = useMemo(
    () =>
      filterHaeuser(enrichedHaeuser, { filter, cityFilter, searchQuery }).map((h) => ({
        id: h.id,
        name: h.name,
        ort: h.ort,
        belegung: h.belegung ?? [],
        anschrift: anschriftVon(h),
        flaeche: Number(h.size) || 0,
        mieten: h.mieten,
      })),
    [enrichedHaeuser, filter, cityFilter, searchQuery],
  );
  useHausVorschau(vorschau, portfolioHaeuser);

  // Rechtsklick auf ein Haus im Portfolio: dasselbe Menü wie auf einer Tabellenzeile. Nach dem Löschen liefert die
  // Server Action die Seite neu, einen eigenen Reload braucht es nicht.
  const mitKontextmenue: HausHuelle = ({ id }, link) => {
    const house = enrichedHaeuser.find((h) => h.id === id);
    if (!house) return link;
    return (
      <HouseContextMenu house={house} onEdit={() => handleEdit(house)} onRefresh={() => {}} canEdit={canEdit} canDelete={canDelete}>
        {link}
      </HouseContextMenu>
    );
  };

  return (
    <div className="flex flex-1 flex-col">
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
      ) : currentTab === "portfolio" ? (
        <>
          <HaeuserWerkzeuge
            breadcrumbs={[{ label: "Objekte" }, { label: "Häuser" }]}
            enrichedHaeuser={enrichedHaeuser}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            filter={filter}
            onFilterChange={setFilter}
            filterCounts={filterCounts}
            cityFilter={cityFilter}
            onCityFilterChange={setCityFilter}
            onAdd={handleAdd}
            canCreate={canCreate}
          />
          <div className="flex flex-1 flex-col p-4 sm:p-6">
            <Portfolio haeuser={portfolioHaeuser} gefiltert={enrichedHaeuser.length > 0} hausHuelle={mitKontextmenue} />
          </div>
        </>
      ) : (
        <>
          <ObjektePageBar
            breadcrumbs={[{ label: "Objekte" }, { label: "Häuser" }, { label: "Auswertung" }]}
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
