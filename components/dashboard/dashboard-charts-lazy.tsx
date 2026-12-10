"use client"

import dynamic from "next/dynamic"

// Charts of the overview tabs, loaded on first render: recharts (~83 KB transferred, ~270 KB parsed) stays out of
// the chunk of the list pages, whose default tab is the table. The placeholder takes the same space as the chart
// containers (`flex-1 min-h-[260px]`), so the card does not change size when the chart arrives.
const loadCharts = () => import("@/components/dashboard/dashboard-charts")

function ChartPlaceholder() {
  return <div className="size-full min-h-[260px]" aria-hidden="true" />
}

export const HousesDonutChart = dynamic(() => loadCharts().then((mod) => mod.HousesDonutChart), {
  ssr: false,
  loading: ChartPlaceholder,
})

export const ApartmentsSizeDonutChart = dynamic(() => loadCharts().then((mod) => mod.ApartmentsSizeDonutChart), {
  ssr: false,
  loading: ChartPlaceholder,
})

export const ApartmentsOccupancyDonutChart = dynamic(
  () => loadCharts().then((mod) => mod.ApartmentsOccupancyDonutChart),
  { ssr: false, loading: ChartPlaceholder },
)

export const ApartmentsRentPerSqmBarChart = dynamic(
  () => loadCharts().then((mod) => mod.ApartmentsRentPerSqmBarChart),
  { ssr: false, loading: ChartPlaceholder },
)
