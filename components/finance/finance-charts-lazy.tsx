"use client"

import dynamic from "next/dynamic"

// Diagramme der Übersicht, beim ersten Rendern geladen: recharts bleibt so aus dem Chunk der Finanzen-Seite, deren
// Startansicht die Tabelle ist. Der Platzhalter füllt den Container der Diagramme (feste Höhe im Aufrufer), die Karte
// ändert ihre Größe also nicht, wenn das Diagramm eintrifft.
function ChartPlaceholder() {
  return <div className="size-full" aria-hidden="true" />
}

export const FinanceTrendChart = dynamic(() => import("@/components/finance/finance-trend-chart").then((mod) => mod.FinanceTrendChart), {
  ssr: false,
  loading: ChartPlaceholder,
})

export const FinanceDonutChart = dynamic(() => import("@/components/dashboard/dashboard-charts").then((mod) => mod.FinanceDonutChart), {
  ssr: false,
  loading: ChartPlaceholder,
})

export const BaseDonutChart = dynamic(() => import("@/components/dashboard/dashboard-charts").then((mod) => mod.BaseDonutChart), {
  ssr: false,
  loading: ChartPlaceholder,
})
