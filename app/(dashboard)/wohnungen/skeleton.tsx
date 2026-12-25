import { ShellPageSkeleton } from "@/components/dashboard/shell/page-skeleton"
import { Skeleton } from "@/components/ui/skeleton"
import { APARTMENT_TABLE_GRID_TEMPLATE, APARTMENT_TABLE_MIN_WIDTH } from "@/components/tables/apartment-table-columns"

const SKELETON_ROWS = 8

// Platzhalter der Wohnungen-Tabelle: dasselbe Spaltenraster (APARTMENT_TABLE_GRID_TEMPLATE) und dieselbe Mindestbreite
// wie die echte Tabelle (table-fixed), im selben Scroll-Wrapper. Kopfzeile und Zeilen sind so bei jeder Breite
// deckungsgleich mit der fertigen Seite, auch dort, wo die Tabelle horizontal scrollt.
function WohnungenTableSkeleton() {
  const grid = { gridTemplateColumns: APARTMENT_TABLE_GRID_TEMPLATE }
  return (
    <div className="-mx-4 overflow-x-auto sm:mx-0">
      <div className="flex flex-col max-md:!min-w-0" style={{ minWidth: APARTMENT_TABLE_MIN_WIDTH }}>
        <div className="grid h-10 items-center border-b border-foreground/15 md:h-12 max-md:!grid-cols-[2rem_1fr_auto] max-md:[&>div:nth-child(n+4)]:hidden" style={grid}>
          <div><Skeleton className="size-4 rounded" /></div>
          <div className="px-3"><Skeleton className="h-3.5 w-16" /></div>
          <div className="px-3"><Skeleton className="h-3.5 w-12" /></div>
          <div className="px-3"><Skeleton className="h-3.5 w-12" /></div>
          <div className="px-3"><Skeleton className="h-3.5 w-10" /></div>
          <div className="px-3"><Skeleton className="h-3.5 w-10" /></div>
          <div className="px-3"><Skeleton className="h-3.5 w-12" /></div>
          <div className="flex justify-end px-3"><Skeleton className="h-3.5 w-14" /></div>
        </div>
        {Array.from({ length: SKELETON_ROWS }).map((_, i) => (
          <div key={i} className="grid h-[55px] items-center border-b md:h-[71px] max-md:h-[91px] max-md:!grid-cols-[2rem_1fr_auto] max-md:[&>div:nth-child(n+4)]:hidden" style={grid}>
            <div className="pl-2 md:pl-4"><Skeleton className="size-4 rounded" /></div>
            <div className="px-3"><Skeleton className="h-4 w-4/5" /></div>
            <div className="px-3"><Skeleton className="h-4 w-3/5" /></div>
            <div className="px-3"><Skeleton className="h-4 w-3/5" /></div>
            <div className="px-3"><Skeleton className="h-4 w-3/5" /></div>
            <div className="px-3"><Skeleton className="h-4 w-3/4" /></div>
            <div className="px-3"><Skeleton className="h-5 w-4/5 rounded-full" /></div>
            <div className="flex justify-end pr-2"><Skeleton className="h-8 w-24 rounded-full" /></div>
          </div>
        ))}
      </div>
    </div>
  )
}

// Suspense fallback of page.tsx and loading.tsx: same rail sections, top bar, column grid and row height as client.tsx.
// Row height of the table (measured with the seed data): 55 px on phones, 71 px from md up (all cells are single-line
// with truncate, so the height does not depend on the data). Standard case: the rail shows the "Filter" section of the
// Wohnungen tab (the Übersicht tab has no filters and loads on demand).
export function WohnungenSkeleton() {
  return (
    <ShellPageSkeleton
      label="Wohnungen werden geladen"
      title="Wohnungen"
      rail={[
        { label: "Ansichten", items: 2 },
        { label: "Kennzahlen", stats: 4, stacked: true },
        { label: "Filter", items: 3 },
      ]}
      table={<WohnungenTableSkeleton />}
    />
  )
}
