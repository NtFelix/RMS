import { Skeleton } from "@/components/ui/skeleton"
import { RailSection } from "@/components/dashboard/shell"

// Rows a rail list reserves even when it holds fewer entries (RailNavItem is 32 px high, rows are 4 px apart). The
// Kennzahlen section sits below the list: without a reserve it would move whenever the number of entries differs
// from the placeholder. Longer lists grow beyond it (no inner scroll area).
export const ORGANISATION_RAIL_LIST_MIN_ROWS = 3

// 3 * 32 px rows + 2 * 4 px gaps = 104 px = 6.5rem (min-h-26 in the Tailwind spacing scale)
const RAIL_LIST_CLASS = "flex min-h-26 flex-col gap-1"

/** Entries of a list in the rail of the organisation page (members, policies). Real list and placeholder share it. */
export function OrganisationRailList({ children }: { children: React.ReactNode }) {
  return <div className={RAIL_LIST_CLASS}>{children}</div>
}

/** Placeholder of such a list: same section, same list container, one skeleton row per entry. */
export function OrganisationRailListSkeleton({
  label,
  rows = ORGANISATION_RAIL_LIST_MIN_ROWS,
}: {
  label: string
  rows?: number
}) {
  return (
    <RailSection label={label}>
      <OrganisationRailList>
        {Array.from({ length: Math.max(rows, ORGANISATION_RAIL_LIST_MIN_ROWS) }).map((_, i) => (
          <div key={i} className="flex h-8 items-center px-2">
            <Skeleton className="h-3.5 w-3/4" />
          </div>
        ))}
      </OrganisationRailList>
    </RailSection>
  )
}
