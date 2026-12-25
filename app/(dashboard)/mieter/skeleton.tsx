import { ShellPageSkeleton } from "@/components/dashboard/shell/page-skeleton"
import { Skeleton } from "@/components/ui/skeleton"
import { TENANT_TABLE_GRID_TEMPLATE, TENANT_TABLE_MIN_WIDTH } from "@/components/tables/tenant-table-columns"

const SKELETON_ROWS = 8

// Platzhalter der Mieter-Tabelle: dasselbe Spaltenraster (TENANT_TABLE_GRID_TEMPLATE) und dieselbe Mindestbreite wie
// die echte Tabelle (table-fixed), im selben Scroll-Wrapper. Kopfzeile und Zeilen sind so in jeder Ansicht und bei
// jeder Breite deckungsgleich mit der fertigen Seite, auch dort, wo die Tabelle horizontal scrollt.
function MieterTableSkeleton() {
  const grid = { gridTemplateColumns: TENANT_TABLE_GRID_TEMPLATE }
  return (
    <div className="-mx-4 overflow-x-auto sm:mx-0">
      <div className="flex flex-col max-md:!min-w-0" style={{ minWidth: TENANT_TABLE_MIN_WIDTH }}>
        <div className="grid h-10 items-center border-b border-foreground/15 md:h-12 max-md:!flex max-md:gap-4 max-md:px-4 max-md:[&>div:nth-child(n+3)]:hidden" style={grid}>
          <div><Skeleton className="size-4 rounded" /></div>
          <div className="px-3"><Skeleton className="h-3.5 w-16" /></div>
          <div className="px-3"><Skeleton className="h-3.5 w-16" /></div>
          <div className="px-3"><Skeleton className="h-3.5 w-14" /></div>
          <div className="px-3"><Skeleton className="h-3.5 w-16" /></div>
          <div className="px-3"><Skeleton className="h-3.5 w-20" /></div>
          <div className="flex justify-end px-3"><Skeleton className="h-3.5 w-14" /></div>
        </div>
        {Array.from({ length: SKELETON_ROWS }).map((_, i) => (
          <div key={i} className="grid h-[69px] items-center border-b md:h-[71px] max-md:!flex max-md:pl-2 max-md:[&>div:nth-child(n+3):not(:last-child)]:hidden" style={grid}>
            <div className="pl-2 md:pl-4"><Skeleton className="size-4 rounded" /></div>
            <div className="flex min-w-0 items-center gap-3 px-3 max-md:flex-1">
              <Skeleton className="size-9 shrink-0 rounded-full max-md:hidden" />
              <Skeleton className="h-4 min-w-0 flex-1" />
            </div>
            <div className="px-3"><Skeleton className="h-4 w-3/4" /></div>
            <div className="px-3"><Skeleton className="h-4 w-4/5" /></div>
            <div className="px-3"><Skeleton className="h-4 w-4/5" /></div>
            <div className="px-3"><Skeleton className="h-4 w-3/5" /></div>
            <div className="flex justify-end pr-2"><Skeleton className="h-8 w-24 rounded-full max-md:w-8" /></div>
          </div>
        ))}
      </div>
    </div>
  )
}

// Suspense fallback of page.tsx and loading.tsx: same rail sections, top bar, column grid and row height as client-wrapper.tsx.
// Row height of the tenant table (measured with the seed data): 69 px on phones (avatar 36 px + py-4 + border), 71 px
// from md up (the action buttons make the row 2 px taller). All columns are single-line (truncate), so the height does
// not depend on the length of the data.
// The Bewerber entry (feature flag) is not known yet and joins the rail with the page.
export function MieterSkeleton() {
  return (
    <ShellPageSkeleton
      label="Mieter werden geladen"
      title="Mieter"
      rail={[
        { label: "Ansichten", items: 2 },
        { label: "Kennzahlen", stats: 3 },
        { label: "Filter", items: 3 },
      ]}
      table={<MieterTableSkeleton />}
    />
  )
}
