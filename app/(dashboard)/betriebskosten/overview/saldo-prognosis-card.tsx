"use client";

import { useMemo, useState } from "react";
import { m } from "framer-motion";
import { Activity, Coins, Target } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { formatCurrency } from "@/utils/format";
import type { OptimizedNebenkosten } from "@/types/optimized-betriebskosten";
import { computeHouseAdjustedCosts, computePrognosis } from "./calculations";
import { CURRENCY_FORMATTER } from "./format";
import type { FinanceSimple, PrognosisMode, TenantSimple, WohnungSimple, YearTimeframe } from "./types";

const PROGNOSIS_TIMEFRAMES: YearTimeframe[] = ["this", "last", "5y"];
const PROGNOSIS_MODES: { value: PrognosisMode; label: string }[] = [
  { value: "goal", label: "SOLL" },
  { value: "real", label: "IST" },
];
const HOUSE_SPLIT_COLORS = ["#34d399", "#f59e42", "#818cf8", "#f87171", "#60a5fa", "#a78bfa"];

function timeframeLabel(timeframe: YearTimeframe): string | number {
  if (timeframe === "this") return new Date().getFullYear();
  if (timeframe === "last") return new Date().getFullYear() - 1;
  return "5J.";
}

interface PrognosisTogglesProps {
  timeframe: YearTimeframe;
  onTimeframeChange: (timeframe: YearTimeframe) => void;
  mode: PrognosisMode;
  onModeChange: (mode: PrognosisMode) => void;
}

/** Zeitraum (Jahr, Vorjahr, 5 Jahre) und SOLL/IST mit gleitender Markierung */
function PrognosisToggles({ timeframe, onTimeframeChange, mode, onModeChange }: PrognosisTogglesProps) {
  return (
    <div className="flex flex-wrap items-center gap-4">
      {/* Timeframe Selection Toggle with Sliding Animation */}
      <div className="flex items-center bg-zinc-200/50 dark:bg-zinc-800/50 p-1 rounded-full border border-zinc-200/20 shadow-inner relative">
        {PROGNOSIS_TIMEFRAMES.map((value) => (
          <button
            type="button"
            key={value}
            onClick={() => onTimeframeChange(value)}
            className={cn(
              "px-3 py-1 rounded-full text-[10px] font-bold transition-colors duration-300 relative cursor-pointer min-w-[50px] z-10",
              timeframe === value ? "text-zinc-900 dark:text-zinc-50" : "text-muted-foreground hover:text-foreground"
            )}
          >
            {timeframe === value && (
              <m.div
                layoutId="prognosis-timeframe-pill"
                className="absolute inset-0 bg-white dark:bg-zinc-700 shadow-xs rounded-full -z-10"
                transition={{ type: "spring", stiffness: 400, damping: 30 }}
              />
            )}
            {timeframeLabel(value)}
          </button>
        ))}
      </div>

      <div className="h-4 w-px bg-zinc-200 dark:bg-zinc-800" />

      {/* SOLL/IST Toggle with Sliding Animation */}
      <div className="flex items-center bg-zinc-200/50 dark:bg-zinc-800/50 p-1 rounded-full border border-zinc-200/20 shadow-inner relative">
        {PROGNOSIS_MODES.map(({ value, label }) => (
          <button
            type="button"
            key={value}
            onClick={() => onModeChange(value)}
            className={cn(
              "px-3 py-1 rounded-full text-[10px] font-bold transition-colors duration-300 relative cursor-pointer z-10",
              mode === value ? "text-zinc-900 dark:text-zinc-50" : "text-muted-foreground hover:text-foreground"
            )}
          >
            {mode === value && (
              <m.div
                layoutId="prognosis-mode-pill-v3"
                className="absolute inset-0 bg-white dark:bg-zinc-700 shadow-xs rounded-full -z-10"
                transition={{ type: "spring", stiffness: 400, damping: 30 }}
              />
            )}
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Deckung und Liquiditäts-Status als Kreisanzeigen */
function PrognosisDials({ coveragePct, balancePct }: { coveragePct: number; balancePct: number }) {
  const isBalanced = balancePct >= 0;
  return (
    <div className="grid grid-cols-2 gap-4">
      {/* Coverage Dial */}
      <div className="flex flex-col items-center justify-center p-4 bg-white dark:bg-zinc-900/40 border border-zinc-200/50 dark:border-zinc-800/30 rounded-3xl text-center">
        <div className="relative flex items-center justify-center size-20 rounded-full border-2 border-dashed border-zinc-200 dark:border-zinc-800">
          <div className="absolute inset-1.5 rounded-full bg-accent/5 flex flex-col items-center justify-center">
            <span className="text-base font-black text-accent">
              {coveragePct}%
            </span>
          </div>
        </div>
        <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest mt-3">Deckung</span>
        <p className="text-[9px] text-zinc-400 mt-1 leading-tight px-2">Anteil der Kosten, der durch Zahlungen gedeckt ist</p>
      </div>

      {/* Liquidity Status Dial */}
      <div className="flex flex-col items-center justify-center p-4 bg-white dark:bg-zinc-900/40 border border-zinc-200/50 dark:border-zinc-800/30 rounded-3xl text-center">
        <div className="relative flex items-center justify-center size-20 rounded-full border-2 border-dashed border-zinc-200 dark:border-zinc-800">
          <div className={cn(
            "absolute inset-1.5 rounded-full flex flex-col items-center justify-center",
            isBalanced ? "bg-emerald-500/5" : "bg-amber-500/5"
          )}>
            <span className={cn("text-xs font-black", isBalanced ? "text-emerald-600" : "text-amber-600")}>
              {isBalanced ? '+' : ''}{balancePct}%
            </span>
          </div>
        </div>
        <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest mt-3">Liquiditäts-Status</span>
        <p className="text-[9px] text-zinc-400 mt-1 leading-tight px-2">Verhältnis von Einnahmen zu den belegten Kosten</p>
      </div>
    </div>
  );
}

/** Vorauszahlungen laut Vertrag (Soll) oder Kasse (Ist) */
function PrepaymentRow({ mode, goalAmount, realAmount }: { mode: PrognosisMode; goalAmount: number; realAmount: number }) {
  const isGoal = mode === 'goal';
  return (
    <div className="flex items-center justify-between p-3 rounded-2xl bg-zinc-100/50 dark:bg-zinc-800/10 border border-zinc-200/50 dark:border-zinc-800/30">
      <div className="flex items-center gap-3">
        <div className={cn("p-2 rounded-xl", isGoal ? "bg-primary/10 text-primary" : "bg-emerald-500/10 text-emerald-500")}>
          {isGoal ? <Target className="size-4" /> : <Coins className="size-4" />}
        </div>
        <div className="flex flex-col">
          <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">
            {isGoal ? 'Vorauszahlung (Soll)' : 'Vorauszahlung (Ist)'}
          </span>
          <span className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
            {formatCurrency(isGoal ? goalAmount : realAmount)}
          </span>
          <span className="text-[9px] text-zinc-400 italic mt-0.5">
            {isGoal ? 'Beträge laut Mietverträgen' : 'Tatsächlich verbuchte Zahlungen'}
          </span>
        </div>
      </div>
      <div className={cn("text-[10px] font-bold px-2 py-0.5 rounded-md border uppercase tracking-tighter",
        isGoal ? "text-primary bg-primary/5 border-primary/10" : "text-emerald-500 bg-emerald-500/5 border-emerald-500/10"
      )}>
        {isGoal ? 'Vertrag' : 'Kasse'}
      </div>
    </div>
  );
}

/** Erwartete Rückerstattung oder Nachzahlung */
function NetBalanceRow({ netBalance }: { netBalance: number }) {
  const isRefund = netBalance <= 0;
  return (
    <div className="flex items-center justify-between p-3 rounded-2xl bg-zinc-100/50 dark:bg-zinc-800/10 border border-zinc-200/50 dark:border-zinc-800/30">
      <div className="flex items-center gap-3">
        <div className={cn("p-2 rounded-xl", isRefund ? "bg-emerald-500/10 text-emerald-500" : "bg-amber-500/10 text-amber-500")}>
          <Activity className="size-4" />
        </div>
        <div className="flex flex-col">
          <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">
            {isRefund ? 'Erwartete Rückerstattung' : 'Erwartete Nachzahlung'}
          </span>
          <span className={cn("text-sm font-bold", isRefund ? "text-emerald-600" : "text-amber-600")}>
            {isRefund ? '-' : '+'}{formatCurrency(Math.abs(netBalance))}
          </span>
          <span className="text-[9px] text-zinc-400 italic mt-0.5">Voraussichtlicher Liquiditäts-Ausgleich</span>
        </div>
      </div>
      <div className={cn("text-[10px] font-bold px-2 py-0.5 rounded-md border uppercase tracking-tighter",
        isRefund ? "text-emerald-500 bg-emerald-500/5 border-emerald-500/10" : "text-amber-500 bg-amber-500/5 border-amber-500/10"
      )}>Saldo</div>
    </div>
  );
}

interface HouseCostSplitProps {
  nebenkosten: OptimizedNebenkosten[];
  wohnungen: WohnungSimple[];
}

/** Kosten-Splitting nach Häusern als Balken, aufklappbar als Liste */
function HouseCostSplit({ nebenkosten, wohnungen }: HouseCostSplitProps) {
  const [showDetails, setShowDetails] = useState(false);
  const houseCosts = useMemo(
    () => Object.entries(computeHouseAdjustedCosts(nebenkosten, wohnungen)),
    [nebenkosten, wohnungen]
  );
  const total = houseCosts.reduce((sum, [, value]) => sum + value, 0) || 1;

  return (
    <div className="pt-4 border-t border-zinc-200/60 dark:border-zinc-800/80">
      <div className="flex items-center justify-between mb-2.5">
        <span className="text-[10px] font-bold text-zinc-400 dark:text-zinc-500 uppercase tracking-widest">Kosten-Splitting nach Häusern</span>
        <button
          type="button"
          onClick={() => setShowDetails(!showDetails)}
          className="text-[10px] font-bold text-primary hover:underline cursor-pointer"
        >
          {showDetails ? "Liste schließen" : "Details"}
        </button>
      </div>
      <div className="h-2 w-full flex rounded-full overflow-hidden bg-zinc-200 dark:bg-zinc-800/50 shadow-inner">
        {houseCosts.map(([houseName, value], index) => (
          <div
            key={houseName}
            style={{ width: `${(value / total) * 100}%`, backgroundColor: HOUSE_SPLIT_COLORS[index % HOUSE_SPLIT_COLORS.length] }}
            className="h-full hover:opacity-70 transition-opacity cursor-help"
            title={`${houseName}: ${CURRENCY_FORMATTER.format(value)}`}
          />
        ))}
      </div>

      {/* Detailed house list breakdown grid */}
      {showDetails && (
        <m.div
          // Fade and slide in instead of animating the height (that recomputes the layout every frame)
          initial={{ opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          className="grid grid-cols-2 gap-2 mt-4"
        >
          {houseCosts.map(([houseName, value]) => (
            <div key={houseName} className="p-2.5 rounded-xl bg-white dark:bg-zinc-900/30 border border-zinc-200/50 dark:border-zinc-800/30">
              <span className="text-[9px] font-bold text-zinc-400 uppercase block truncate">{houseName}</span>
              <span className="text-[11px] font-bold text-zinc-900 dark:text-zinc-100 mt-0.5 block">
                {formatCurrency(value)}
              </span>
            </div>
          ))}
        </m.div>
      )}
    </div>
  );
}

interface SaldoPrognosisCardProps {
  nebenkosten: OptimizedNebenkosten[];
  tenants: TenantSimple[];
  finances: FinanceSimple[];
  wohnungen: WohnungSimple[];
}

/** Saldo-Prognose & Liquidität: Kosten gegen Soll- oder Ist-Vorauszahlungen */
export function SaldoPrognosisCard({ nebenkosten, tenants, finances, wohnungen }: SaldoPrognosisCardProps) {
  const [mode, setMode] = useState<PrognosisMode>("goal");
  const [timeframe, setTimeframe] = useState<YearTimeframe>("last");
  const prognosis = useMemo(
    () => computePrognosis({ nebenkosten, tenants, finances, mode, timeframe }),
    [nebenkosten, tenants, finances, mode, timeframe]
  );

  return (
    <Card className="lg:col-span-7 bg-gray-50 dark:bg-[#22272e] border border-gray-200 dark:border-[#3C4251] shadow-xs rounded-[2rem] p-6 flex flex-col justify-between min-h-[400px]">
      <CardHeader className="px-0 pt-0 shrink-0 pb-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex flex-col gap-1">
            <CardTitle className="text-base font-semibold">Saldo-Prognose & Liquidität</CardTitle>
            <CardDescription className="text-xs text-muted-foreground mt-0.5">
              Vorausschau der Abrechnungsergebnisse
            </CardDescription>
          </div>

          <PrognosisToggles timeframe={timeframe} onTimeframeChange={setTimeframe} mode={mode} onModeChange={setMode} />
        </div>
      </CardHeader>

      <CardContent className="px-0 pb-0 flex-1 flex flex-col justify-between min-h-0 gap-6">
        <PrognosisDials coveragePct={prognosis.coveragePct} balancePct={prognosis.balancePct} />

        {/* Data Insights Grid */}
        <div className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between p-3 rounded-2xl bg-zinc-100/50 dark:bg-zinc-800/10 border border-zinc-200/50 dark:border-zinc-800/30">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-xl bg-zinc-400/10 text-zinc-400">
                <Activity className="size-4" />
              </div>
              <div className="flex flex-col">
                <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">Abrechnungs-Kosten</span>
                <span className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                  {formatCurrency(prognosis.totalActualCosts)}
                </span>
                <span className="text-[9px] text-zinc-400 italic mt-0.5">Reale Summe aller Kosten-Belege</span>
              </div>
            </div>
            <div className="text-[10px] font-bold text-zinc-400 bg-zinc-400/5 px-2 py-0.5 rounded-md border border-zinc-400/10 uppercase tracking-tighter">Effektiv</div>
          </div>

          <PrepaymentRow mode={mode} goalAmount={prognosis.totalGoalPrepayments} realAmount={prognosis.totalRealPrepayments} />
          <NetBalanceRow netBalance={prognosis.netBalance} />
        </div>

        {/* Footer Meter */}
        <HouseCostSplit nebenkosten={nebenkosten} wohnungen={wohnungen} />
      </CardContent>
    </Card>
  );
}
