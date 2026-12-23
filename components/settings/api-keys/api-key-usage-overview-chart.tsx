"use client"

import { useMemo } from "react"
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, XAxis, YAxis } from "recharts"
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart"
import type { ApiKeyUsageGranularity, ApiKeyUsageKeyReport } from "@/lib/api-key-usage"
import {
  buildStackedChartData,
  buildTimeAxis,
  formatBucketLabel,
  USAGE_METRIC_LABELS,
  type UsageMetric,
} from "@/lib/api-key-usage-chart"

/** Feste Farben statt Theme-Tokens: Segmente müssen im hellen und dunklen Modus unterscheidbar bleiben. */
const SEGMENT_COLORS = ["#2563eb", "#16a34a", "#f59e0b", "#8b5cf6", "#ec4899", "#0891b2", "#ea580c"]
const OTHER_COLOR = "#94a3b8"

function formatNumber(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`
  return n.toLocaleString("de-DE")
}

interface ApiKeyUsageOverviewChartProps {
  keys: ApiKeyUsageKeyReport[]
  metric: UsageMetric
  granularity: ApiKeyUsageGranularity
  dateFrom: string
  dateTo: string
}

/** Gesamtdiagramm: je Zeitbucket ein Balken, gestapelt nach API-Key. Wird nur im Browser geladen. */
export function ApiKeyUsageOverviewChart({
  keys,
  metric,
  granularity,
  dateFrom,
  dateTo,
}: ApiKeyUsageOverviewChartProps) {
  const { segments, rows } = useMemo(
    () => buildStackedChartData(keys, metric, buildTimeAxis(dateFrom, dateTo, granularity)),
    [keys, metric, granularity, dateFrom, dateTo]
  )

  const colorFor = (dataKey: string, index: number) =>
    dataKey === "other" ? OTHER_COLOR : SEGMENT_COLORS[index % SEGMENT_COLORS.length]

  const chartConfig = useMemo(() => {
    const config: ChartConfig = {}
    segments.forEach((segment, index) => {
      config[segment.dataKey] = { label: segment.label, color: colorFor(segment.dataKey, index) }
    })
    return config
  }, [segments])

  if (segments.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        Keine Werte für „{USAGE_METRIC_LABELS[metric]}“ im Zeitraum.
      </p>
    )
  }

  const barMaxSize = granularity === "week" ? 56 : granularity === "8h" ? 20 : 36

  return (
    <div className="space-y-3 min-w-0">
      <ChartContainer config={chartConfig} className="aspect-auto h-64 sm:h-80 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} />
            <XAxis
              dataKey="date"
              tick={{ fontSize: 11 }}
              tickLine={false}
              axisLine={false}
              minTickGap={24}
              tickFormatter={(value: string) => formatBucketLabel(value, granularity)}
            />
            <YAxis
              tick={{ fontSize: 11 }}
              tickLine={false}
              axisLine={false}
              allowDecimals={false}
              tickFormatter={formatNumber}
            />
            <ChartTooltip
              cursor={{ fill: "rgba(148, 163, 184, 0.12)" }}
              content={
                <ChartTooltipContent
                  labelFormatter={(label) => (
                    <div className="font-medium">{formatBucketLabel(String(label), granularity, true)}</div>
                  )}
                />
              }
            />
            {segments.map((segment, index) => (
              <Bar
                key={segment.dataKey}
                dataKey={segment.dataKey}
                name={segment.label}
                stackId="usage"
                fill={`var(--color-${segment.dataKey})`}
                radius={index === segments.length - 1 ? [3, 3, 0, 0] : 0}
                maxBarSize={barMaxSize}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </ChartContainer>

      <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
        {segments.map((segment, index) => (
          <li key={segment.dataKey} className="flex items-center gap-1.5 min-w-0">
            <span
              aria-hidden="true"
              className="h-2.5 w-2.5 shrink-0 rounded-sm"
              style={{ backgroundColor: colorFor(segment.dataKey, index) }}
            />
            <span className="break-words min-w-0">{segment.label}</span>
            <span className="tabular-nums">{segment.total.toLocaleString("de-DE")}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
