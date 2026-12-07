import { ShellPageSkeleton } from "@/components/dashboard/shell/page-skeleton"

// Suspense fallback of page.tsx and loading.tsx: same rail sections, top bar and row height as client-wrapper.tsx.
// Row height of the tenant table (measured with the seed data): 69 px on phones (avatar 36 px + py-4 + border), 71 px
// from md up (the action buttons make the row 2 px taller). All columns are single-line, so the height does not depend
// on the length of the data.
// The Bewerber entry (feature flag) is not known yet and joins the rail with the page.
export function MieterSkeleton() {
  return (
    <ShellPageSkeleton
      label="Mieter werden geladen"
      title="Mieter"
      rail={[
        { label: "Ansichten", items: 2 },
        { label: "Kennzahlen", stats: 3 },
        { label: "Filter", items: 3 },
      ]}
      rowClassName="h-[69px] md:h-[71px]"
      avatar
    />
  )
}
