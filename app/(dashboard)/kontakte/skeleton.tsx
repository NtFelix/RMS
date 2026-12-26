import { ShellPageSkeleton } from "@/components/dashboard/shell/page-skeleton";
import { Skeleton } from "@/components/ui/skeleton";
import {
  KONTAKT_ANREDE_SKELETON_CLASS,
  KONTAKT_TABLE_GRID_CLASS,
  KONTAKT_TABLE_MIN_WIDTH,
  kontaktTableGridStyle,
} from "@/components/kontakte/kontakte-table-columns";

const SKELETON_ROWS = 8;

// Platzhalter der Kontakte-Tabelle: dasselbe Spaltenraster (kontaktTableGridStyle) und dieselbe Mindestbreite wie die
// echte Tabelle (table-fixed), im selben Scroll-Wrapper. Kopfzeile und Zeilen sind so bei jeder Breite deckungsgleich
// mit der fertigen Seite, auch dort, wo die Tabelle horizontal scrollt.
function KontakteTableSkeleton({ mitAktionen }: { mitAktionen: boolean }) {
  const grid = kontaktTableGridStyle(mitAktionen);
  return (
    <div className="-mx-4 overflow-x-auto sm:mx-0">
      <div className="flex flex-col max-md:!min-w-0" style={{ minWidth: KONTAKT_TABLE_MIN_WIDTH }}>
        <div className={`grid h-10 items-center border-b border-foreground/15 md:h-12 max-md:!flex max-md:px-1 max-md:[&>div:nth-child(n+2)]:hidden ${KONTAKT_TABLE_GRID_CLASS}`} style={grid}>
          <div className="px-3"><Skeleton className="h-3.5 w-14" /></div>
          <div className={`px-3 ${KONTAKT_ANREDE_SKELETON_CLASS}`}><Skeleton className="h-3.5 w-14" /></div>
          <div className="px-3"><Skeleton className="h-3.5 w-16" /></div>
          <div className="px-3"><Skeleton className="h-3.5 w-14" /></div>
          <div className="px-3"><Skeleton className="h-3.5 w-8" /></div>
          <div className="px-3"><Skeleton className="h-3.5 w-14" /></div>
          {mitAktionen && <div className="flex justify-end px-3"><Skeleton className="h-3.5 w-14" /></div>}
        </div>
        {Array.from({ length: SKELETON_ROWS }).map((_, i) => (
          <div key={i} className={`grid h-[65px] items-center border-b max-md:!flex max-md:px-1 max-md:[&>div:nth-child(n+2):not(:nth-child(7))]:hidden max-md:[&>div:first-child]:flex-1 ${KONTAKT_TABLE_GRID_CLASS}`} style={grid}>
            <div className="px-3"><Skeleton className="h-4 w-4/5" /></div>
            <div className={`px-3 ${KONTAKT_ANREDE_SKELETON_CLASS}`}><Skeleton className="h-4 w-4/5" /></div>
            <div className="px-3"><Skeleton className="h-4 w-3/4" /></div>
            <div className="px-3"><Skeleton className="h-4 w-4/5" /></div>
            <div className="px-3"><Skeleton className="h-4 w-3/4" /></div>
            <div className="px-3"><Skeleton className="h-5 w-16 rounded-full" /></div>
            {mitAktionen && (
              <div className="flex justify-end gap-1 pr-2">
                <Skeleton className="size-8 rounded-full" />
                <Skeleton className="size-8 rounded-full" />
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

// Suspense-Fallback und loading.tsx: gleiche Rail-Abschnitte, Top-Bar, Spaltenraster und Zeilenhöhe wie client-wrapper.tsx.
// Zeilenhöhe der Tabelle: 65 px (h-[65px] der Zeilen), alle Zellen einzeilig (truncate), also unabhängig von den Daten.
// Ob die Aktionen-Spalte da ist, hängt von den Rechten ab; vor dem Laden der Seite sind sie unbekannt, das Skeleton geht
// vom Regelfall aus (mitAktionen), die Seite selbst übergibt ihren Stand.
export function KontakteSkeleton({ mitAktionen = true }: { mitAktionen?: boolean }) {
  return (
    <ShellPageSkeleton
      label="Kontakte werden geladen"
      title="Kontakte"
      rail={[{ label: "Rollen", items: 4 }]}
      table={<KontakteTableSkeleton mitAktionen={mitAktionen} />}
    />
  );
}
