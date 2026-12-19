import { Skeleton } from "@/components/ui/skeleton"
import { SHELL_BAR_CLASS } from "@/components/dashboard/dashboard-layout-classes"
import { RailSection, SecondaryRail } from "@/components/dashboard/shell/secondary-rail"
import {
  AGENT_CARD_PLACEHOLDER_CLASS,
  AGENT_GRID_CLASS,
  AGENT_RAIL_LIST_CLASS,
  AGENT_RESULTS_GRID_CLASS,
} from "@/components/agent-builder/agent-layout-classes"

// Loading states of /agenten and /agenten/results (loading.tsx of both routes). The pages await authentication and a
// feature-flag check first, so without these files they inherit the dashboard home skeleton. They are built like
// ShellPageSkeleton (own rail, same bar geometry), but the body is the card grid / the run list instead of table rows.

function RailItems({ label, items, scrollList = false }: { label: string; items: number; scrollList?: boolean }) {
  const rows = Array.from({ length: items }).map((_, i) => (
    <div key={i} className="flex h-8 items-center px-2">
      <Skeleton className="h-3.5 w-3/4" />
    </div>
  ))
  return <RailSection label={label}>{scrollList ? <div className={AGENT_RAIL_LIST_CLASS}>{rows}</div> : rows}</RailSection>
}

function SkeletonBar({ withSearch }: { withSearch: boolean }) {
  return (
    <div className={SHELL_BAR_CLASS} aria-hidden="true">
      <Skeleton className="h-4 w-32" />
      <div className="ml-auto flex items-center gap-2">
        <div className="flex items-center gap-0.5">
          <Skeleton className="size-8 rounded-full" />
          {withSearch && <Skeleton className="size-8 rounded-full" />}
        </div>
        {withSearch && <Skeleton className="h-8 w-8 rounded-full sm:w-32" />}
      </div>
    </div>
  )
}

// Suspense fallback of the agents overview, same rail sections, bar and card grid as agents-page-client.tsx.
export function AgentenSkeleton() {
  return (
    <>
      <SecondaryRail title="KI-Agenten">
        <RailItems label="Ansichten" items={2} />
        <RailItems label="Status" items={4} />
      </SecondaryRail>

      <div className="flex min-h-full flex-col" role="status" aria-busy="true" aria-label="Agenten werden geladen">
        <SkeletonBar withSearch />
        <div className="p-4 sm:p-6" aria-hidden="true">
          <div className={AGENT_GRID_CLASS}>
            {[1, 2, 3].map((i) => (
              <div key={i} className={AGENT_CARD_PLACEHOLDER_CLASS} />
            ))}
          </div>
        </div>
      </div>
    </>
  )
}

// Loading state of the results view: rail with the agent and status filter, run list and detail area.
export function AgentErgebnisseSkeleton() {
  return (
    <>
      <SecondaryRail title="KI-Agenten">
        <RailItems label="Ansichten" items={2} />
        {/* Same list box as the real rail: floor of four rows (all agents + three), so "Status" stays put */}
        <RailItems label="Agent" items={4} scrollList />
        <RailItems label="Status" items={6} />
      </SecondaryRail>

      <div className="flex min-h-full flex-col" role="status" aria-busy="true" aria-label="Ergebnisse werden geladen">
        <SkeletonBar withSearch={false} />
        <div className={`${AGENT_RESULTS_GRID_CLASS} p-4 sm:p-6`} aria-hidden="true">
          <div className="space-y-2 xl:col-span-4">
            <Skeleton className="mb-4 h-5 w-40" />
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-16 animate-pulse rounded-lg border bg-muted/30" />
            ))}
          </div>
          <div className="h-64 animate-pulse rounded-lg border bg-muted/20 xl:col-span-8" />
        </div>
      </div>
    </>
  )
}
