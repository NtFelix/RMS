import { Skeleton } from "@/components/ui/skeleton"
import { RailSection, SecondaryRail } from "@/components/dashboard/shell"
import { SHELL_BAR_CLASS } from "@/components/dashboard/dashboard-layout-classes"
import { FileGridSkeleton } from "@/components/cloud-storage/storage-loading-states"
import { STORAGE_HINT_CLASS } from "@/components/cloud-storage/storage-rail-classes"

// Suspense fallback of page.tsx and [...slug]/page.tsx and loading.tsx: same rail sections, top bar and card grid as
// components/cloud-storage/cloud-storage.tsx. The file browser shows cards instead of table rows, so it has its own
// body instead of ShellPageSkeleton; rail and bar follow the same geometry, so loading does not shift anything.
export function DateienSkeleton() {
  return (
    <>
      <SecondaryRail title="Dokumente">
        <RailSection label="Speicher">
          {/* Like RailStats with three RailStat rows: storage with hint (70 px), then two single-line rows (20 px
              line in py-2.5 each); a fixed h-10 would lose the 1 px divider of divide-y */}
          <div className="mx-1 divide-y divide-border-subtle overflow-hidden rounded-lg border border-border-subtle bg-surface-container" aria-hidden="true">
            <div className="flex flex-col gap-0.5 px-3 py-2.5">
              <div className="flex h-5 items-center gap-2">
                <Skeleton className="h-3 flex-1" />
                <Skeleton className="h-4 w-16" />
              </div>
              <div className={STORAGE_HINT_CLASS}>
                <Skeleton className="h-1.5 w-full rounded-full" />
                <Skeleton className="h-4 w-24" />
              </div>
            </div>
            {Array.from({ length: 2 }).map((_, i) => (
              <div key={i} className="flex items-center gap-2 px-3 py-2.5">
                <div className="flex h-5 min-w-0 flex-1 items-center">
                  <Skeleton className="h-3 w-full" />
                </div>
                <Skeleton className="h-4 w-8" />
              </div>
            ))}
          </div>
        </RailSection>
        <RailSection label="Kategorien">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="flex h-8 items-center px-2">
              <Skeleton className="h-3.5 w-3/4" />
            </div>
          ))}
        </RailSection>
        <RailSection label="Ordner">
          {/* Same as the loading state of FileTreeView (px-1 like the tree in the rail) */}
          <div className="flex flex-col gap-2 px-1">
            <div className="flex items-center gap-1">
              <Skeleton className="h-8 min-w-0 flex-1 rounded-full" />
              <Skeleton className="size-8 shrink-0 rounded-full" />
              <Skeleton className="size-8 shrink-0 rounded-full" />
            </div>
            <div className="flex flex-col gap-0.5">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="flex h-8 items-center px-2">
                  <Skeleton className="h-3.5 w-2/3" />
                </div>
              ))}
            </div>
          </div>
        </RailSection>
      </SecondaryRail>

      <div className="flex min-h-full flex-col" role="status" aria-busy="true" aria-label="Dokumente werden geladen">
        <div className={SHELL_BAR_CLASS} aria-hidden="true">
          <Skeleton className="h-4 w-32" />
          <div className="ml-auto flex items-center gap-2">
            <div className="flex items-center gap-0.5">
              <Skeleton className="size-8 rounded-full" />
              <Skeleton className="size-8 rounded-full" />
              <Skeleton className="size-8 rounded-full" />
              <Skeleton className="size-8 rounded-full" />
            </div>
            <Skeleton className="h-8 w-8 rounded-full sm:w-28" />
          </div>
        </div>
        <div className="p-4 sm:p-6" aria-hidden="true">
          <FileGridSkeleton count={12} />
        </div>
      </div>
    </>
  )
}
