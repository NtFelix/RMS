"use client";

import { ObjektePageBar } from "@/components/objekte/objekte-top-bar";

import { useMemo } from "react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Plus, Download, Trash2, Loader2 } from "lucide-react";
import { HouseTable, House, type SortKey, type SortDirection } from "@/components/tables/house-table";
import {
  ToolbarFilterMenu,
  ToolbarSortMenu,
  ToolbarSearch,
  ToolbarPrimaryButton,
  SelectionPill,
  SelectionPillAction,
  type PageBreadcrumb,
} from "@/components/dashboard/shell";
import { useOnboardingStore } from "@/hooks/use-onboarding-store";
import type { HouseFilterCounts } from "./use-haeuser-metrics";

export function AddHouseButton({ onAdd, canCreate }: { onAdd: () => void; canCreate: boolean }) {
  const button = (
    <ToolbarPrimaryButton
      id="create-object-btn"
      icon={Plus}
      aria-label="Haus hinzufügen"
      disabled={!canCreate}
      onClick={() => {
        useOnboardingStore.getState().completeStep('create-house-start');
        onAdd();
      }}
    >
      Neues Haus
    </ToolbarPrimaryButton>
  );

  if (canCreate) return button;

  // Disabled Buttons feuern keine Pointer-Events: Tooltip hängt am umgebenden span
  return (
    <TooltipProvider delayDuration={100}>
      <Tooltip>
        <TooltipTrigger asChild>
          <span className="inline-block cursor-not-allowed">{button}</span>
        </TooltipTrigger>
        <TooltipContent side="bottom" align="center" sideOffset={5}>
          Keine Berechtigung zum Erstellen
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: "name", label: "Name" },
  { value: "ort", label: "Ort" },
  { value: "size", label: "Größe" },
  { value: "rent", label: "Miete" },
  { value: "pricePerSqm", label: "Miete pro m²" },
  { value: "status", label: "Status" },
];

/** Filter, Sortierung und Suche der Häuserseite in der Top-Bar; das Portfolio hat keine Sortierung. */
export function HaeuserWerkzeuge({
  breadcrumbs,
  enrichedHaeuser,
  searchQuery,
  onSearchChange,
  filter,
  onFilterChange,
  filterCounts,
  cityFilter,
  onCityFilterChange,
  sort,
  onAdd,
  canCreate,
}: {
  breadcrumbs: PageBreadcrumb[];
  enrichedHaeuser: House[];
  searchQuery: string;
  onSearchChange: (value: string) => void;
  filter: string;
  onFilterChange: (filter: string) => void;
  filterCounts: Pick<HouseFilterCounts, "full" | "vacant">;
  cityFilter: string[];
  onCityFilterChange: (cities: string[]) => void;
  sort?: { key: SortKey; direction: SortDirection; onChange: (key: SortKey, direction: SortDirection) => void };
  onAdd: () => void;
  canCreate: boolean;
}) {
  // Orte mit Anzahl Häuser, alphabetisch
  const cityOptions = useMemo(() => {
    const counts = new Map<string, number>();
    enrichedHaeuser.forEach((h) => {
      if (h.ort) counts.set(h.ort, (counts.get(h.ort) ?? 0) + 1);
    });
    return [...counts.entries()]
      .sort(([a], [b]) => a.localeCompare(b, "de-DE"))
      .map(([value, count]) => ({ value, label: value, count }));
  }, [enrichedHaeuser]);

  return (
    <ObjektePageBar
      breadcrumbs={breadcrumbs}
      tools={
        <>
          <ToolbarFilterMenu
            groups={[
              {
                id: "belegung",
                label: "Belegung",
                options: [
                  { value: "full", label: "Voll belegt", count: filterCounts.full },
                  { value: "vacant", label: "Mit freien Wohnungen", count: filterCounts.vacant },
                ],
                selected: filter === "all" ? [] : [filter],
                onChange: (selected) => onFilterChange(selected[0] ?? "all"),
              },
              {
                id: "ort",
                label: "Ort",
                options: cityOptions,
                selected: cityFilter,
                multiple: true,
                onChange: onCityFilterChange,
              },
            ]}
            onReset={() => {
              onFilterChange("all");
              onCityFilterChange([]);
            }}
          />
          {sort && (
            <ToolbarSortMenu
              options={SORT_OPTIONS}
              sortKey={sort.key}
              direction={sort.direction}
              onChange={(key, direction) => sort.onChange(key as SortKey, direction)}
            />
          )}
          <ToolbarSearch
            data-testid="search-input"
            placeholder="Häuser suchen…"
            value={searchQuery}
            onChange={onSearchChange}
          />
        </>
      }
      actions={<AddHouseButton onAdd={onAdd} canCreate={canCreate} />}
    />
  );
}

export function HousesTab({
  searchQuery,
  onSearchChange,
  filter,
  onFilterChange,
  filterCounts,
  cityFilter,
  onCityFilterChange,
  sortKey,
  sortDirection,
  onSortChange,
  selectedHouses,
  onClearSelection,
  onBulkExport,
  onBulkDeleteClick,
  flags,
  onAdd,
  onEdit,
  enrichedHaeuser,
  tableReloadRef,
  onSelectionChange,
}: {
  searchQuery: string;
  onSearchChange: (value: string) => void;
  filter: string;
  onFilterChange: (filter: string) => void;
  filterCounts: Pick<HouseFilterCounts, "full" | "vacant">;
  cityFilter: string[];
  onCityFilterChange: (cities: string[]) => void;
  sortKey: SortKey;
  sortDirection: SortDirection;
  onSortChange: (key: SortKey, direction: SortDirection) => void;
  selectedHouses: Set<string>;
  onClearSelection: () => void;
  onBulkExport: () => void;
  onBulkDeleteClick: () => void;
  flags: { isBulkDeleting: boolean; canCreate: boolean; canEdit: boolean; canDelete: boolean };
  onAdd: () => void;
  onEdit: (house: House) => void;
  enrichedHaeuser: House[];
  tableReloadRef: React.MutableRefObject<(() => void) | null>;
  onSelectionChange: (selected: Set<string>) => void;
}) {
  return (
    <>
      <HaeuserWerkzeuge
        breadcrumbs={[{ label: "Objekte" }, { label: "Häuser" }]}
        enrichedHaeuser={enrichedHaeuser}
        searchQuery={searchQuery}
        onSearchChange={onSearchChange}
        filter={filter}
        onFilterChange={onFilterChange}
        filterCounts={filterCounts}
        cityFilter={cityFilter}
        onCityFilterChange={onCityFilterChange}
        sort={{ key: sortKey, direction: sortDirection, onChange: onSortChange }}
        onAdd={onAdd}
        canCreate={flags.canCreate}
      />
      <div className="flex flex-col gap-4 p-4 sm:p-6">
        <HouseTable
          filter={filter}
          searchQuery={searchQuery}
          cityFilter={cityFilter}
          sortKey={sortKey}
          sortDirection={sortDirection}
          onSortChange={onSortChange}
          reloadRef={tableReloadRef}
          onEdit={onEdit}
          initialHouses={enrichedHaeuser}
          selectedHouses={selectedHouses}
          onSelectionChange={onSelectionChange}
          canEdit={flags.canEdit}
          canDelete={flags.canDelete}
        />
      </div>
      <SelectionPill count={selectedHouses.size} noun={["Haus", "Häuser"]} onClear={onClearSelection}>
        <SelectionPillAction icon={Download} onClick={onBulkExport}>
          Exportieren
        </SelectionPillAction>
        <SelectionPillAction
          icon={flags.isBulkDeleting ? Loader2 : Trash2}
          variant="destructive"
          onClick={onBulkDeleteClick}
          disabled={flags.isBulkDeleting || !flags.canDelete}
          aria-label={`Löschen (${selectedHouses.size})`}
          className={flags.isBulkDeleting ? "[&_svg]:animate-spin" : undefined}
        >
          {flags.isBulkDeleting ? "Löschen…" : "Löschen"}
        </SelectionPillAction>
      </SelectionPill>
    </>
  );
}
