"use client";

import { useMemo, useState } from "react";
import { m } from "framer-motion";
// Statisch wie im Entwicklungs-Diagramm: die Übersicht ist als Ganzes per next/dynamic geladen (siehe client-wrapper)
// react-doctor-disable-next-line react-doctor/prefer-dynamic-import
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer } from "recharts";
import { Ruler, TrendingUp } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { useAnimateOnce } from "@/components/charts/use-animate-once";
import { formatCurrency } from "@/utils/format";
import type { OptimizedNebenkosten } from "@/types/optimized-betriebskosten";
import { computeEnergyAverages, computeEnergyTrend, type EnergyTrendPoint } from "./calculations";
import type { YearSpan } from "./types";

const YEAR_SPANS: YearSpan[] = [5, 10, 25];

interface EnergyTooltipProps {
  active?: boolean;
  payload?: readonly { payload: EnergyTrendPoint }[];
  label?: string | number;
}

function EnergyTooltip({ active, payload, label }: EnergyTooltipProps) {
  if (!active || !payload || !payload.length) return null;
  const itemData = payload[0].payload;
  return (
    <div className="bg-white dark:bg-[#18181b] border border-zinc-200 dark:border-zinc-800 rounded-2xl p-3 shadow-xl text-zinc-900 dark:text-zinc-50 min-w-[200px]">
      <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest mb-2">Abrechnungsjahr {label}</p>
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-1.5">
            <div className="size-2 rounded-full bg-orange-500" />
            <span className="text-[10px] font-semibold text-muted-foreground">Warme Kosten</span>
          </div>
          <div className="flex flex-col items-end">
            <span className="text-[10px] font-bold text-orange-600 dark:text-orange-400">{Math.round(itemData.energyShare)}%</span>
            <span className="text-[9px] text-zinc-400 italic">{formatCurrency(itemData.energy)}</span>
          </div>
        </div>
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-1.5">
            <div className="size-2 rounded-full bg-blue-500" />
            <span className="text-[10px] font-semibold text-muted-foreground">Kalte Kosten</span>
          </div>
          <div className="flex flex-col items-end">
            <span className="text-[10px] font-bold text-blue-600 dark:text-blue-400">{Math.round(itemData.operationalShare)}%</span>
            <span className="text-[9px] text-zinc-400 italic">{formatCurrency(itemData.operational)}</span>
          </div>
        </div>
      </div>
      <div className="mt-2.5 pt-2.5 border-t border-zinc-100 dark:border-zinc-800 flex justify-between items-center">
        <span className="text-[10px] font-bold text-zinc-400 uppercase">Volumen</span>
        <span className="text-[10px] font-black text-primary">{itemData.displayTotal}</span>
      </div>
    </div>
  );
}

// Als Render-Funktion übergeben (wie bisher), recharts reicht active/payload/label durch
const renderEnergyTooltip = (props: EnergyTooltipProps) => <EnergyTooltip {...props} />;

interface EnergyTrendCardProps {
  nebenkosten: OptimizedNebenkosten[];
}

/** Energie- vs. Betriebskosten: Anteile je Jahr als 100-%-Balken */
export function EnergyTrendCard({ nebenkosten }: EnergyTrendCardProps) {
  const [timeframe, setTimeframe] = useState<YearSpan>(5);
  // Einblend-Animation nur beim ersten Erscheinen, nicht bei Resize und Zeitraumwechsel
  const barAnimation = useAnimateOnce();
  const energyTrendData = useMemo(() => computeEnergyTrend(nebenkosten, timeframe), [nebenkosten, timeframe]);
  const energyAvgStats = useMemo(() => computeEnergyAverages(energyTrendData), [energyTrendData]);

  return (
    <Card className="lg:col-span-7 bg-gray-50 dark:bg-[#22272e] border border-gray-200 dark:border-[#3C4251] shadow-xs rounded-[2rem] p-6 flex flex-col justify-between min-h-[400px]">
      <CardHeader className="px-0 pt-0 shrink-0 pb-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1">
            <CardTitle className="text-base font-semibold">Energie- vs. Betriebskosten</CardTitle>
            <CardDescription className="text-xs text-muted-foreground mt-0.5">Langfristiger Trend der Kostenverteilung (100% Stacked)</CardDescription>
          </div>

          {/* Timeframe Switcher */}
          <div className="flex items-center bg-zinc-200/50 dark:bg-zinc-800/50 p-1 rounded-full border border-zinc-200/20 shadow-inner relative self-start sm:self-center shrink-0">
            {YEAR_SPANS.map((years) => (
              <button
                type="button"
                key={years}
                onClick={() => setTimeframe(years)}
                className={cn(
                  "px-3 py-1 rounded-full text-[10px] font-bold transition-colors duration-300 relative cursor-pointer min-w-[45px] z-10",
                  timeframe === years ? "text-zinc-900 dark:text-zinc-50" : "text-muted-foreground hover:text-foreground"
                )}
              >
                {timeframe === years && (
                  <m.div
                    layoutId="energy-timeframe-pill"
                    className="absolute inset-0 bg-white dark:bg-zinc-700 shadow-xs rounded-full -z-10"
                    transition={{ type: "spring", stiffness: 400, damping: 30 }}
                  />
                )}
                {years}J.
              </button>
            ))}
          </div>
        </div>
      </CardHeader>

      <CardContent className="px-0 pb-0 mt-4 flex-1 flex flex-col min-h-0">
        <div className="w-full h-[220px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={energyTrendData}
              margin={{ top: 10, right: 10, left: 0, bottom: 20 }}
            >
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="currentColor" className="text-zinc-100 dark:text-zinc-800/60" />
              <XAxis
                dataKey="year"
                axisLine={false}
                tickLine={false}
                fontSize={10}
                fontWeight="bold"
                tick={{ fill: 'currentColor' }}
                className="text-zinc-400 dark:text-zinc-500"
                interval={timeframe === 25 ? 4 : 0}
              />
              <YAxis hide domain={[0, 100]} />
              <RechartsTooltip content={renderEnergyTooltip} />
              <Bar dataKey="energyShare" stackId="a" fill="#f97316" radius={[0, 0, 0, 0]} {...barAnimation} />
              <Bar dataKey="operationalShare" stackId="a" fill="#3b82f6" radius={[4, 4, 0, 0]} {...barAnimation} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="mt-6 flex flex-col gap-4">
          <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-widest text-zinc-400 px-1">
            <span>Struktur-Vergleich</span>
            <span className="text-zinc-500 italic">Ø {timeframe} Jahre</span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="p-3 rounded-2xl bg-orange-500/[0.03] border border-orange-500/10 flex items-center gap-3">
              <div className="p-2 rounded-xl bg-orange-500/10 text-orange-500">
                <TrendingUp className="size-4" />
              </div>
              <div className="flex flex-col">
                <span className="text-[10px] font-bold text-orange-600/80 uppercase">Energie</span>
                <span className="text-xs font-black text-zinc-800 dark:text-zinc-200">
                  {energyAvgStats.energy}% Durchschnitt
                </span>
              </div>
            </div>
            <div className="p-3 rounded-2xl bg-blue-500/[0.03] border border-blue-500/10 flex items-center gap-3">
              <div className="p-2 rounded-xl bg-blue-500/10 text-blue-500">
                <Ruler className="size-4" />
              </div>
              <div className="flex flex-col">
                <span className="text-[10px] font-bold text-blue-600/80 uppercase">Betrieb</span>
                <span className="text-xs font-black text-zinc-800 dark:text-zinc-200">
                  {energyAvgStats.operational}% Durchschnitt
                </span>
              </div>
            </div>
          </div>

          <p className="text-[10px] text-zinc-500 dark:text-zinc-400 italic leading-relaxed px-1">
            * Die Analyse zeigt das Verhältnis von volatilen verbrauchsabhängigen Kosten zu festen umlagefähigen Betriebskosten.
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
