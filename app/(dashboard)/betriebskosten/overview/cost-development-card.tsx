"use client";

import { useMemo, useState } from "react";
import { m } from "framer-motion";
// Statisch: die ganze Übersicht wird im client-wrapper per next/dynamic (ssr: false) geladen, recharts liegt also schon
// in einem eigenen, erst beim Öffnen geladenen Chunk (auch über BaseDonutChart). Ein weiteres dynamic() hier brächte
// nur einen zweiten Ladeschritt, in dem das Diagramm nach den Karten aufpoppt.
// react-doctor-disable-next-line react-doctor/prefer-dynamic-import
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer, Legend } from "recharts";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { useAnimateOnce } from "@/components/charts/use-animate-once";
import type { OptimizedNebenkosten } from "@/types/optimized-betriebskosten";
import { computeYearlyDevelopment } from "./calculations";
import { CURRENCY_FORMATTER, HOUSE_CHART_COLORS } from "./format";
import type { YearSpan } from "./types";

const YEAR_SPANS: { value: YearSpan; label: string }[] = [
  { value: 5, label: "5 Jahre" },
  { value: 10, label: "10 Jahre" },
  { value: 25, label: "25 Jahre" },
];

interface DevelopmentTooltipPayloadItem {
  value?: number;
  color?: string;
  stroke?: string;
  name?: string;
  payload?: {
    total?: number;
  };
}

interface CustomDevelopmentTooltipProps {
  active?: boolean;
  payload?: DevelopmentTooltipPayloadItem[];
  label?: string | number;
}

// Tooltip des Entwicklungs-Diagramms: die drei teuersten Häuser des Jahres, der Rest zusammengefasst
const CustomDevelopmentTooltip = ({ active, payload, label }: CustomDevelopmentTooltipProps) => {
  if (!active || !payload || !payload.length) return null;

  const sortedPayload = [...payload]
    .filter((item): item is DevelopmentTooltipPayloadItem & { value: number } => typeof item.value === 'number' && item.value > 0)
    .sort((a, b) => b.value - a.value);

  const top3 = sortedPayload.slice(0, 3);
  const totalYearCost = payload[0]?.payload?.total || 0;

  return (
    <div className="bg-white dark:bg-[#18181b] border border-zinc-200 dark:border-zinc-800 rounded-2xl p-4 shadow-xl text-zinc-900 dark:text-zinc-50 min-w-[220px]">
      <p className="text-xs font-bold text-zinc-400 dark:text-zinc-500 uppercase tracking-widest mb-2.5">
        Jahr: {label}
      </p>
      <div className="flex flex-col gap-2">
        {top3.map((item) => {
          const color = item.color || item.stroke || 'currentColor';
          return (
            // Eine Reihe je Haus: der Name ist der dataKey der Fläche und damit eindeutig
            <div key={item.name ?? color} className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <span className="size-2.5 rounded-full shrink-0" style={{ backgroundColor: color }} />
                <span className="text-xs font-semibold truncate max-w-[120px]">{item.name}</span>
              </div>
              <span className="text-xs font-bold">
                {CURRENCY_FORMATTER.format(item.value)}
              </span>
            </div>
          );
        })}
      </div>
      {sortedPayload.length > 3 && (
        <div className="mt-2.5 pt-2.5 border-t border-zinc-100 dark:border-zinc-850 flex items-center justify-between text-[10px] font-semibold text-zinc-400">
          <span>Andere Häuser</span>
          <span>
            {CURRENCY_FORMATTER.format(
              sortedPayload.slice(3).reduce((sum: number, item) => sum + (item.value || 0), 0)
            )}
          </span>
        </div>
      )}
      <div className="mt-2.5 pt-2.5 border-t border-zinc-150 dark:border-zinc-800 flex items-center justify-between text-xs font-bold">
        <span>Gesamt</span>
        <span className=" text-primary">
          {CURRENCY_FORMATTER.format(totalYearCost)}
        </span>
      </div>
    </div>
  );
};

const gradientId = (houseName: string) => `color-${houseName.replace(/\s+/g, '-')}`;
const houseColor = (index: number) => HOUSE_CHART_COLORS[index % HOUSE_CHART_COLORS.length];
const formatYAxisTick = (value: number) => `${value.toLocaleString('de-DE')} €`;

interface CostDevelopmentCardProps {
  nebenkosten: OptimizedNebenkosten[];
}

/** Betriebskosten-Entwicklung: jährliche Kosten je Haus als gestapelte Flächen */
export function CostDevelopmentCard({ nebenkosten }: CostDevelopmentCardProps) {
  const [timeframe, setTimeframe] = useState<YearSpan>(5);
  // Einblend-Animation nur beim ersten Erscheinen, nicht bei Resize und Zeitraumwechsel
  const areaAnimation = useAnimateOnce();
  const { yearlyDevelopment, houseNames } = useMemo(
    () => computeYearlyDevelopment(nebenkosten, timeframe),
    [nebenkosten, timeframe]
  );

  return (
    <Card className="lg:col-span-8 bg-gray-50 dark:bg-[#22272e] border border-gray-200 dark:border-[#3C4251] shadow-xs rounded-[2rem] p-6 flex flex-col justify-between min-h-[450px] h-full">
      <CardHeader className="px-0 pt-0 shrink-0 pb-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <CardTitle className="text-base font-semibold">Betriebskosten-Entwicklung</CardTitle>
          <CardDescription className="text-xs text-muted-foreground mt-0.5">Verlauf der jährlichen Betriebskosten aufgeteilt nach Häusern</CardDescription>
        </div>

        {/* Timeframe selector pill */}
        <div className="flex items-center bg-zinc-200/50 dark:bg-zinc-800/50 border border-zinc-200/20 dark:border-zinc-800/20 p-1 rounded-full relative w-full sm:w-auto self-start sm:self-center select-none overflow-hidden shrink-0">
          {YEAR_SPANS.map(({ value, label }) => {
            const isActive = timeframe === value;
            return (
              <button
                type="button"
                key={value}
                onClick={() => setTimeframe(value)}
                className={cn(
                  "px-3 py-1 rounded-full text-[10px] font-medium transition-colors duration-300 relative cursor-pointer min-w-[70px] text-center z-10",
                  isActive
                    ? "text-zinc-900 dark:text-zinc-50 font-semibold"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                {isActive && (
                  <m.div
                    layoutId="betriebskosten-timeframe-pill"
                    className="absolute inset-0 bg-white dark:bg-zinc-700 shadow-xs border border-zinc-200/10 dark:border-zinc-600/30 rounded-full -z-10"
                    transition={{ type: "spring", stiffness: 380, damping: 30 }}
                  />
                )}
                {label}
              </button>
            );
          })}
        </div>
      </CardHeader>

      <CardContent className="px-0 pb-0 mt-4 flex-1 flex flex-col min-h-0 relative">
        <div className="w-full h-[280px] relative">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={yearlyDevelopment} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
              <defs>
                {houseNames.map((houseName, index) => (
                  <linearGradient key={houseName} id={gradientId(houseName)} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={houseColor(index)} stopOpacity={0.4}/>
                    <stop offset="95%" stopColor={houseColor(index)} stopOpacity={0.0}/>
                  </linearGradient>
                ))}
              </defs>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(228, 228, 231, 0.1)" />
              <XAxis
                dataKey="year"
                tick={{ fill: 'currentColor', opacity: 0.6, fontSize: 11 }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tickFormatter={formatYAxisTick}
                tick={{ fill: 'currentColor', opacity: 0.6, fontSize: 11 }}
                axisLine={false}
                tickLine={false}
              />
              <RechartsTooltip content={<CustomDevelopmentTooltip />} />
              <Legend wrapperStyle={{ fontSize: 10, paddingTop: 10 }} />
              {houseNames.map((houseName, index) => (
                <Area
                  key={houseName}
                  type="monotone"
                  dataKey={houseName}
                  stackId="1"
                  stroke={houseColor(index)}
                  fill={`url(#${gradientId(houseName)})`}
                  {...areaAnimation}
                />
              ))}
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  );
}
