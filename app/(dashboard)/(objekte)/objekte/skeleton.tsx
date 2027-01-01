import { Skeleton } from "@/components/ui/skeleton";

const BLOCK_CLASS = "rounded-3xl border border-border-subtle bg-surface-outer p-2";

/** Platzhalter der Auswertung: dieselben Blöcke in etwa derselben Höhe. */
export function AuswertungSkeleton() {
  return (
    <div role="status" aria-busy="true" aria-label="Übersicht wird geladen" className="flex flex-col gap-4 p-4 sm:gap-5 sm:p-6">
      <div className={`${BLOCK_CLASS} @container`}>
        <div className="grid grid-cols-2 gap-2 @3xl:grid-cols-4">
          {["a", "b", "c", "d"].map((k) => <Skeleton key={k} className="h-25 rounded-2xl" />)}
        </div>
      </div>
      <div className="grid gap-4 sm:gap-5 xl:grid-cols-5">
        <div className={`${BLOCK_CLASS} xl:col-span-3`}><Skeleton className="h-60 rounded-2xl" /></div>
        <div className={`${BLOCK_CLASS} xl:col-span-2`}><Skeleton className="h-60 rounded-2xl" /></div>
      </div>
      <div className={BLOCK_CLASS}><Skeleton className="h-96 rounded-2xl" /></div>
    </div>
  );
}

/** Platzhalter der Karte: dieselbe Fläche wie das Portfolio, Inseln und Häuser wachsen erst mit den Daten. */
export function KarteSkeleton() {
  return (
    <div role="status" aria-busy="true" aria-label="Häuser werden geladen" className="flex flex-1 flex-col p-4 sm:p-6">
      <div aria-hidden="true" className="min-h-96 flex-1 rounded-[40px] bg-surface-outer motion-safe:animate-pulse" />
    </div>
  );
}
