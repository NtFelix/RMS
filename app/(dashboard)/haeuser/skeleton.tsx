import { ShellPageSkeleton } from "@/components/dashboard/shell/page-skeleton"

// Suspense fallback of page.tsx and loading.tsx: same rail sections, top bar and row height as client-wrapper.tsx.
// Row height of the house table (measured with the seed data): 65 px on phones (p-2 cells), 73 px from md up to
// 1280 px (the name column wraps to two lines next to the rail), 71 px from 1366 px (one line, the action menu sets
// the height). The real height depends on the length of the names; the skeleton follows the measured case.
// Below md the rows are cards (91 px at 375 px width).
// Non-overlapping ranges: Tailwind sorts min-[1366px] before md, so md:h-[73px] would win over it.
export function HaeuserSkeleton() {
  return (
    <ShellPageSkeleton
      label="Häuser werden geladen"
      title="Häuser"
      summary={{ label: "Übersicht", stats: 3, meter: true }}
      rail={[
        { label: "Ansichten", items: 2 },
        { label: "Filter", items: 3 },
      ]}
      rowClassName="h-[65px] max-md:h-[91px] md:max-[1365.98px]:h-[73px] min-[1366px]:h-[71px]"
    />
  )
}
