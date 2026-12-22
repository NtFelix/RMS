"use client";

import { Building, Home, Key, Building2, BarChart3 } from "lucide-react";
import { SecondaryRail, RailSection, RailNavItem, RailStats, RailStat, RailMeter } from "@/components/dashboard/shell";
import type { HaeuserSummary, HouseFilterCounts } from "./use-haeuser-metrics";

export type HaeuserTab = "houses" | "overview";

const HOUSE_FILTERS = [
  { value: "all" as const, label: "Alle Häuser" },
  { value: "full" as const, label: "Voll belegt" },
  { value: "vacant" as const, label: "Mit freien Wohnungen" },
];

/** Sekundäre Leiste der Häuser-Seite: Kennzahlen, Ansichten und (in der Tabelle) Belegungsfilter. */
export function HaeuserRail({
  summary,
  currentTab,
  onTabChange,
  filter,
  onFilterChange,
  filterCounts,
}: {
  summary: HaeuserSummary;
  currentTab: HaeuserTab;
  onTabChange: (tab: HaeuserTab) => void;
  filter: string;
  onFilterChange: (filter: string) => void;
  filterCounts: HouseFilterCounts;
}) {
  return (
    <SecondaryRail title="Häuser">
      <RailSection label="Übersicht">
        <RailStats>
          <RailStat
            label="Häuser gesamt"
            value={summary.totalHouses}
            icon={<Building className="size-4 text-muted-foreground" />}
          />
          <RailStat
            label="Wohnungen gesamt"
            value={summary.totalApartments}
            icon={<Home className="size-4 text-muted-foreground" />}
          />
          <RailStat
            label="Freie Wohnungen"
            value={summary.freeApartments}
            icon={<Key className="size-4 text-muted-foreground" />}
          />
          {summary.totalApartments > 0 && (
            <RailMeter
              embedded
              label="Belegung"
              value={(summary.totalApartments - summary.freeApartments) / summary.totalApartments}
            />
          )}
        </RailStats>
      </RailSection>

      <RailSection label="Ansichten">
        <RailNavItem
          icon={Building2}
          label="Häuser"
          active={currentTab === "houses"}
          onClick={() => onTabChange("houses")}
        />
        <RailNavItem
          icon={BarChart3}
          label="Übersicht"
          active={currentTab === "overview"}
          onClick={() => onTabChange("overview")}
        />
      </RailSection>

      {currentTab === "houses" && (
        <RailSection label="Filter">
          {HOUSE_FILTERS.map(({ value, label }) => (
            <RailNavItem
              key={value}
              data-testid={`filter-${value}`}
              label={label}
              active={filter === value}
              count={filterCounts[value]}
              onClick={() => onFilterChange(value)}
            />
          ))}
        </RailSection>
      )}
    </SecondaryRail>
  );
}
