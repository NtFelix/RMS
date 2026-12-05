import { ShellPageSkeleton } from "@/components/dashboard/shell/page-skeleton"

// Loading state of the route (loading.tsx): same rail sections, top bar and row height as client-wrapper.tsx.
export function BetriebskostenSkeleton() {
  return (
    <ShellPageSkeleton
      label="Betriebskosten werden geladen"
      title="Betriebskosten"
      rail={[
        { label: "Ansichten", items: 2 },
        { label: "Kennzahlen", stats: 4 },
        { label: "Filter", items: 3 },
      ]}
      rowClassName="h-[55px]"
    />
  )
}
