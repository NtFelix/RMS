import { ShellPageSkeleton } from "@/components/dashboard/shell/page-skeleton"
import { Skeleton } from "@/components/ui/skeleton"
import { MAILS_TABLE_GRID_TEMPLATE, MAILS_TABLE_MIN_WIDTH } from "@/components/mails-table-columns"

const SKELETON_ROWS = 8

// Platzhalter der E-Mail-Tabelle: dasselbe Spaltenraster (MAILS_TABLE_GRID_TEMPLATE) und dieselbe Mindestbreite wie die
// echte Tabelle (table-fixed), im selben Scroll-Wrapper. Kopfzeile und Zeilen sind so bei jeder Breite deckungsgleich
// mit der fertigen Seite, auch dort, wo die Tabelle horizontal scrollt.
export function MailsTableSkeleton() {
  const grid = { gridTemplateColumns: MAILS_TABLE_GRID_TEMPLATE }
  return (
    <div className="-mx-4 overflow-x-auto sm:mx-0">
      <div className="flex flex-col" style={{ minWidth: MAILS_TABLE_MIN_WIDTH }}>
        <div className="grid h-10 items-center border-b border-foreground/15 md:h-12" style={grid}>
          <div><Skeleton className="size-4 rounded" /></div>
          <div className="px-3"><Skeleton className="size-3.5 rounded" /></div>
          <div className="px-3"><Skeleton className="h-3.5 w-16" /></div>
          <div className="px-3"><Skeleton className="h-3.5 w-14" /></div>
          <div className="px-3"><Skeleton className="h-3.5 w-14" /></div>
          <div className="px-3"><Skeleton className="h-3.5 w-12" /></div>
          <div className="flex justify-end px-3"><Skeleton className="h-3.5 w-14" /></div>
        </div>
        {Array.from({ length: SKELETON_ROWS }).map((_, i) => (
          <div key={i} className="grid h-[65px] items-center border-b md:h-[71px]" style={grid}>
            <div className="pl-2 md:pl-4"><Skeleton className="size-4 rounded" /></div>
            <div className="px-3"><Skeleton className="size-7 rounded-full" /></div>
            <div className="flex min-w-0 items-center gap-3 px-3">
              <Skeleton className="size-8 shrink-0 rounded-full" />
              <Skeleton className="h-4 min-w-0 flex-1" />
            </div>
            <div className="px-3"><Skeleton className="h-4 w-4/5" /></div>
            <div className="px-3"><Skeleton className="h-4 w-4/5" /></div>
            <div className="px-3"><Skeleton className="h-5 w-4/5 rounded-full" /></div>
            <div className="flex justify-end pr-2"><Skeleton className="h-8 w-28 rounded-full" /></div>
          </div>
        ))}
      </div>
    </div>
  )
}

// Suspense fallback of page.tsx and loading.tsx: same rail sections, top bar, column grid and row height as client-wrapper.tsx.
// Row height of the mail table (measured with the harness data): 65 px on phones, 71 px from md up (the action buttons
// make the row 6 px taller). All cells are single-line (truncate), so the height does not depend on the data.
export function MailsSkeleton() {
  return (
    <ShellPageSkeleton
      label="E-Mails werden geladen"
      title="E-Mails"
      rail={[
        { label: "Ordner", items: 5 },
        { label: "Kennzahlen", stats: 3 },
      ]}
      table={<MailsTableSkeleton />}
    />
  )
}
