import { ShellPageSkeleton } from "@/components/dashboard/shell/page-skeleton"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"
import { MAILS_TABLE_GRID_TEMPLATE, MAILS_TABLE_MIN_WIDTH } from "@/components/mails-table-columns"

const SKELETON_ROWS = 8

// Unter md dieselbe Kartenform wie die Tabelle: Absender und Datum, darunter Betreff, unten Status, Quelle, Aktionen
const MOBILE_CARD = cn(
  "max-md:relative max-md:flex max-md:h-[111px] max-md:flex-wrap max-md:content-center max-md:gap-x-3 max-md:gap-y-1 max-md:pl-12 max-md:pr-4 max-md:[&>div]:px-0",
  "max-md:[&>div:nth-child(1)]:absolute max-md:[&>div:nth-child(1)]:left-4",
  "max-md:[&>div:nth-child(2)]:order-3 max-md:[&>div:nth-child(3)]:order-1 max-md:[&>div:nth-child(3)]:flex-1 max-md:[&>div:nth-child(3)>:first-child]:hidden",
  "max-md:[&>div:nth-child(4)]:order-2 max-md:[&>div:nth-child(4)]:basis-full max-md:[&>div:nth-child(5)]:order-1 max-md:[&>div:nth-child(5)]:w-24",
  "max-md:[&>div:nth-child(6)]:order-3 max-md:[&>div:nth-child(6)]:w-16 max-md:[&>div:nth-child(7)]:order-3 max-md:[&>div:nth-child(7)]:ml-auto",
)

// Platzhalter der E-Mail-Tabelle: dasselbe Spaltenraster (MAILS_TABLE_GRID_TEMPLATE) und dieselbe Mindestbreite wie die
// echte Tabelle (table-fixed), im selben Scroll-Wrapper. Kopfzeile und Zeilen sind so bei jeder Breite deckungsgleich
// mit der fertigen Seite, auch dort, wo die Tabelle horizontal scrollt.
export function MailsTableSkeleton() {
  const grid = { gridTemplateColumns: MAILS_TABLE_GRID_TEMPLATE }
  return (
    <div className="-mx-4 overflow-x-auto sm:mx-0">
      <div className="flex flex-col max-md:min-w-0!" style={{ minWidth: MAILS_TABLE_MIN_WIDTH }}>
        <div className="grid h-10 items-center border-b border-foreground/15 md:h-12 max-md:flex max-md:h-11 max-md:pl-4 max-md:[&>div:nth-child(2)]:hidden max-md:[&>div:nth-child(n+4)]:hidden" style={grid}>
          <div><Skeleton className="size-4 rounded" /></div>
          <div className="px-3"><Skeleton className="size-3.5 rounded" /></div>
          <div className="px-3"><Skeleton className="h-3.5 w-16" /></div>
          <div className="px-3"><Skeleton className="h-3.5 w-14" /></div>
          <div className="px-3"><Skeleton className="h-3.5 w-14" /></div>
          <div className="px-3"><Skeleton className="h-3.5 w-12" /></div>
          <div className="flex justify-end px-3"><Skeleton className="h-3.5 w-14" /></div>
        </div>
        {Array.from({ length: SKELETON_ROWS }).map((_, i) => (
          <div key={i} className={cn("grid h-[65px] items-center border-b md:h-[71px]", MOBILE_CARD)} style={grid}>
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
// Row height of the mail table (measured with the harness data): 111 px for the card below md, 71 px from md up.
// All cells are single-line (truncate), so the height does not depend on the data.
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
