import { ShellPageSkeleton } from "@/components/dashboard/shell/page-skeleton"

// Suspense fallback of page.tsx and loading.tsx: same rail sections, top bar and row height as client.tsx.
export function WohnungenSkeleton() {
  return (
    <ShellPageSkeleton
      label="Wohnungen werden geladen"
      title="Wohnungen"
      rail={[
        { label: "Ansichten", items: 2 },
        { label: "Kennzahlen", stats: 4 },
        { label: "Filter", items: 3 },
      ]}
    />
  )
}
