"use client";

import { useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { BaseDonutChart } from "@/components/dashboard/dashboard-charts";
import type { OptimizedNebenkosten } from "@/types/optimized-betriebskosten";
import { computeCategoriesData, computeHouseShares } from "./calculations";
import { CURRENCY_FORMATTER, HOUSE_CHART_COLORS } from "./format";

const formatValue = (val: number) => CURRENCY_FORMATTER.format(val);

interface DonutCenterProps {
  /** Index des Segments unter der Maus, null ohne Hover */
  hoveredIndex: number | null;
  segments: { name: string; value: number }[];
  total: number;
  /** Unterzeile ohne Hover, z. B. "Alle Häuser" */
  caption: string;
  /** Name, falls das Segment fehlt */
  fallbackName: string;
}

/** Wert in der Mitte des Donuts: Gesamtsumme oder das Segment unter der Maus */
function DonutCenter({ hoveredIndex, segments, total, caption, fallbackName }: DonutCenterProps) {
  if (hoveredIndex === null) {
    return (
      <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none select-none text-center mt-0.5 px-3">
        <span className="text-lg font-black tracking-tight leading-none text-zinc-900 dark:text-zinc-50 ">
          {CURRENCY_FORMATTER.format(total)}
        </span>
        <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest mt-1.5">
          Gesamtkosten
        </span>
        <span className="text-[8px] text-zinc-400 dark:text-zinc-500 font-semibold uppercase tracking-wider mt-1">
          {caption}
        </span>
      </div>
    );
  }

  const segment = segments[hoveredIndex];
  const value = segment?.value || 0;
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none select-none text-center mt-0.5 px-3">
      <span className="text-lg font-black tracking-tight leading-none text-primary ">
        {CURRENCY_FORMATTER.format(value)}
      </span>
      <span className="text-[10px] font-bold text-primary uppercase tracking-widest mt-1.5 truncate max-w-[120px]">
        {segment?.name || fallbackName}
      </span>
      <span className="text-[8px] text-zinc-400 dark:text-zinc-500 font-semibold uppercase tracking-wider mt-1">
        {Math.round((value / (total || 1)) * 100)}% Anteil
      </span>
    </div>
  );
}

interface CategoryDistributionCardProps {
  categoryTotals: Record<string, number>;
  totalCosts: number;
}

/** Betriebskosten-Verteilung nach Nebenkostenarten */
export function CategoryDistributionCard({ categoryTotals, totalCosts }: CategoryDistributionCardProps) {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const categoriesData = useMemo(() => computeCategoriesData(categoryTotals), [categoryTotals]);

  return (
    <Card className="lg:col-span-4 bg-gray-50 dark:bg-[#22272e] border border-gray-200 dark:border-[#3C4251] shadow-xs rounded-[2rem] p-6 flex flex-col justify-between min-h-[450px] h-full">
      <CardHeader className="px-0 pt-0 shrink-0 pb-2">
        <CardTitle className="text-base font-semibold">Betriebskosten-Verteilung</CardTitle>
        <CardDescription className="text-xs text-muted-foreground mt-0.5">Prozentuale Aufteilung der einzelnen Nebenkostenarten im System</CardDescription>
      </CardHeader>
      <CardContent className="px-0 pb-0 mt-4 flex-1 flex flex-col justify-center min-h-0">
        <div className="w-full flex items-center justify-center py-2 flex-grow">
          <div className="relative w-full h-[220px] flex items-center justify-center">
            <BaseDonutChart
              data={categoriesData}
              valueFormatter={formatValue}
              innerRadius={65}
              outerRadius={85}
              showLegend={false}
              showTooltip={false}
              onHoverSegment={setHoveredIndex}
            />
            <DonutCenter
              hoveredIndex={hoveredIndex}
              segments={categoriesData}
              total={totalCosts}
              caption="Alle Positionen"
              fallbackName="Kostenart"
            />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

interface HouseShareCardProps {
  nebenkosten: OptimizedNebenkosten[];
}

/** Kostenanteil nach Häusern über alle Abrechnungen */
export function HouseShareCard({ nebenkosten }: HouseShareCardProps) {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const { houseShares, totalAllTimeCosts } = useMemo(() => computeHouseShares(nebenkosten), [nebenkosten]);

  return (
    <Card className="lg:col-span-4 bg-gray-50 dark:bg-[#22272e] border border-gray-200 dark:border-[#3C4251] shadow-xs rounded-[2rem] p-6 flex flex-col justify-between min-h-[450px] h-full">
      <CardHeader className="px-0 pt-0 shrink-0 pb-2">
        <CardTitle className="text-base font-semibold">Kostenanteil nach Häusern</CardTitle>
        <CardDescription className="text-xs text-muted-foreground mt-0.5">Verteilung der gesamten Betriebskosten über Ihre verschiedenen Immobilien</CardDescription>
      </CardHeader>

      <CardContent className="px-0 pb-0 mt-4 flex-1 flex flex-col justify-center min-h-0">
        <div className="relative w-full h-[280px] flex items-center justify-center">
          <BaseDonutChart
            data={houseShares}
            colors={HOUSE_CHART_COLORS}
            innerRadius={65}
            outerRadius={85}
            showLegend={false}
            showTooltip={false}
            onHoverSegment={setHoveredIndex}
          />
          <DonutCenter
            hoveredIndex={hoveredIndex}
            segments={houseShares}
            total={totalAllTimeCosts}
            caption="Alle Häuser"
            fallbackName="Haus"
          />
        </div>
      </CardContent>
    </Card>
  );
}
