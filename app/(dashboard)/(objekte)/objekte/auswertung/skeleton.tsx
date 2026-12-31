import { Skeleton } from "@/components/ui/skeleton";

const BLOCK_CLASS = "rounded-3xl border border-border-subtle bg-surface-outer p-2";

/** Platzhalter der Auswertung: dieselben Blöcke in etwa derselben Höhe. */
export function AuswertungSkeleton() {
  return (
    <div role="status" aria-busy="true" aria-label="Auswertung wird geladen" className="flex flex-col gap-4 p-4 sm:gap-5 sm:p-6">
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
