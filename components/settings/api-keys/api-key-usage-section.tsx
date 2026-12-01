"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { motion } from "framer-motion";
import { Activity } from "lucide-react";
import { SettingsCard, SettingsSection } from "@/components/settings/shared";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import type { ApiKeyUsageKeyReport, ApiKeyUsageTotals } from "@/lib/api-key-usage";
import { StatusBadge } from "./helpers";
import type { ApiKeyItem } from "./types";

const ApiKeyUsageChart = dynamic(
  () => import("./api-key-usage-chart").then((mod) => mod.ApiKeyUsageChart),
  { ssr: false }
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
  const from = new Date(now);
  from.setDate(from.getDate() - days);
  return {
    date_from: from.toISOString().split("T")[0],
    date_to: now.toISOString().split("T")[0],
  };
}

function getGranularity(preset: DatePreset): string {
  return preset === "7d" ? "8h" : "day";
}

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
  keys: ApiKeyUsageKeyReport[];
}

export default function ApiKeyUsageSection() {
  const [preset, setPreset] = useState<DatePreset>("30d");
  const [keys, setKeys] = useState<ApiKeyUsageKeyReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);

  useEffect(() => {
    let active = true;

    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const { date_from, date_to } = getDateRange(preset);
        const params = new URLSearchParams({ date_from, date_to, granularity: getGranularity(preset) });
        const res = await fetch(`/api/einstellungen/api-keys/nutzung?${params.toString()}`);
        if (!active) return;

        if (res.status === 403) {
          setForbidden(true);
          return;
        }
        if (!res.ok) {
          const json = await res.json().catch(() => ({}));
          throw new Error(json.error || "Die Nutzungsauswertung konnte nicht geladen werden.");
        }
        const data: UsageResponse = await res.json();
        setForbidden(false);
        setKeys(Array.isArray(data.keys) ? data.keys : []);
      } catch (err: unknown) {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Unbekannter Fehler.");
      } finally {
        if (active) setLoading(false);
      }
    };

    load();
    return () => {
      active = false;
    };
  }, [preset]);

  // Ohne Recht zur API-Key-Verwaltung bleibt die Auswertung unsichtbar.
  if (forbidden) return null;

  return (
    <SettingsSection
      title="Nutzung je API-Key"
      description="Anfragen, Fehler und Antwortzeiten je Schlüssel im gewählten Zeitraum."
    >
      <div className="flex items-center gap-1 bg-zinc-100/80 dark:bg-zinc-900/80 border border-zinc-200/30 dark:border-zinc-800/30 p-1 rounded-full relative w-full sm:w-fit select-none">
        {datePresets.map(({ value, label }) => (
          <motion.button
            key={value}
            layout
            onClick={() => setPreset(value)}
            type="button"
            className={cn(
              "flex-1 sm:flex-initial flex items-center justify-center gap-2 rounded-full h-9 px-6 relative outline-none cursor-pointer text-sm font-medium transition-colors duration-300",
              preset === value
                ? "text-gray-900 dark:text-gray-100 font-semibold"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            {preset === value && (
              <motion.div
                layoutId="active-api-key-usage-tab-pill"
                className="absolute inset-0 bg-white dark:bg-zinc-800 shadow-sm border border-zinc-200/10 dark:border-zinc-700/30 rounded-full -z-10"
                transition={{ type: "spring", stiffness: 380, damping: 30 }}
              />
            )}
            <span>{label}</span>
          </motion.button>
        ))}
      </div>

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 2 }).map((_, i) => (
            <SettingsCard key={i} className="p-4 sm:p-5">
              <Skeleton className="h-4 w-40 mb-4" />
              <Skeleton className="h-12 w-full" />
            </SettingsCard>
          ))}
        </div>
      ) : error ? (
        <p className="text-sm text-red-600 dark:text-red-400">{error}</p>
      ) : keys.length === 0 ? (
        <div className="py-8 text-center text-muted-foreground space-y-2">
          <Activity className="h-8 w-8 mx-auto text-muted-foreground/40" />
          <p className="text-sm">Noch keine API-Keys für die Auswertung vorhanden.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {keys.map((report) => (
            <KeyUsageRow key={report.id} report={report} />
          ))}
        </div>
      )}
    </SettingsSection>
  );
}
