import { Skeleton } from "@/components/ui/skeleton";

/** Platzhalter des Inhalts von Haus- und Wohnungsansicht. Rail und Top-Bar stehen im Layout (objekte). */
export function HausDetailSkeleton() {
  return (
    <div role="status" aria-label="Haus wird geladen" className="flex flex-col">
      <div className="flex flex-col gap-4 p-4 sm:p-6" aria-hidden="true">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Skeleton className="h-[212px] rounded-[40px]" />
          <Skeleton className="hidden h-[212px] rounded-[40px] md:block" />
        </div>
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
          <Skeleton className="h-[236px] rounded-[40px] xl:col-span-2" />
          <Skeleton className="h-[236px] rounded-[40px]" />
        </div>
        <Skeleton className="h-64 rounded-[40px]" />
      </div>
    </div>
  );
}
