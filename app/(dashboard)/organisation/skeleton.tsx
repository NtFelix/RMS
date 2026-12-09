import { Skeleton } from "@/components/ui/skeleton"
import { SHELL_BAR_CLASS } from "@/components/dashboard/dashboard-layout-classes"
import { ShellTopBarSkeleton } from "@/components/dashboard/shell/page-skeleton"
import { RailSection, SecondaryRail } from "@/components/dashboard/shell"
import { AUDIT_LOG_TABLE_GRID_TEMPLATE, AUDIT_LOG_TABLE_MIN_WIDTH } from "@/components/organisation/audit-log-table-columns"

const AUDIT_SKELETON_ROWS = 12

// One RailStat row: the same padding and line height as the real row (py-2.5 around a 20 px line). A fixed h-10
// would include the divider line of divide-y and make each row 1 px shorter than the real one.
function RailStatSkeleton() {
  return (
    <div className="flex items-center gap-2 px-3 py-2.5">
      <div className="flex h-5 min-w-0 flex-1 items-center">
        <Skeleton className="h-3 w-full" />
      </div>
      <Skeleton className="h-4 w-8" />
    </div>
  )
}

// Top bar and detail pane of the member and policy tabs (nothing selected yet: dashed empty-state card). Also the
// fallback while the chunk of the policy tab loads.
export function OrganisationDetailPaneSkeleton({ label = "Organisation wird geladen" }: { label?: string }) {
  return (
    <div className="flex min-h-full flex-col" role="status" aria-busy="true" aria-label={label}>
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
  )
}

// Fallback while the chunk of the audit log tab loads: top bar and table with the column grid and row height of the
// real table (AUDIT_LOG_TABLE_*), in the same scroll wrapper, so the table does not jump when the tab replaces it.
export function OrganisationAuditLogSkeleton() {
  const grid = { gridTemplateColumns: AUDIT_LOG_TABLE_GRID_TEMPLATE }
  return (
    <div className="flex min-h-full flex-col" role="status" aria-busy="true" aria-label="Audit-Log wird geladen">
      <ShellTopBarSkeleton />
      <div className="flex flex-col gap-4 p-4 sm:p-6" aria-hidden="true">
        <div className="-mx-4 overflow-x-auto sm:mx-0">
          <div className="flex flex-col" style={{ minWidth: AUDIT_LOG_TABLE_MIN_WIDTH }}>
            <div className="grid h-10 items-center border-b border-foreground/15 md:h-12" style={grid}>
              <div className="pl-4"><Skeleton className="size-4 rounded" /></div>
              <div className="px-3"><Skeleton className="h-3.5 w-16" /></div>
              <div className="px-3"><Skeleton className="h-3.5 w-20" /></div>
              <div className="px-3"><Skeleton className="h-3.5 w-12" /></div>
              <div className="px-3"><Skeleton className="h-3.5 w-24" /></div>
              <div />
            </div>
            {Array.from({ length: AUDIT_SKELETON_ROWS }).map((_, i) => (
              <div key={i} className="grid h-12 items-center border-b" style={grid}>
                <div className="pl-4"><Skeleton className="size-4 rounded" /></div>
                <div className="px-3"><Skeleton className="h-3.5 w-28" /></div>
                <div className="px-3"><Skeleton className="h-3.5 w-20" /></div>
                <div className="px-3"><Skeleton className="h-4 w-16" /></div>
                <div className="px-3"><Skeleton className="h-3.5 w-36" /></div>
                <div />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

// Loading state of loading.tsx: same rail sections, top bar and content area as client-wrapper.tsx (member view, the
// default tab). The main area is a detail pane, not a table, so ShellPageSkeleton with its table rows does not fit.
// Which tab a link opens (?tab=) is not known to loading.tsx: the audit log tab brings its own fallback.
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
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="flex h-8 items-center px-2">
              <Skeleton className="h-3.5 w-3/4" />
            </div>
          ))}
        </RailSection>
        <RailSection label="Kennzahlen">
          <div className="mx-1 divide-y divide-border-subtle overflow-hidden rounded-lg border border-border-subtle bg-surface-container" aria-hidden="true">
            {Array.from({ length: 4 }).map((_, i) => (
              <RailStatSkeleton key={i} />
            ))}
          </div>
        </RailSection>
      </SecondaryRail>

      <OrganisationDetailPaneSkeleton />
    </>
  )
}
