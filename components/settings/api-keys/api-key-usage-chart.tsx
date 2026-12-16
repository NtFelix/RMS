"use client"

import { Bar, BarChart, ResponsiveContainer } from "recharts"
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart"
import type { ApiKeyUsageSeriesPoint } from "@/lib/api-key-usage"

const chartConfig = {
  request_count: { label: "Anfragen", color: "var(--color-chart-1, #2563eb)" },
} satisfies ChartConfig

interface ApiKeyUsageChartProps {
  series: ApiKeyUsageSeriesPoint[]
}

/** Mini-Diagramm je API-Key: Anfragen je Zeitbucket. Wird nur im Browser geladen. */
export function ApiKeyUsageChart({ series }: ApiKeyUsageChartProps) {
  return (
    <ChartContainer config={chartConfig} className="aspect-auto h-14 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={series} margin={{ top: 2, right: 0, left: 0, bottom: 0 }}>
          <ChartTooltip content={<ChartTooltipContent hideIndicator />} />
          <Bar
            dataKey="request_count"
            name="Anfragen"
            fill="var(--color-request_count)"
            radius={[2, 2, 0, 0]}
            maxBarSize={18}
          />
        </BarChart>
      </ResponsiveContainer>
    </ChartContainer>
  )
}
