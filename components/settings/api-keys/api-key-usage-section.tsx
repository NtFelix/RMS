"use client";

import { useEffect, useReducer, useState } from "react";
import dynamic from "next/dynamic";
import { Activity } from "lucide-react";
import { SettingsCard, SettingsSection } from "@/components/settings/shared";
import { AnimatedPillToggle } from "@/components/ui/animated-pill-toggle";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import type { ApiKeyUsageGranularity, ApiKeyUsageKeyReport, ApiKeyUsageTotals } from "@/lib/api-key-usage";
import { USAGE_METRICS, USAGE_METRIC_LABELS, type UsageMetric } from "@/lib/api-key-usage-chart";
import { StatusBadge } from "./helpers";
import type { ApiKeyItem } from "./types";

const ApiKeyUsageChart = dynamic(
  () => import("./api-key-usage-chart").then((mod) => mod.ApiKeyUsageChart),
  { ssr: false }
);

const ApiKeyUsageOverviewChart = dynamic(
  () => import("./api-key-usage-overview-chart").then((mod) => mod.ApiKeyUsageOverviewChart),
  { ssr: false, loading: () => <Skeleton className="h-64 sm:h-80 w-full" /> }
);

type DatePreset = "7d" | "30d" | "90d";

const datePresets: { value: DatePreset; label: string }[] = [
  { value: "7d", label: "7 Tage" },
  { value: "30d", label: "30 Tage" },
  { value: "90d", label: "90 Tage" },
];

function getDateRange(preset: DatePreset): { date_from: string; date_to: string } {
  const now = new Date();
  const days = preset === "7d" ? 7 : preset === "30d" ? 30 : 90;
  // Durchgängig in UTC rechnen, wie Route und Endpoint. Lokale Datumsarithmetik würde den Zeitraum bei
  // Zeitumstellungen um einen Tag verschieben.
  const from = new Date(now.getTime() - days * 86_400_000);
  return {
    date_from: from.toISOString().split("T")[0],
    date_to: now.toISOString().split("T")[0],
  };
}

/** Auflösungen je Zeitraum. Die erste Option ist der Standard. Wochen gibt es erst ab 30 Tagen. */
function getGranularityOptions(preset: DatePreset): { value: ApiKeyUsageGranularity; label: string }[] {
  return preset === "7d"
    ? [
        { value: "8h", label: "8 Std." },
        { value: "day", label: "Tag" },
      ]
    : [
        { value: "day", label: "Tag" },
        { value: "week", label: "Woche" },
      ];
}

/**
 * Behält die gewählte Auflösung, solange der Zeitraum sie anbietet, sonst gilt der Standard des Zeitraums.
 * Wird beim Wechsel des Zeitraums angewendet, damit die Auswahl nie unsichtbar „nachwirkt“.
 */
function resolveGranularity(preset: DatePreset, current: ApiKeyUsageGranularity): ApiKeyUsageGranularity {
  const options = getGranularityOptions(preset);
  return options.find((o) => o.value === current)?.value ?? options[0].value;
}

const metricOptions: { value: UsageMetric; label: string }[] = USAGE_METRICS.map((value) => ({
  value,
  label: USAGE_METRIC_LABELS[value],
}));

function formatCount(n: number): string {
  return n.toLocaleString("de-DE", { maximumFractionDigits: 0 });
}

function formatMs(n: number): string {
  return `${Math.round(n).toLocaleString("de-DE")} ms`;
}

function MetricTile({ label, value, emphasis }: { label: string; value: string; emphasis?: boolean }) {
  return (
    <div className="min-w-0">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={cn("text-base font-semibold tabular-nums break-words", emphasis && "text-red-600 dark:text-red-400")}>
        {value}
      </p>
    </div>
  );
}

function KeyUsageRow({ report }: { report: ApiKeyUsageKeyReport }) {
  const t: ApiKeyUsageTotals = report.totals;
  return (
    <SettingsCard className="p-4 sm:p-5 min-w-0">
      <div className="space-y-4 min-w-0">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span className="font-medium break-words min-w-0">{report.name || "Ohne Namen"}</span>
          {report.key_prefix && (
            <code className="text-xs text-muted-foreground break-all">{report.key_prefix}…</code>
          )}
          <StatusBadge status={report.status as ApiKeyItem["status"]} />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-x-4 gap-y-3">
          <MetricTile label="Anfragen" value={formatCount(t.request_count)} />
          <MetricTile label="Fehler" value={formatCount(t.error_count)} emphasis={t.error_count > 0} />
          <MetricTile label="Ø Query-Zeit" value={formatMs(t.query_time_avg_ms)} />
          <MetricTile label="Zeilen" value={formatCount(t.rows_returned_sum)} />
          <MetricTile label="Queries" value={formatCount(t.query_count_sum)} />
          <MetricTile label="Ø Antwortzeit" value={formatMs(t.response_time_avg_ms)} />
        </div>

        <div className="min-w-0">
          {report.series.length === 0 ? (
            <p className="text-xs text-muted-foreground">Keine Anfragen im Zeitraum.</p>
          ) : (
            <ApiKeyUsageChart series={report.series} />
          )}
        </div>
      </div>
    </SettingsCard>
  );
}

interface UsageResponse {
  date_from?: string;
  date_to?: string;
  granularity?: ApiKeyUsageGranularity;
  keys: ApiKeyUsageKeyReport[];
}

/** Zeitraum und Auflösung, mit denen die angezeigten Daten geladen wurden. */
interface LoadedRange {
  dateFrom: string;
  dateTo: string;
  granularity: ApiKeyUsageGranularity;
}

const GRANULARITY_SUBTITLES: Record<ApiKeyUsageGranularity, string> = {
  week: "Wochenweise, gestapelt nach API-Key.",
  "8h": "Alle 8 Stunden, gestapelt nach API-Key.",
  day: "Tagesweise, gestapelt nach API-Key.",
};

interface UsageState {
  loaded: LoadedRange | null;
  keys: ApiKeyUsageKeyReport[];
  loading: boolean;
  error: string | null;
  forbidden: boolean;
}

type UsageAction =
  | { type: "START" }
  | { type: "FORBIDDEN" }
  | { type: "SUCCESS"; keys: ApiKeyUsageKeyReport[]; loaded: LoadedRange }
  | { type: "ERROR"; error: string };

function usageReducer(state: UsageState, action: UsageAction): UsageState {
  switch (action.type) {
    case "START":
      // Bisherige Daten bleiben beim Nachladen stehen (gedimmt), damit Layout und Pillen nicht springen.
      return { ...state, loading: true, error: null };
    case "FORBIDDEN":
      return { ...state, loading: false, forbidden: true };
    case "SUCCESS":
      return { loaded: action.loaded, keys: action.keys, loading: false, error: null, forbidden: false };
    case "ERROR":
      // Veraltete Daten dürfen nicht zu einer neuen Auswahl angezeigt werden.
      return { loaded: null, keys: [], loading: false, error: action.error, forbidden: state.forbidden };
  }
}

async function fetchApiKeyUsageAction(
  preset: DatePreset,
  granularity: ApiKeyUsageGranularity,
  signal: AbortSignal
): Promise<UsageAction | null> {
  try {
    const { date_from, date_to } = getDateRange(preset);
    const params = new URLSearchParams({ date_from, date_to, granularity });
    const res = await fetch(`/api/einstellungen/api-keys/nutzung?${params.toString()}`, { signal });
    if (signal.aborted) return null;

    if (res.status === 403) {
      return { type: "FORBIDDEN" };
    }
    if (!res.ok) {
      const json = await res.json().catch(() => ({}));
      if (signal.aborted) return null;
      throw new Error(json.error || "Die Nutzungsauswertung konnte nicht geladen werden.");
    }
    const data: UsageResponse = await res.json();
    if (signal.aborted) return null;
    return {
      type: "SUCCESS",
      keys: Array.isArray(data.keys) ? data.keys : [],
      loaded: {
        dateFrom: data.date_from ?? date_from,
        dateTo: data.date_to ?? date_to,
        granularity: data.granularity ?? granularity,
      },
    };
  } catch (err: unknown) {
    if (signal.aborted || (err instanceof DOMException && err.name === "AbortError")) return null;
    return { type: "ERROR", error: err instanceof Error ? err.message : "Unbekannter Fehler." };
  }
}

function useApiKeyUsageData(preset: DatePreset, granularity: ApiKeyUsageGranularity) {
  const [state, dispatch] = useReducer(usageReducer, {
    loaded: null,
    keys: [],
    loading: true,
    error: null,
    forbidden: false,
  });
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    dispatch({ type: "START" });
    fetchApiKeyUsageAction(preset, granularity, controller.signal).then((action) => {
      if (!controller.signal.aborted && action) {
        dispatch(action);
      }
    });
    return () => controller.abort();
  }, [preset, granularity, reloadKey]);

  const retry = () => setReloadKey((n) => n + 1);

  return { ...state, retry };
}

function UsageLoadingSkeleton() {
  return (
    <div className="space-y-3">
      <SettingsCard className="p-4 sm:p-5">
        <Skeleton className="h-4 w-32 mb-4" />
        <Skeleton className="h-64 sm:h-80 w-full" />
      </SettingsCard>
      {Array.from({ length: 2 }).map((_, i) => (
        <SettingsCard key={i} className="p-4 sm:p-5">
          <Skeleton className="h-4 w-40 mb-4" />
          <Skeleton className="h-12 w-full" />
        </SettingsCard>
      ))}
    </div>
  );
}

function UsageOverviewCard({
  keys,
  loaded,
  metric,
  onMetricChange,
}: {
  keys: ApiKeyUsageKeyReport[];
  loaded: LoadedRange;
  metric: UsageMetric;
  onMetricChange: (metric: UsageMetric) => void;
}) {
  return (
    <SettingsCard className="p-4 sm:p-5 min-w-0">
      <div className="@container space-y-4 min-w-0">
        <div className="flex flex-col gap-3 @lg:flex-row @lg:items-center @lg:justify-between min-w-0">
          <div className="min-w-0">
            <p className="font-medium">Verlauf aller Keys</p>
            <p className="text-xs text-muted-foreground">{GRANULARITY_SUBTITLES[loaded.granularity]}</p>
          </div>
          <AnimatedPillToggle
            tabs={metricOptions}
            activeTab={metric}
            onTabChange={onMetricChange}
            layoutId="active-api-key-usage-metric-pill"
            ariaLabel="Kennzahl"
            size="sm"
            className="@max-[14rem]:flex-wrap @max-[14rem]:rounded-2xl"
          />
        </div>
        <ApiKeyUsageOverviewChart
          keys={keys}
          metric={metric}
          granularity={loaded.granularity}
          dateFrom={loaded.dateFrom}
          dateTo={loaded.dateTo}
        />
      </div>
    </SettingsCard>
  );
}

export default function ApiKeyUsageSection() {
  const [preset, setPreset] = useState<DatePreset>("30d");
  const [granularity, setGranularity] = useState<ApiKeyUsageGranularity>(() => getGranularityOptions("30d")[0].value);
  const [metric, setMetric] = useState<UsageMetric>("request_count");
  const { loaded, keys, loading, error, forbidden, retry } = useApiKeyUsageData(preset, granularity);

  // Zeitraum und Auflösung ändern sich im selben Schritt, damit nur eine Anfrage entsteht.
  const handlePresetChange = (next: DatePreset) => {
    setPreset(next);
    setGranularity((current) => resolveGranularity(next, current));
  };

  // Ohne Recht zur API-Key-Verwaltung bleibt die Auswertung unsichtbar.
  if (forbidden) return null;

  return (
    <SettingsSection
      title="Nutzung je API-Key"
      description="Anfragen, Fehler und Antwortzeiten je Schlüssel im gewählten Zeitraum."
    >
      <div className="flex flex-col sm:flex-row sm:flex-wrap gap-3">
        <AnimatedPillToggle
          tabs={datePresets}
          activeTab={preset}
          onTabChange={handlePresetChange}
          layoutId="active-api-key-usage-tab-pill"
          ariaLabel="Zeitraum"
        />
        <AnimatedPillToggle
          tabs={getGranularityOptions(preset)}
          activeTab={granularity}
          onTabChange={setGranularity}
          layoutId="active-api-key-usage-granularity-pill"
          ariaLabel="Auflösung"
        />
      </div>

      {/* Skeleton nur beim ersten Laden. Danach bleiben die Daten sichtbar, damit Pillen und Seitenhöhe stabil bleiben. */}
      {loading && !loaded && <UsageLoadingSkeleton />}
      {!loading && error && (
        <div role="alert" className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
          <p className="text-red-600 dark:text-red-400 min-w-0 break-words">{error}</p>
          <button
            type="button"
            onClick={retry}
            className="-my-1.5 inline-block py-1.5 font-medium underline underline-offset-4 hover:text-foreground text-muted-foreground cursor-pointer"
          >
            Erneut versuchen
          </button>
        </div>
      )}
      {!loading && !error && loaded && keys.length === 0 && (
        <div className="py-8 text-center text-muted-foreground space-y-2">
          <Activity className="h-8 w-8 mx-auto text-muted-foreground/40" />
          <p className="text-sm">Noch keine API-Keys für die Auswertung vorhanden.</p>
        </div>
      )}
      {loaded && !error && keys.length > 0 && (
        <div
          aria-busy={loading}
          className={cn("space-y-3 transition-opacity duration-200", loading && "opacity-50 pointer-events-none")}
        >
          <UsageOverviewCard
            keys={keys}
            loaded={loaded}
            metric={metric}
            onMetricChange={setMetric}
          />
          {keys.map((report) => (
            <KeyUsageRow key={report.id} report={report} />
          ))}
        </div>
      )}
    </SettingsSection>
  );
}
