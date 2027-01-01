"use client";

import { Suspense } from "react";
import { RailMeter, RailSection } from "@/components/dashboard/shell";
import { Gebaeude } from "@/components/houses/gebaeude/gebaeude";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import type { ObjekteUebersicht } from "@/lib/server/objekte-uebersicht";
import { bestandshaus } from "./bestandshaus";
import { useObjekteDaten } from "./objekte-rahmen";

const zahlFormat = new Intl.NumberFormat("de-DE");
const euroFormat = new Intl.NumberFormat("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const KARTE_CLASS = "rounded-lg bg-surface-container";

function Haus() {
  return <Gebaeude plan={bestandshaus(useObjekteDaten())} detail="klein" />;
}

/** Zahl aus den Serverdaten; bis sie da ist ein Platzhalter in Zeilenhöhe (Beschriftungen stehen sofort). */
function Kennzahl({ wert }: { wert: (daten: ObjekteUebersicht) => string }) {
  return (
    <Suspense fallback={<Skeleton className="inline-block h-4 w-8 align-middle" />}>
      <KennzahlWert wert={wert} />
    </Suspense>
  );
}

function KennzahlWert({ wert }: { wert: (daten: ObjekteUebersicht) => string }) {
  const daten = useObjekteDaten();
  return <>{daten.verfuegbar ? wert(daten) : "–"}</>;
}

/** Wort nach der Zahl; die Mehrzahl steht sofort und wird nur bei genau einem Haus zur Einzahl. */
function Wort({ einzahl, mehrzahl, anzahl }: { einzahl: string; mehrzahl: string; anzahl: (daten: ObjekteUebersicht) => number }) {
  return (
    <Suspense fallback={mehrzahl}>
      <WortGeladen einzahl={einzahl} mehrzahl={mehrzahl} anzahl={anzahl} />
    </Suspense>
  );
}

function WortGeladen({ einzahl, mehrzahl, anzahl }: { einzahl: string; mehrzahl: string; anzahl: (daten: ObjekteUebersicht) => number }) {
  const daten = useObjekteDaten();
  return <>{daten.verfuegbar && anzahl(daten) === 1 ? einzahl : mehrzahl}</>;
}

function Belegung() {
  const { verfuegbar, wohnungen, freieWohnungen } = useObjekteDaten();
  const bekannt = verfuegbar && wohnungen > 0;
  return (
    <RailMeter
      embedded
      className={KARTE_CLASS}
      label="Belegung"
      value={bekannt ? (wohnungen - freieWohnungen) / wohnungen : 0}
      valueLabel={bekannt ? undefined : "–"}
    />
  );
}

function FreieWohnungen() {
  const { verfuegbar, freieWohnungen } = useObjekteDaten();
  if (!verfuegbar) return <>–</>;
  return (
    <span className={cn(freieWohnungen > 0 && "text-amber-700 dark:text-amber-400")}>{zahlFormat.format(freieWohnungen)}</span>
  );
}

function Karte({ label, className, children }: { label: React.ReactNode; className?: string; children: React.ReactNode }) {
  return (
    <div className={cn(KARTE_CLASS, "flex min-w-0 flex-col px-3 py-2", className)}>
      <span className="truncate text-base font-semibold tabular-nums leading-6">{children}</span>
      <span className="truncate text-xs text-muted-foreground">{label}</span>
    </div>
  );
}

/**
 * Kennzahlen des Bestands als Karten in einem silbernen Container mit gezeichnetem Haus, wie der Kopf der Hausansicht.
 * `mitHaus={false}` klappt die Zeichnung weg, z. B. wo dasselbe Motiv schon groß im Inhalt steht.
 */
export function ObjekteKennzahlen({ mitHaus = true }: { mitHaus?: boolean }) {
  return (
    <RailSection label="Kennzahlen">
      <div data-testid="objekte-kennzahlen" className="mx-1 overflow-hidden rounded-2xl border border-border-subtle bg-surface-outer p-[7px]">
        <div
          className={cn(
            "relative transition-[height] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none",
            mitHaus ? "h-24" : "h-13",
          )}
        >
          <div className="relative z-10 flex flex-col px-2 pt-1.5">
            <span className="text-base font-semibold tabular-nums leading-5">
              <Kennzahl wert={(d) => zahlFormat.format(d.haeuser)} />{" "}
              <Wort einzahl="Haus" mehrzahl="Häuser" anzahl={(d) => d.haeuser} />
            </span>
            <span className="text-xs tabular-nums text-muted-foreground">
              <Kennzahl wert={(d) => zahlFormat.format(d.wohnungen)} />{" "}
              <Wort einzahl="Wohnung" mehrzahl="Wohnungen" anzahl={(d) => d.wohnungen} />
            </span>
          </div>
          <div
            aria-hidden="true"
            data-testid="uebersicht-haus"
            className={cn(
              "pointer-events-none absolute top-1 -right-1 size-22 transition-opacity duration-200 motion-reduce:transition-none [&_.gebaeude-rauch]:hidden",
              !mitHaus && "opacity-0",
            )}
          >
            <Suspense fallback={null}>
              <Haus />
            </Suspense>
          </div>
        </div>
        <div className="relative flex flex-col gap-1.5">
          <Suspense
            fallback={
              <div className={cn(KARTE_CLASS, "flex flex-col gap-1.5 px-3 py-2")}>
                <div className="flex h-4 items-center justify-between text-xs text-muted-foreground">
                  Belegung
                  <Skeleton className="h-3 w-8" />
                </div>
                <Skeleton className="h-1.5 rounded-full" />
              </div>
            }
          >
            <Belegung />
          </Suspense>
          <div className="grid grid-cols-[2fr_3fr] gap-1.5">
            <Karte label={<><span aria-hidden="true">frei</span><span className="sr-only">freie Wohnungen</span></>}>
              <Suspense fallback={<Skeleton className="inline-block h-4 w-8 align-middle" />}>
                <FreieWohnungen />
              </Suspense>
            </Karte>
            <Karte label="Ø Miete pro m²">
              <Kennzahl wert={(d) => (d.mieteProQm > 0 ? `${euroFormat.format(d.mieteProQm)} €` : "–")} />
            </Karte>
          </div>
        </div>
      </div>
    </RailSection>
  );
}
