"use client";

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Home, Key, Building2, Wallet, MapPin } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { StatCard } from "@/components/common/stat-card";
import type { House } from "@/components/tables/house-table";
import { formatPlzOrt } from "@/lib/address";
import { HousesDonutChart } from "@/components/dashboard/dashboard-charts-lazy";
import { cn } from "@/lib/utils";
import type { EfficiencyMetrics, FinancialMetrics, HaeuserSummary } from "./use-haeuser-metrics";

const currencyFormatter = new Intl.NumberFormat("de-DE", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});
const currencyFormatterFull = new Intl.NumberFormat("de-DE", {
  style: "currency",
  currency: "EUR",
});
const decimalFormatter = new Intl.NumberFormat("de-DE", {
  style: "decimal",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const numberFormatter = new Intl.NumberFormat("de-DE");

export function OverviewTab({
  enrichedHaeuser,
  summary,
  financialMetrics,
  efficiencyMetrics,
}: {
  enrichedHaeuser: House[];
  summary: HaeuserSummary;
  financialMetrics: FinancialMetrics;
  efficiencyMetrics: EfficiencyMetrics;
}) {
  return (
    <div className="flex flex-col gap-6 sm:gap-8 animate-in fade-in duration-300">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <StatCard
          title="Ø Hausgröße"
          value={summary.avgSize}
          unit="m²"
          icon={<Building2 className="size-4 text-muted-foreground" />}
          className="bg-gray-50 dark:bg-[#22272e] border border-gray-200 dark:border-[#3C4251] shadow-xs rounded-3xl"
        />
        <StatCard
          title="Ø Hausmiete"
          value={summary.avgRent}
          unit="€"
          decimals
          icon={<Key className="size-4 text-muted-foreground" />}
          className="bg-gray-50 dark:bg-[#22272e] border border-gray-200 dark:border-[#3C4251] shadow-xs rounded-3xl"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <PropertyDistributionCard enrichedHaeuser={enrichedHaeuser} summary={summary} />
        <RentChartCard enrichedHaeuser={enrichedHaeuser} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 animate-in fade-in duration-300">
        <FinancialAnalysisCard financialMetrics={financialMetrics} />
        <EfficiencyCard efficiencyMetrics={efficiencyMetrics} />
      </div>
    </div>
  );
}

function PropertyDistributionCard({ enrichedHaeuser, summary }: { enrichedHaeuser: House[]; summary: { totalSize: number; totalRent: number } }) {
  return (
    <Card className="lg:col-span-7 bg-gray-50 dark:bg-[#22272e] border border-gray-200 dark:border-[#3C4251] shadow-xs rounded-[2rem] p-6 max-md:p-4">
      <CardHeader className="px-0 pt-0">
        <CardTitle className="text-base font-semibold">Objektverteilung & Flächen</CardTitle>
      </CardHeader>
      <CardContent className="px-0 pb-0 space-y-4">
        <div className="grid grid-cols-2 gap-4 max-sm:grid-cols-1 max-sm:gap-2">
          <div className="p-4 rounded-2xl bg-primary/5 border border-gray-200 dark:border-gray-800">
            <span className="text-xs text-muted-foreground block mb-1">Fläche Gesamt</span>
            <span className="text-xl font-bold">{numberFormatter.format(summary.totalSize)} m²</span>
          </div>
          <div className="p-4 rounded-2xl bg-primary/5 border border-gray-200 dark:border-gray-800">
            <span className="text-xs text-muted-foreground block mb-1">Soll-Miete Gesamt</span>
            <span className="text-xl font-bold">{currencyFormatterFull.format(summary.totalRent)}</span>
          </div>
        </div>

        <div className="space-y-3 max-h-[300px] overflow-y-auto pr-2 custom-scrollbar">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1">Flächen & Einheiten</h4>
          {enrichedHaeuser.map(h => {
            const occupied = (h.totalApartments ?? 0) - (h.freeApartments ?? 0);
            const total = h.totalApartments ?? 0;
            const isFullyOccupied = h.freeApartments === 0;

            return (
              <div
                key={h.id}
                className="group flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-2xl bg-white dark:bg-zinc-900/40 border border-zinc-200/50 dark:border-zinc-800/30 hover:border-accent/40 dark:hover:border-accent/40 hover:shadow-xs transition-[border-color,box-shadow] duration-200"
              >
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-xl bg-primary/5 text-primary group-hover:bg-accent/10 group-hover:text-accent transition-colors duration-200 shrink-0">
                    <Building2 className="size-4.5" />
                  </div>
                  <div>
                    <span className="font-semibold text-sm text-zinc-900 dark:text-zinc-100 block group-hover:text-accent transition-colors duration-200">
                      {h.name}
                    </span>
                    {formatPlzOrt(h.plz, h.ort) && (
                      <span className="flex items-center gap-1 text-[11px] text-muted-foreground mt-0.5">
                        <MapPin className="size-3 shrink-0 text-muted-foreground/70" />
                        {formatPlzOrt(h.plz, h.ort)}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs sm:justify-end">
                  <div className="flex items-center gap-1 text-muted-foreground min-w-[70px] max-md:min-w-0">
                    <span className="font-medium text-zinc-700 dark:text-zinc-300">{h.size}</span>
                    <span className="text-[10px]">m²</span>
                  </div>

                  <div className="flex items-center gap-1.5 min-w-[90px] max-md:min-w-0">
                    <Home className="size-3.5 text-muted-foreground shrink-0" />
                    <span className="text-zinc-700 dark:text-zinc-300 font-medium">
                      {occupied}/{total}
                    </span>
                    <span className="text-[10px] text-muted-foreground">belegt</span>
                  </div>

                  <div className="shrink-0 min-w-[90px] flex justify-end max-md:min-w-0">
                    <Badge
                      variant="outline"
                      className={cn(
                        isFullyOccupied
                          ? "bg-emerald-500/5 text-emerald-700 dark:text-emerald-400 border-emerald-500/20 text-[10px] py-0.5 px-2"
                          : "bg-amber-500/5 text-amber-700 dark:text-amber-400 border-amber-500/20 text-[10px] py-0.5 px-2"
                      )}
                    >
                      {isFullyOccupied ? "Voll belegt" : `${h.freeApartments} frei`}
                    </Badge>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}

function RentChartCard({ enrichedHaeuser }: { enrichedHaeuser: House[] }) {
  return (
    <Card className="lg:col-span-5 bg-gray-50 dark:bg-[#22272e] border border-gray-200 dark:border-[#3C4251] shadow-xs rounded-[2rem] p-6 max-md:p-4 flex flex-col justify-between">
      <CardHeader className="px-0 pt-0 pb-2">
        <CardTitle className="text-base font-semibold">Mietertrag pro Haus</CardTitle>
        <CardDescription className="text-xs text-muted-foreground mt-0.5">Monatliche Soll-Miete nach Objekten</CardDescription>
      </CardHeader>
      <CardContent className="px-0 pb-0 flex-1 min-h-[260px]">
        <HousesDonutChart houses={enrichedHaeuser} />
      </CardContent>
    </Card>
  );
}

function FinancialAnalysisCard({ financialMetrics }: { financialMetrics: FinancialMetrics }) {
  return (
    <Card className="lg:col-span-4 bg-gray-50 dark:bg-[#22272e] border border-gray-200 dark:border-[#3C4251] shadow-xs rounded-[2rem] p-6 max-md:p-4 flex flex-col justify-between">
      <CardHeader className="px-0 pt-0">
        <CardTitle className="text-base font-semibold">
          Rendite- & Leerstands-Analyse
        </CardTitle>
      </CardHeader>
      <CardContent className="px-0 pb-0 flex-1 flex flex-col justify-between gap-6">
        <div className="flex flex-col gap-3 mt-2">
          <div className="flex flex-col gap-1 p-3 rounded-2xl bg-white dark:bg-zinc-900/40 border border-zinc-200/50 dark:border-zinc-800/30">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="p-2 rounded-xl bg-emerald-500/5 text-emerald-500 shrink-0">
                <Wallet className="size-4" />
              </div>
              <div className="min-w-0">
                <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200 block">Soll-Miete (Belegt)</span>
                <span className="text-[10px] text-muted-foreground block truncate">Bei 100% Zahlungseingang</span>
              </div>
            </div>
            <span className="text-sm font-bold text-emerald-600 dark:text-emerald-400 shrink-0 pl-[42px] mt-0.5">
              {currencyFormatter.format(financialMetrics.istMiete)}
            </span>
          </div>

          <div className="flex flex-col gap-1 p-3 rounded-2xl bg-white dark:bg-zinc-900/40 border border-zinc-200/50 dark:border-zinc-800/30">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="p-2 rounded-xl bg-zinc-500/5 text-zinc-500 dark:text-zinc-400 shrink-0">
                <Building2 className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200 block">Soll-Miete (Portfolio)</span>
                <span className="text-[10px] text-muted-foreground block truncate">Max. Potenzial bei Vollvermietung</span>
              </div>
            </div>
            <span className="text-sm font-bold text-zinc-800 dark:text-zinc-100 shrink-0 pl-[42px] mt-0.5">
              {currencyFormatter.format(financialMetrics.sollMiete)}
            </span>
          </div>

          <div className="flex flex-col gap-1 p-3 rounded-2xl bg-white dark:bg-zinc-900/40 border border-zinc-200/50 dark:border-zinc-800/30">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="p-2 rounded-xl bg-rose-500/5 text-rose-500 shrink-0">
                <Home className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200 block">Entgangene Miete (Leerstand)</span>
                <span className="text-[10px] text-rose-500/70 block truncate">Potenziell fehlendes Einkommen</span>
              </div>
            </div>
            <span className="text-sm font-bold text-rose-600 dark:text-rose-400 shrink-0 pl-[42px] mt-0.5">
              {currencyFormatter.format(financialMetrics.leerstandskosten)}
            </span>
          </div>
        </div>

        <div className="flex flex-col gap-2 mt-4 pt-4 border-t border-zinc-200/60 dark:border-zinc-800/80">
          <div className="flex flex-col gap-0.5 text-xs font-semibold">
            <span className="text-muted-foreground">Mietertragspotenzial</span>
            <span className="text-accent font-bold text-sm">
              {Math.round(100 - financialMetrics.vacancyRate)}% ausgeschöpft
            </span>
          </div>
          <div className="h-2 w-full bg-zinc-200/80 dark:bg-zinc-800/80 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-accent/95 to-accent rounded-full transition-[width] duration-500"
              style={{ width: `${Math.round(100 - financialMetrics.vacancyRate)}%` }}
            />
          </div>
          <p className="text-[10px] sm:text-[11px] text-muted-foreground leading-normal">
            Die Quote der potenziell entgangenen Miete durch Leerstand beträgt <span className="font-semibold text-rose-600 dark:text-rose-400">{financialMetrics.vacancyRate.toFixed(1)}%</span>.
          </p>
        </div>
      </CardContent>
    </Card>
  );
}

function EfficiencyCard({ efficiencyMetrics }: { efficiencyMetrics: EfficiencyMetrics }) {
  return (
    <Card className="lg:col-span-8 bg-gray-50 dark:bg-[#22272e] border border-gray-200 dark:border-[#3C4251] shadow-xs rounded-[2rem] p-6 max-md:p-4 flex flex-col gap-4">
      <CardHeader className="px-0 pt-0 pb-2">
        <CardTitle className="text-base font-semibold">
          Mietpreis- & Flächeneffizienz
        </CardTitle>
      </CardHeader>
      <CardContent className="px-0 pb-0 flex-1 flex flex-col gap-4 min-h-0">
        <div className="grid grid-cols-2 gap-4 p-4 rounded-2xl bg-primary/5 border border-zinc-200/50 dark:border-zinc-800/30 max-md:p-3">
          <div className="text-left border-r border-zinc-200/60 dark:border-zinc-800/80 pr-4 max-md:pr-2">
            <span className="text-[10px] sm:text-xs text-muted-foreground block mb-1">Ø Quadratmeter-Miete</span>
            <span className="text-base sm:text-lg font-bold text-zinc-900 dark:text-zinc-100 max-md:whitespace-nowrap">
              {decimalFormatter.format(efficiencyMetrics.portfolioAvg)} €/m²
            </span>
          </div>
          <div className="text-left pl-4 flex flex-col justify-center max-md:pl-0">
            <span className="text-[10px] sm:text-xs text-muted-foreground block mb-0.5">Spitzenreiter (€/m²)</span>
            <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 block truncate max-w-[130px] sm:max-w-[200px] max-md:whitespace-normal max-md:break-words max-md:max-w-full max-md:sm:max-w-full">
              {efficiencyMetrics.highestHouse.name}
            </span>
            <span className="text-[10px] text-muted-foreground block">
              {decimalFormatter.format(efficiencyMetrics.highestHouse.value)} €/m²
            </span>
          </div>
        </div>

        <div className="flex flex-col gap-3 overflow-y-auto pr-1 max-h-[360px] flex-1 custom-scrollbar">
          {efficiencyMetrics.list.length === 0 ? (
            <div className="text-center py-6 text-xs text-muted-foreground italic">
              Keine Effizienzdaten vorhanden.
            </div>
          ) : (
            efficiencyMetrics.list.map((item) => (
              <div
                key={item.id}
                className="group flex flex-col gap-2 p-3 rounded-2xl bg-white dark:bg-zinc-900/40 border border-zinc-200/50 dark:border-zinc-800/30 hover:border-accent/40 dark:hover:border-accent/40 hover:shadow-xs transition-[border-color,box-shadow] duration-200"
              >
                <div className="flex items-center justify-between text-xs font-semibold">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="p-1.5 rounded-lg bg-primary/5 text-primary group-hover:bg-accent/10 group-hover:text-accent transition-colors duration-200 shrink-0">
                      <Building2 className="size-4" />
                    </div>
                    <div className="min-w-0">
                      <span className="text-zinc-800 dark:text-zinc-200 font-semibold truncate max-md:whitespace-normal max-md:break-words block group-hover:text-accent transition-colors duration-200">{item.name}</span>
                      <div className="flex items-center gap-2 text-[10px] text-muted-foreground font-normal mt-0.5 max-md:flex-wrap max-md:gap-y-0">
                        {item.ort && (
                          <span className="flex items-center gap-0.5">
                            <MapPin className="size-3 shrink-0" />
                            {item.ort}
                          </span>
                        )}
                        <span className="flex items-center gap-0.5">
                          <Home className="size-3 shrink-0" />
                          {item.totalApartments - item.freeApartments}/{item.totalApartments} belegt
                        </span>
                      </div>
                    </div>
                  </div>
                  <span className="font-bold text-zinc-950 dark:text-zinc-50 shrink-0">
                    {decimalFormatter.format(item.rentPerSqm)} €/m²
                  </span>
                </div>
                <div className="h-1.5 w-full bg-zinc-200/80 dark:bg-zinc-800/80 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-accent rounded-full transition-[width] duration-300"
                    style={{ width: `${item.percentageOfTarget}%` }}
                  />
                </div>
              </div>
            ))
          )}
        </div>
      </CardContent>
    </Card>
  );
}
