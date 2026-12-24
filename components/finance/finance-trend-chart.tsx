"use client"

// Statischer Import gewollt: dieses Modul ist schon der nachgeladene Chunk (finance-charts-lazy lädt es über next/dynamic).
// react-doctor-disable-next-line react-doctor/prefer-dynamic-import
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Legend, Tooltip as RechartsTooltip, ResponsiveContainer } from "recharts"
import { useAnimateOnce } from "@/components/charts/use-animate-once"
import { useMediaQuery } from "@/hooks/use-media-query"
import { formatAxisValue } from "@/components/finance/format-axis-value"

export interface FinanceTrendPoint {
  name: string
  fullName: string
  Einnahmen: number
  Ausgaben: number
}

// Verlauf von Einnahmen und Ausgaben (Übersicht). Eigene Datei, damit recharts nur geladen wird, wenn die Übersicht
// geöffnet wird (finance-charts-lazy.tsx). Die Flächen wachsen nur beim ersten Erscheinen, nicht bei jeder
// Größenänderung des Containers oder jedem Wechsel des Zeitraums.
export function FinanceTrendChart({ data }: { data: FinanceTrendPoint[] }) {
  const areaAnimation = useAnimateOnce()
  const isMobile = useMediaQuery("(max-width: 767px)")

  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={data} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
        <defs>
          <linearGradient id="colorEinnahmen" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="hsl(var(--success, 142.1 76.2% 36.3%))" stopOpacity={0.2} />
            <stop offset="95%" stopColor="hsl(var(--success, 142.1 76.2% 36.3%))" stopOpacity={0} />
          </linearGradient>
          <linearGradient id="colorAusgaben" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="hsl(var(--destructive, 0 84.2% 60.2%))" stopOpacity={0.2} />
            <stop offset="95%" stopColor="hsl(var(--destructive, 0 84.2% 60.2%))" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(228, 228, 231, 0.1)" />
        <XAxis dataKey="name" tick={{ fontSize: 10 }} />
        <YAxis tick={{ fontSize: 10 }} width={isMobile ? 52 : 45} tickFormatter={isMobile ? formatAxisValue : (val) => `${val} €`} />
        <RechartsTooltip
          labelFormatter={(label, payload) => {
            if (payload && payload[0] && payload[0].payload) {
              return payload[0].payload.fullName || label
            }
            return label
          }}
          formatter={(value: unknown) => [`${Number(value).toLocaleString("de-DE")} €`]}
          contentStyle={{
            backgroundColor: "rgba(255, 255, 255, 0.95)",
            border: "1px solid #e4e4e7",
            borderRadius: "1rem",
            boxShadow: "0 4px 6px -1px rgba(0, 0, 0, 0.1)",
          }}
        />
        <Legend wrapperStyle={{ fontSize: 11, paddingTop: 10 }} />
        <Area type="monotone" dataKey="Einnahmen" stroke="hsl(var(--success, 142.1 76.2% 36.3%))" strokeWidth={2} fillOpacity={1} fill="url(#colorEinnahmen)" {...areaAnimation} />
        <Area type="monotone" dataKey="Ausgaben" stroke="hsl(var(--destructive, 0 84.2% 60.2%))" strokeWidth={2} fillOpacity={1} fill="url(#colorAusgaben)" {...areaAnimation} />
      </AreaChart>
    </ResponsiveContainer>
  )
}
