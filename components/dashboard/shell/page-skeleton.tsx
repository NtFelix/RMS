import type * as React from "react"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"
import { RAIL_STAT_STACKED_CLASS, SHELL_BAR_CLASS } from "@/components/dashboard/dashboard-layout-classes"
import { RailSection, SecondaryRail } from "./secondary-rail"

// Loading state of a page in the new layout (loading.tsx and the page's Suspense fallback). It renders its own
// SecondaryRail, so the rail column is already there while the data loads: when the real page replaces the skeleton,
// the rail unregisters and registers in the same commit and the main area does not jump by the rail width. Geometry
// (bar height, paddings, row heights) follows the real PageTopBar and tables.

// stacked: the stats of the section use RailStat layout="stacked" (title line above the value line)
type RailSectionSkeleton = { label: string; items?: number; stats?: number; stacked?: boolean }

/** Placeholder of PageTopBar (title, tool buttons, primary action); also shown by the shell skeleton on rail routes. */
export function ShellTopBarSkeleton() {
  return (
    <div className={SHELL_BAR_CLASS} aria-hidden="true">
      <Skeleton className="h-4 w-32" />
      <div className="ml-auto flex items-center gap-2">
        <div className="flex items-center gap-0.5">
          <Skeleton className="size-8 rounded-full" />
          <Skeleton className="size-8 rounded-full" />
          <Skeleton className="size-8 rounded-full" />
        </div>
        <Skeleton className="h-8 w-8 rounded-full max-sm:size-10 sm:w-28" />
      </div>
    </div>
  )
}

// One RailStat row: the same padding and line height as the real row (py-2.5 around a 20 px line). A fixed h-10
// would include the divider line of divide-y and make each row 1 px shorter than the real one.
function RailStatSkeleton({ stacked = false }: { stacked?: boolean }) {
  // RailStat layout="stacked": title line (16 px), value line (24 px)
  if (stacked) {
    return (
      <div className={RAIL_STAT_STACKED_CLASS}>
        <div className="flex h-4 items-center">
          <Skeleton className="h-3 w-2/3" />
        </div>
        <div className="flex h-6 items-center">
          <Skeleton className="h-4 w-24" />
        </div>
      </div>
    )
  }
  return (
    <div className="flex items-center gap-2 px-3 py-2.5">
      <div className="flex h-5 min-w-0 flex-1 items-center">
        <Skeleton className="h-3 w-full" />
      </div>
      <Skeleton className="h-4 w-8" />
    </div>
  )
}

export function ShellPageSkeleton({
  label,
  title,
  summary,
  rail,
  rowClassName = "h-[65px]",
  avatar = false,
  rows = 8,
  table,
  contentOnly = false,
}: {
  /** Accessible name of the loading state, e.g. "Häuser werden geladen". */
  label: string
  /** Title of the secondary rail, the same as on the loaded page. */
  title: string
  /** The page has a stats card (with an optional RailMeter as last row) right under the head of the rail. */
  summary?: { label: string; stats: number; meter?: boolean }
  rail?: RailSectionSkeleton[]
  /** Height of a table row of the loaded page. */
  rowClassName?: string
  avatar?: boolean
  rows?: number
  /** Eigene Tabellen-Platzhalter (Kopfzeile und Zeilen) statt der generischen, für Tabellen mit festem Spaltenraster. */
  table?: React.ReactNode
  /** Only the content (table): rail and top bar belong to a layout that stays while the page loads. */
  contentOnly?: boolean
}) {
  return (
    <>
      {!contentOnly && <SecondaryRail title={title}>
        {summary && (
          <RailSection label={summary.label}>
            <div className="mx-1 divide-y divide-border-subtle overflow-hidden rounded-lg border border-border-subtle bg-surface-container" aria-hidden="true">
              {Array.from({ length: summary.stats }).map((_, i) => (
                <RailStatSkeleton key={i} />
              ))}
              {summary.meter && (
                <div className="flex flex-col gap-1.5 px-3 py-2">
                  <div className="flex h-4 items-center justify-between">
                    <Skeleton className="h-3 w-16" />
                    <Skeleton className="h-3 w-8" />
                  </div>
                  <Skeleton className="h-1.5 w-full rounded-full" />
                </div>
              )}
            </div>
          </RailSection>
        )}
        {(rail ?? []).map((section) => (
          <RailSection key={section.label} label={section.label}>
            {section.stats ? (
              <div className="mx-1 divide-y divide-border-subtle overflow-hidden rounded-lg border border-border-subtle">
                {Array.from({ length: section.stats }).map((_, i) => (
                  <RailStatSkeleton key={i} stacked={section.stacked} />
                ))}
              </div>
            ) : (
              Array.from({ length: section.items ?? 0 }).map((_, i) => (
                <div key={i} className="flex h-8 items-center px-2">
                  <Skeleton className="h-3.5 w-3/4" />
                </div>
              ))
            )}
          </RailSection>
        ))}
      </SecondaryRail>}

      <div className={cn("flex flex-col", contentOnly ? "flex-1" : "min-h-full")} role="status" aria-busy="true" aria-label={label}>
        {!contentOnly && <ShellTopBarSkeleton />}
        <div className="flex flex-col p-4 sm:p-6" aria-hidden="true">
          {table ?? (
          /* Like the real tables (overflow wrapper with -mx-4 sm:mx-0): rows reach the edge of main on phones */
          <div className="-mx-4 flex flex-col sm:mx-0">
            <div className="flex h-10 items-center gap-4 border-b border-foreground/15 md:h-12">
              <Skeleton className="size-4 rounded" />
              <Skeleton className="h-3.5 w-24" />
              <Skeleton className="hidden h-3.5 w-16 sm:block" />
              <Skeleton className="hidden h-3.5 w-16 md:block" />
              <Skeleton className="ml-auto h-3.5 w-16" />
            </div>
            {Array.from({ length: rows }).map((_, i) => (
              <div key={i} className={cn("flex items-center gap-4 border-b", rowClassName)}>
                <Skeleton className="size-4 rounded" />
                {avatar && <Skeleton className="size-9 rounded-full" />}
                <Skeleton className="h-4 w-40" />
                <Skeleton className="hidden h-4 w-24 sm:block" />
                <Skeleton className="hidden h-4 w-20 md:block" />
                <Skeleton className="ml-auto size-8 rounded-full" />
              </div>
            ))}
          </div>
          )}
        </div>
      </div>
    </>
  )
}
