import { ShellPageSkeleton } from "@/components/dashboard/shell/page-skeleton"
import { Skeleton } from "@/components/ui/skeleton"
import { FINANCE_TABLE_GRID_TEMPLATE, FINANCE_TABLE_MIN_WIDTH } from "@/components/tables/finance-table-columns"

const SKELETON_ROWS = 8

// Platzhalter der Transaktionen-Tabelle: dasselbe Spaltenraster (FINANCE_TABLE_GRID_TEMPLATE) und dieselbe Mindestbreite
// wie die echte Tabelle (table-fixed), im selben Scroll-Wrapper. Kopfzeile und Zeilen sind so bei jeder Breite
// deckungsgleich mit der fertigen Seite, auch dort, wo die Tabelle horizontal scrollt.
function FinanzenTableSkeleton() {
  const grid = { gridTemplateColumns: FINANCE_TABLE_GRID_TEMPLATE }
  return (
    <div className="-mx-4 overflow-x-auto sm:mx-0">
      <div className="flex flex-col max-md:!min-w-0" style={{ minWidth: FINANCE_TABLE_MIN_WIDTH }}>
        <div className="grid h-10 items-center border-b border-foreground/15 md:h-12 max-md:!grid-cols-[3rem_1fr] max-md:[&>div:nth-child(n+3)]:hidden max-md:[&>div:first-child]:pl-4" style={grid}>
          <div><Skeleton className="size-4 rounded" /></div>
          <div className="px-3"><Skeleton className="h-3.5 w-24" /></div>
          <div className="px-3"><Skeleton className="h-3.5 w-16" /></div>
          <div className="px-3"><Skeleton className="h-3.5 w-12" /></div>
          <div className="px-3"><Skeleton className="h-3.5 w-12" /></div>
          <div className="px-3"><Skeleton className="h-3.5 w-8" /></div>
          <div className="flex justify-end px-3"><Skeleton className="h-3.5 w-14" /></div>
        </div>
        {Array.from({ length: SKELETON_ROWS }).map((_, i) => (
          <div key={i} className="grid h-[69px] items-center border-b md:h-[71px] max-md:!grid-cols-[3rem_1fr_6rem] max-md:[&>div:nth-child(n+3):not(:nth-child(5))]:hidden" style={grid}>
            <div className="pl-2 max-md:pl-4 md:pl-4"><Skeleton className="size-4 rounded" /></div>
            <div className="flex items-center gap-3 px-3">
              <Skeleton className="size-9 shrink-0 rounded-full max-md:hidden" />
              <Skeleton className="h-4 w-3/5" />
            </div>
            <div className="px-3"><Skeleton className="h-4 w-4/5" /></div>
            <div className="px-3"><Skeleton className="h-4 w-4/5" /></div>
            <div className="px-3"><Skeleton className="h-4 w-3/5" /></div>
            <div className="px-3"><Skeleton className="h-5 w-4/5 rounded-full" /></div>
            <div className="flex justify-end pr-2"><Skeleton className="h-8 w-24 rounded-full" /></div>
          </div>
        ))}
      </div>
    </div>
  )
}

// Suspense fallback of page.tsx and loading.tsx: same rail sections, top bar, column grid and row height as
// client-wrapper.tsx (default view "Transaktionen"). Row height of the table (measured with the seed data): 69 px on
// phones (36px avatar plus 16px padding on both sides plus the 1px border), 71 px from md up (there the action pill of
// 39px plus padding makes the row taller than the avatar). All cells are single-line with truncate, so the height does
// not depend on the data.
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
      table={<FinanzenTableSkeleton />}
    />
  )
}
