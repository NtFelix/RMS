import { ShellPageSkeleton } from "@/components/dashboard/shell/page-skeleton"

// Suspense fallback of page.tsx and loading.tsx: the table only (rail and top bar belong to the objekte layout).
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
      // Rail und Top-Bar stehen im Layout (objekte) und bleiben beim Laden sichtbar
      contentOnly
      rowClassName="h-[65px] max-md:h-[91px] md:max-[1365.98px]:h-[73px] min-[1366px]:h-[71px]"
    />
  )
}

/** Platzhalter der Karte: dieselbe Fläche wie das Portfolio, Inseln und Häuser wachsen erst mit den Daten. */
export function HaeuserKarteSkeleton() {
  return (
    <div role="status" aria-busy="true" aria-label="Häuser werden geladen" className="flex flex-1 flex-col p-4 sm:p-6">
      <div aria-hidden="true" className="min-h-96 flex-1 rounded-[40px] bg-surface-outer motion-safe:animate-pulse" />
    </div>
  )
}
