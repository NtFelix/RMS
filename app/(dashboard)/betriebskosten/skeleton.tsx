import { ShellPageSkeleton } from "@/components/dashboard/shell/page-skeleton"
import { Skeleton } from "@/components/ui/skeleton"
import { OPERATING_COSTS_TABLE_GRID_TEMPLATE, OPERATING_COSTS_TABLE_MIN_WIDTH } from "@/components/tables/operating-costs-table-columns"

const SKELETON_ROWS = 8

// Platzhalter der Betriebskosten-Tabelle: dasselbe Spaltenraster (OPERATING_COSTS_TABLE_GRID_TEMPLATE) und dieselbe
// Mindestbreite wie die echte Tabelle (table-fixed), im selben Scroll-Wrapper. Kopfzeile und Zeilen sind so bei jeder
// Breite deckungsgleich mit der fertigen Seite, auch dort, wo die Tabelle horizontal scrollt.
function BetriebskostenTableSkeleton() {
  const grid = { gridTemplateColumns: OPERATING_COSTS_TABLE_GRID_TEMPLATE }
  return (
    <div className="-mx-4 overflow-x-auto sm:mx-0">
      <div className="flex flex-col max-md:!min-w-0" style={{ minWidth: OPERATING_COSTS_TABLE_MIN_WIDTH }}>
        <div className="grid h-10 items-center border-b border-foreground/15 md:h-12 max-md:!grid-cols-[3rem_minmax(0,1fr)] max-md:[&>*:nth-child(n+3)]:hidden" style={grid}>
          <div><Skeleton className="size-4 rounded" /></div>
          <div className="px-3"><Skeleton className="h-3.5 w-16" /></div>
          <div className="px-3"><Skeleton className="h-3.5 w-12" /></div>
          <div className="px-3"><Skeleton className="h-3.5 w-20" /></div>
          <div className="px-3"><Skeleton className="h-3.5 w-14" /></div>
          <div className="px-3"><Skeleton className="h-3.5 w-24" /></div>
          <div className="px-3"><Skeleton className="h-3.5 w-20" /></div>
          <div className="flex justify-end px-3"><Skeleton className="h-3.5 w-14" /></div>
        </div>
        {Array.from({ length: SKELETON_ROWS }).map((_, i) => (
          <div key={i} className="grid h-[55px] items-center border-b md:h-[71px] max-md:h-auto max-md:!grid-cols-[3rem_minmax(0,1fr)_3.5rem] max-md:gap-y-2 max-md:py-3 max-md:[&>*:nth-child(1)]:row-span-2 max-md:[&>*:nth-child(3)]:col-start-2 max-md:[&>*:nth-child(n+4)]:hidden" style={grid}>
            <div className="pl-2 md:pl-4"><Skeleton className="size-4 rounded" /></div>
            <div className="px-3"><Skeleton className="h-4 w-4/5" /></div>
            <div className="px-3"><Skeleton className="h-4 w-3/4" /></div>
            <div className="px-3"><Skeleton className="h-5 w-4/5 rounded-full" /></div>
            <div className="px-3"><Skeleton className="h-4 w-3/4" /></div>
            <div className="px-3"><Skeleton className="h-5 w-4/5 rounded-full" /></div>
            <div className="px-3"><Skeleton className="h-4 w-1/2" /></div>
            <div className="flex justify-end pr-2"><Skeleton className="h-8 w-24 rounded-full" /></div>
          </div>
        ))}
      </div>
    </div>
  )
}

// Suspense fallback of page.tsx and loading.tsx: same rail sections, top bar, column grid and row height as client-wrapper.tsx.
// Row height of the table (measured with the seed data): 55 px on phones, 71 px from md up (all cells are single-line
// with truncate, so the height does not depend on the data). Standard case: the "Anleitung" card above the table is
// not part of the skeleton (it is hidden once dismissed and the skeleton cannot read the cookie); neither is the
// Übersicht tab, which has its own loading placeholder.
export function BetriebskostenSkeleton() {
  return (
    <ShellPageSkeleton
      label="Betriebskosten werden geladen"
      title="Betriebskosten"
      rail={[
        { label: "Ansichten", items: 2 },
        { label: "Kennzahlen", stats: 4, stacked: true },
        { label: "Filter", items: 3 },
      ]}
      table={<BetriebskostenTableSkeleton />}
    />
  )
}
