"use client";

import { useMemo, useState } from "react";
import { m } from "framer-motion";
import { Activity, Info } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type { Haus } from "@/lib/data-fetching";
import type { OptimizedNebenkosten } from "@/types/optimized-betriebskosten";
import { computeAuditStats } from "./calculations";
import { DECIMAL_FORMATTER } from "./format";
import type { YearTimeframe } from "./types";

/** Markt-Benchmark in € pro m² und Monat */
const MARKET_BENCHMARK = 2.5;
const AUDIT_TIMEFRAMES: YearTimeframe[] = ["this", "last", "5y"];

function timeframeLabel(mode: YearTimeframe): string | number {
  if (mode === "this") return new Date().getFullYear();
  if (mode === "last") return new Date().getFullYear() - 1;
  return "5J.";
}

interface AuditCardProps {
  nebenkosten: OptimizedNebenkosten[];
  haeuser: Haus[];
}

/** Plausibilitäts-Audit: Ø Kosten pro m² und Monat gegen den Markt-Benchmark */
export function AuditCard({ nebenkosten, haeuser }: AuditCardProps) {
  const [timeframe, setTimeframe] = useState<YearTimeframe>("last");
  const auditStats = useMemo(() => computeAuditStats(nebenkosten, haeuser, timeframe), [nebenkosten, haeuser, timeframe]);
  const currentValue = auditStats.avgMonthlySqmCost;
  const isOptimal = currentValue < MARKET_BENCHMARK;

  return (
    <Card className="lg:col-span-5 bg-gray-50 dark:bg-[#22272e] border border-gray-200 dark:border-[#3C4251] shadow-xs rounded-[2rem] p-6 flex flex-col justify-between min-h-[400px]">
      <CardHeader className="px-0 pt-0 shrink-0 pb-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex flex-col gap-1">
            <CardTitle className="text-base font-semibold">Plausibilitäts-Audit</CardTitle>
            <CardDescription className="text-xs text-muted-foreground mt-0.5">Benchmarking gegen den Markt</CardDescription>
          </div>

          {/* Timeframe Switcher for Audit */}
          <div className="flex items-center bg-zinc-200/50 dark:bg-zinc-800/50 p-1 rounded-full border border-zinc-200/20 shadow-inner relative">
            {AUDIT_TIMEFRAMES.map((mode) => (
              <button
                type="button"
                key={mode}
                onClick={() => setTimeframe(mode)}
                className={cn(
                  "px-3 py-1 rounded-full text-[10px] font-bold transition-colors duration-300 relative cursor-pointer min-w-[45px] z-10",
                  timeframe === mode ? "text-zinc-900 dark:text-zinc-50" : "text-muted-foreground hover:text-foreground"
                )}
              >
                {timeframe === mode && (
                  <m.div
                    layoutId="audit-timeframe-pill"
                    className="absolute inset-0 bg-white dark:bg-zinc-700 shadow-xs rounded-full -z-10"
                    transition={{ type: "spring", stiffness: 400, damping: 30 }}
                  />
                )}
                {timeframeLabel(mode)}
              </button>
            ))}
          </div>
        </div>
      </CardHeader>

      <CardContent className="px-0 pb-0 mt-4 flex-1 flex flex-col justify-between min-h-0 gap-6">
        {/* Main Gauge Row */}
        <div className="flex flex-col items-center justify-center p-6 bg-white dark:bg-zinc-900/40 border border-zinc-200/50 dark:border-zinc-800/30 rounded-3xl text-center relative overflow-hidden group">
          <div className="relative flex items-center justify-center size-28 rounded-full border-4 border-dashed border-zinc-200 dark:border-zinc-800">
            <div className={cn(
              "absolute inset-2 rounded-full flex flex-col items-center justify-center",
              isOptimal ? "bg-emerald-500/5" : "bg-amber-500/5"
            )}>
              <span className={cn(
                "text-xl font-black tracking-tight",
                isOptimal ? "text-emerald-600" : "text-amber-600"
              )}>
                {DECIMAL_FORMATTER.format(currentValue)} €
              </span>
              <span className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest mt-0.5">pro m² / Mon.</span>
            </div>
          </div>
          <div className="mt-4">
            <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">Portfolio-Effizienz</span>
          </div>
        </div>

        <div className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between p-3 rounded-2xl bg-zinc-100/50 dark:bg-zinc-800/10 border border-zinc-200/50 dark:border-zinc-800/30">
            <div className="flex items-center gap-3">
              <div className={cn("p-2 rounded-xl", isOptimal ? "bg-emerald-500/10 text-emerald-500" : "bg-amber-500/10 text-amber-500")}>
                <Activity className="size-4" />
              </div>
              <div className="flex flex-col">
                <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">Ø Portfoliowert ({timeframe === '5y' ? '5J.' : 'Jahr'})</span>
                <span className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                  {DECIMAL_FORMATTER.format(currentValue)} €/m²
                </span>
              </div>
            </div>
            <div className={cn(
              "text-[10px] font-bold px-2 py-0.5 rounded-md border uppercase tracking-tighter",
              isOptimal ? "text-emerald-500 bg-emerald-500/5 border-emerald-500/10" : "text-amber-500 bg-amber-500/5 border-amber-500/10"
            )}>
              {isOptimal ? "Optimal" : "Erhöht"}
            </div>
          </div>

          <div className="flex items-center justify-between p-3 rounded-2xl bg-zinc-100/50 dark:bg-zinc-800/10 border border-zinc-200/50 dark:border-zinc-800/30">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-xl bg-zinc-400/10 text-zinc-400">
                <Info className="size-4" />
              </div>
              <div className="flex flex-col">
                <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">Markt-Benchmark</span>
                <span className="text-sm font-bold text-zinc-900 dark:text-zinc-100">2,50 €/m²</span>
              </div>
            </div>
            <div className="text-[10px] font-bold text-zinc-400 bg-zinc-400/5 px-2 py-0.5 rounded-md border border-zinc-400/10 uppercase tracking-tighter">Index</div>
          </div>
        </div>

        <p className="text-[10px] text-zinc-500 dark:text-zinc-400 leading-relaxed font-medium mt-auto px-1 italic">
          {isOptimal
            ? "✓ Ihre Kosten liegen unter dem Bundesdurchschnitt."
            : "⚠ Ihre Kosten übersteigen den Marktdurchschnitt. Prüfen Sie Optimierungspotenziale bei Versicherungen oder Dienstleistern."
          }
        </p>
      </CardContent>
    </Card>
  );
}
