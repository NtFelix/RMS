import { Skeleton } from "@/components/ui/skeleton"
import { SHELL_BAR_CLASS } from "@/components/dashboard/dashboard-layout-classes"
import { RailSection, SecondaryRail } from "@/components/dashboard/shell/secondary-rail"
import { WIDGET_CLASS, WIDGET_GRID_CLASS, WIDGET_IDS, WIDGET_TALL_CLASS } from "./widget-grid"

const STAT_IDS = ["mieteinnahmen", "betriebskosten"] as const
const SHORTCUT_IDS = ["haeuser", "wohnungen", "mieter", "aufgaben", "finanzen", "betriebskosten"] as const

// Suspense-Fallback von page.tsx und loading.tsx: gleiche Rail-Abschnitte, Top-Bar und Widget-Raster wie dashboard-view.tsx.
// Eigenes Skeleton statt ShellPageSkeleton, weil der Hauptbereich keine Tabelle, sondern ein Widget-Raster ist.
export function DashboardSkeleton() {
  return (
    <>
      <SecondaryRail title="Dashboard">
        <RailSection label="Kennzahlen">
          <div className="mx-1 divide-y divide-border-subtle overflow-hidden rounded-lg border border-border-subtle bg-surface-outer/40">
            {STAT_IDS.map((id) => (
              // Wie RailStat mit Hint (gap-0.5): Zeile mit Label und Wert (20 px), darunter die Hint-Zeile in text-xs-Höhe (16 px)
              <div key={id} className="flex flex-col gap-0.5 px-3 py-2.5">
                <div className="flex h-5 items-center gap-2">
                  <Skeleton className="h-3 flex-1" />
                  <Skeleton className="h-4 w-14" />
                </div>
                <div className="flex h-4 items-center">
                  <Skeleton className="h-3 w-2/3" />
                </div>
              </div>
            ))}
          </div>
        </RailSection>
        <RailSection label="Schnellzugriff">
          {SHORTCUT_IDS.map((id) => (
            <div key={id} className="flex h-8 items-center px-2">
              <Skeleton className="h-3.5 w-3/4" />
            </div>
          ))}
        </RailSection>
      </SecondaryRail>

      <div className="flex min-h-full flex-col" role="status" aria-busy="true" aria-label="Dashboard wird geladen">
        <div className={SHELL_BAR_CLASS} aria-hidden="true">
          <Skeleton className="h-4 w-24" />
        </div>
        <div className={WIDGET_GRID_CLASS} aria-hidden="true">
          {WIDGET_IDS.map((id) => (
            <div key={id} className={id === "mietzahlungen" ? WIDGET_TALL_CLASS : WIDGET_CLASS}>
              <Skeleton className="size-full rounded-[2rem]" />
            </div>
          ))}
        </div>
      </div>
    </>
  )
}
