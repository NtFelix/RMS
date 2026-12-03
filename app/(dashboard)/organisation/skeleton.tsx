import { Skeleton } from "@/components/ui/skeleton"
import { SHELL_BAR_CLASS } from "@/components/dashboard/dashboard-layout-classes"
import { RailSection, SecondaryRail } from "@/components/dashboard/shell"

// Loading state of loading.tsx: same rail sections, top bar and content area as client-wrapper.tsx (member view, the
// default tab). The main area is a detail pane, not a table, so ShellPageSkeleton with its table rows does not fit.
export function OrganisationSkeleton() {
  return (
    <>
      <SecondaryRail title="Organisation">
        <RailSection label="Ansichten">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="flex h-8 items-center px-2">
              <Skeleton className="h-3.5 w-3/4" />
            </div>
          ))}
        </RailSection>
        <RailSection label="Mitarbeiter">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="flex h-8 items-center px-2">
              <Skeleton className="h-3.5 w-3/4" />
            </div>
          ))}
        </RailSection>
        <RailSection label="Kennzahlen">
          <div className="mx-1 divide-y divide-border-subtle overflow-hidden rounded-lg border border-border-subtle">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="flex h-10 items-center gap-2 px-3">
                <Skeleton className="h-3 flex-1" />
                <Skeleton className="h-4 w-8" />
              </div>
            ))}
          </div>
        </RailSection>
      </SecondaryRail>

      <div className="flex min-h-full flex-col" role="status" aria-busy="true" aria-label="Organisation wird geladen">
        <div className={SHELL_BAR_CLASS} aria-hidden="true">
          <Skeleton className="h-4 w-40" />
          <div className="ml-auto flex items-center gap-2">
            <Skeleton className="size-8 rounded-full" />
            <Skeleton className="h-8 w-8 rounded-full sm:w-24" />
          </div>
        </div>
        <div className="flex flex-1 flex-col p-4 sm:p-6" aria-hidden="true">
          <div className="flex flex-1 flex-col items-center justify-center gap-4 rounded-[2rem] border border-dashed border-zinc-200 p-12 dark:border-zinc-800">
            <Skeleton className="size-16 rounded-full" />
            <Skeleton className="h-5 w-48" />
            <Skeleton className="h-4 w-64 max-w-full" />
          </div>
        </div>
      </div>
    </>
  )
}
