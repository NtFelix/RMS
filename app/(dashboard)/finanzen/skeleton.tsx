import { ShellPageSkeleton } from "@/components/dashboard/shell/page-skeleton"

// Suspense fallback of page.tsx and loading.tsx: same rail sections, top bar and row height as client-wrapper.tsx
// (default view "Transaktionen"). The row height is that of FinanceTable: 36px avatar plus 16px padding on both sides.
export function FinanzenSkeleton() {
  return (
    <ShellPageSkeleton
      label="Finanzen werden geladen"
      title="Finanzen"
      rail={[
        { label: "Ansichten", items: 3 },
        { label: "Ø pro Monat", stats: 3 },
        { label: "Prognose", stats: 1 },
        { label: "Gefiltert", stats: 3 },
        { label: "Typ", items: 3 },
      ]}
      rowClassName="h-[69px]"
      avatar
    />
  )
}
