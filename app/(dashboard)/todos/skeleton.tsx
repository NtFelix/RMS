import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { SHELL_BAR_CLASS } from "@/components/dashboard/dashboard-layout-classes";
import { RailSection, SecondaryRail } from "@/components/dashboard/shell";

// Suspense fallback / loading.tsx: gleiche Rail-Abschnitte, Top-Bar und Kalender-Geometrie wie client-wrapper.tsx.
// Der Hauptbereich ist ein Kalender statt einer Tabelle, daher nicht ShellPageSkeleton (dessen Body ist eine Tabelle).
const CALENDAR_ROWS = 5;

export function TodosSkeleton() {
  return (
    <>
      <SecondaryRail title="Aufgaben">
        <RailSection label="Kennzahlen">
          <div className="mx-1 divide-y divide-border-subtle overflow-hidden rounded-lg border border-border-subtle">
            {/* Zeilenhöhen wie RailStat gemessen: 41 px, die Erfüllungsquote mit Balken 52 px (Rahmenlinie inklusive) */}
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className={cn("flex items-center gap-2 px-3", i < 3 ? "h-[41px]" : "h-[52px]")}>
                <Skeleton className="h-3 flex-1" />
                <Skeleton className="h-4 w-8" />
              </div>
            ))}
          </div>
        </RailSection>
        <RailSection label="Status">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="flex h-8 items-center px-2">
              <Skeleton className="h-3.5 w-3/4" />
            </div>
          ))}
        </RailSection>
        <RailSection label="Aufgabenliste">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="flex h-8 items-center px-2">
              <Skeleton className="h-3.5 w-2/3" />
            </div>
          ))}
        </RailSection>
      </SecondaryRail>

      <div className="flex h-full min-h-[40rem] flex-col" role="status" aria-busy="true" aria-label="Aufgaben werden geladen">
        <div className={SHELL_BAR_CLASS} aria-hidden="true">
          <Skeleton className="h-4 w-32" />
          <div className="ml-auto flex items-center gap-2">
            <div className="flex items-center gap-0.5">
              <Skeleton className="size-8 rounded-full" />
              <Skeleton className="size-8 rounded-full" />
              <Skeleton className="size-8 rounded-full" />
            </div>
            <Skeleton className="h-8 w-8 rounded-full sm:w-32" />
          </div>
        </div>
        <div className="relative min-h-0 flex-1" aria-hidden="true">
          <div className="absolute inset-0 flex flex-col overflow-hidden p-4 sm:p-6">
            {/* Wie der Kalender-Kopf (task-calendar.tsx): ab sm eine Zeile, darunter gestapelt; Ansichtswahl 216 x 42 px */}
            <div className="mb-6 flex shrink-0 flex-col items-center justify-between gap-4 px-1 sm:flex-row max-md:mb-2 max-md:gap-2 max-md:px-0">
              <div className="flex h-10 w-full items-center justify-between gap-2 sm:w-auto sm:justify-start max-sm:gap-1">
                <Skeleton className="h-9 w-[66px] rounded-md max-md:h-10" />
                <Skeleton className="size-8 rounded-md max-md:size-10 max-[22.5rem]:size-9" />
                <Skeleton className="size-8 rounded-md max-md:size-10 max-[22.5rem]:size-9" />
                <Skeleton className="h-6 w-36 max-sm:w-28" />
              </div>
              <Skeleton className="h-[42px] w-[216px] rounded-full max-md:h-[50px] max-md:w-[240px]" />
            </div>
            <div className="mb-2 grid shrink-0 grid-cols-7 gap-1">
              {Array.from({ length: 7 }).map((_, i) => (
                <div key={i} className="flex h-9 items-center justify-center">
                  <Skeleton className="h-3.5 w-6" />
                </div>
              ))}
            </div>
            <div
              className="grid min-h-0 flex-1 grid-cols-7 gap-1"
              style={{ gridTemplateRows: `repeat(${CALENDAR_ROWS}, minmax(0, 1fr))` }}
            >
              {Array.from({ length: CALENDAR_ROWS * 7 }).map((_, i) => (
                <Skeleton key={i} className="h-full w-full rounded-lg" />
              ))}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
