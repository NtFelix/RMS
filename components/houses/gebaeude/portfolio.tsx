"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, SearchX } from "lucide-react";
import { ViewTransition } from "@/components/common/view-transition";
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card";
import { qm } from "@/components/houses/detail/format";
import { hausPfad } from "@/components/houses/detail/use-haus-detail-aktionen";
import { cn } from "@/lib/utils";
import { BodenRaster } from "./boden-raster";
import { Formen } from "./formen";
import { Gebaeude } from "./gebaeude";
import { HausInfokarte } from "./infokarte";
import { planeInsel, verteileAufInseln, type Insel, type InselHaus, type PortfolioHaus } from "./insel";
import { HAUS_WANDERT, HAUS_WANDERT_KLASSE } from "./uebergang";
import type { Rahmen } from "./zeichner";

/** Pixel je Zeichnungseinheit. Alle Inseln teilen einen Maßstab: ein großes Haus ist überall größer als ein kleines. */
const massstab = (haeuser: number) => (haeuser <= 4 ? 1.5 : haeuser <= 9 ? 1.3 : 1.12);

/**
 * Ab hier zeichnet der Browser Inseln erst, wenn sie in Sicht kommen. Darunter nicht: eine so aufgeschobene Insel ist
 * im ersten Bild noch leer, und das Haus hätte beim Zurückwandern kein Ziel.
 */
const VIELE_HAEUSER = 30;

/** Erst beim Verweilen: beim Überfahren der Karte sollen nicht ständig Karten aufgehen. */
const VERWEILEN_MS = 600;

const belegtVon = (haus: PortfolioHaus) => haus.belegung.filter(Boolean).length;

const anteil = (innen: Rahmen, aussen: Rahmen): React.CSSProperties => ({
  left: `${((innen.x - aussen.x) / aussen.w) * 100}%`,
  top: `${((innen.y - aussen.y) / aussen.h) * 100}%`,
  width: `${(innen.w / aussen.w) * 100}%`,
  height: `${(innen.h / aussen.h) * 100}%`,
});

function belegungText(haus: PortfolioHaus) {
  const gesamt = haus.belegung.length;
  return gesamt === 0 ? "Keine Wohnungen" : `${belegtVon(haus)} von ${gesamt} belegt`;
}

/** Umschließt ein Haus der Insel, z. B. mit seinem Kontextmenü; der Link muss dabei das einzige Kind bleiben. */
export type HausHuelle = (haus: PortfolioHaus, link: React.ReactElement) => React.ReactNode;

function HausAufInsel({
  eintrag,
  insel,
  platz,
  waechst,
  hausHuelle,
}: {
  eintrag: InselHaus;
  insel: Insel;
  platz: number;
  waechst: boolean;
  hausHuelle?: HausHuelle;
}) {
  const { haus, plan, rahmen, spitze } = eintrag;
  const linkRef = useRef<HTMLAnchorElement>(null);
  const [infoOffen, setInfoOffen] = useState(false);
  const infoId = useId();
  const menueOffen = () => linkRef.current?.dataset.state === "open";
  const link = (
    <Link
      ref={linkRef}
      href={hausPfad(haus.id)}
      transitionTypes={HAUS_WANDERT}
      aria-label={`${haus.name}, ${belegungText(haus)}`}
      aria-describedby={infoOffen ? infoId : undefined}
      // Langes Tippen öffnet das Kontextmenü; das Loslassen danach ist noch ein Klick und würde ins Haus führen
      onClick={(e) => {
        if (menueOffen()) e.preventDefault();
        setInfoOffen(false);
      }}
      // Nicht bei jedem Fokus: nach dem Schließen des Menüs kehrt er hierher zurück, und die Karte bliebe stehen
      onKeyUp={(e) => {
        if (e.key === "Tab") setInfoOffen(true);
      }}
      onBlur={() => setInfoOffen(false)}
      className="insel-link group/haus pointer-events-none absolute outline-none"
      style={anteil(rahmen, insel.rahmen)}
    >
      {/* Eigenes Element statt des Links: data-state des Links gehört dem Kontextmenü */}
      <HoverCardTrigger asChild>
        <div className="size-full" onContextMenu={() => setInfoOffen(false)}>
          <ViewTransition name={`haus-${haus.id}`} share={HAUS_WANDERT_KLASSE} default="none">
            <div className="insel-haus size-full">
              <div className={cn("size-full", waechst && "insel-bau")} style={{ "--platz": platz } as React.CSSProperties}>
                <Gebaeude plan={plan} detail="klein" className="[&_path]:pointer-events-auto" />
              </div>
            </div>
          </ViewTransition>
          {/* Schild über dem Dach, auf schmalen Bildschirmen steht stattdessen die Liste unter der Insel */}
          <span
            aria-hidden="true"
            className="pointer-events-auto absolute z-10 hidden max-w-52 -translate-x-1/2 -translate-y-[calc(100%+6px)] items-center gap-1.5 rounded-full border border-border-subtle bg-surface-container px-2.5 py-1 text-xs font-medium shadow-sm transition-colors group-focus-visible/haus:ring-2 group-focus-visible/haus:ring-ring group-hover/haus:bg-foreground group-hover/haus:text-background group-data-[state=open]/haus:bg-foreground group-data-[state=open]/haus:text-background sm:flex"
            style={{
              left: `${((spitze.x - rahmen.x) / rahmen.w) * 100}%`,
              top: `${((spitze.y - rahmen.y) / rahmen.h) * 100}%`,
            }}
          >
            <span className="truncate">{haus.name}</span>
            <span className="shrink-0 tabular-nums opacity-60">
              {belegtVon(haus)}/{haus.belegung.length}
            </span>
          </span>
        </div>
      </HoverCardTrigger>
    </Link>
  );
  return (
    <li className="contents">
      <HoverCard open={infoOffen} onOpenChange={(offen) => setInfoOffen(offen && !menueOffen())} openDelay={VERWEILEN_MS} closeDelay={100}>
        {hausHuelle ? hausHuelle(haus, link) : link}
        {/* Unter dem Haus liegt nur die Straße; daneben stünde die Karte vor dem Nachbarhaus */}
        <HoverCardContent id={infoId} side="bottom" collisionPadding={12} className="haus-infokarte w-72 rounded-2xl bg-surface-outer p-0">
          <HausInfokarte haus={haus} />
        </HoverCardContent>
      </HoverCard>
    </li>
  );
}

function InselKarte({
  insel,
  start,
  waechst,
  pixel,
  sparsam,
  hausHuelle,
}: {
  insel: Insel;
  start: number;
  waechst: boolean;
  pixel: number;
  sparsam: boolean;
  hausHuelle?: HausHuelle;
}) {
  const { rahmen, auto } = insel;
  const flaeche = insel.haeuser.reduce((summe, h) => summe + (h.haus.flaeche ?? 0), 0);

  return (
    <section
      className={cn(
        "flex max-w-full flex-col items-center gap-3",
        sparsam && "[contain-intrinsic-size:auto_500px] [content-visibility:auto]",
      )}
      style={{ width: rahmen.w * pixel }}
    >
      <ul
        aria-label={insel.ort ?? "Ohne Ort"}
        className="relative mt-8 w-full"
        style={{ aspectRatio: `${rahmen.w} / ${rahmen.h}` }}
      >
        <li aria-hidden="true" className="contents">
          <svg
            viewBox={`${rahmen.x} ${rahmen.y} ${rahmen.w} ${rahmen.h}`}
            className="gebaeude pointer-events-none absolute inset-0 size-full overflow-visible"
          >
            <Formen formen={insel.boden} />
            <g
              className="insel-auto"
              style={{ "--weg-x": `${auto.weg.x}px`, "--weg-y": `${auto.weg.y}px`, "--dauer": `${auto.dauer}s` } as React.CSSProperties}
            >
              <Formen formen={auto.formen} />
            </g>
          </svg>
        </li>
        {insel.haeuser.map((eintrag, i) => (
          <HausAufInsel key={eintrag.haus.id} eintrag={eintrag} insel={insel} platz={start + i} waechst={waechst} hausHuelle={hausHuelle} />
        ))}
      </ul>
      <div className="flex flex-col items-center text-center">
        <h2 className="text-lg font-semibold tracking-tight">{insel.ort ?? "Ohne Ort"}</h2>
        {flaeche > 0 && <p className="text-sm tabular-nums text-muted-foreground">{qm(flaeche)}</p>}
      </div>
      <ul className="flex w-full flex-col gap-1 sm:hidden" aria-label={`Häuser in ${insel.ort ?? "Ohne Ort"}`}>
        {insel.haeuser.map(({ haus }) => (
          <li key={haus.id}>
            <Link
              href={hausPfad(haus.id)}
              transitionTypes={HAUS_WANDERT}
              className="flex min-h-11 items-center gap-2.5 rounded-2xl bg-surface-container px-3.5 py-2 text-sm"
            >
              <span className="min-w-0 flex-1 truncate font-medium">{haus.name}</span>
              <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{belegungText(haus)}</span>
              <ArrowRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Das Portfolio als kleine Stadt: jeder Ort eine Insel, jedes Haus so groß wie sein Bestand, Licht in vermieteten Wohnungen. */
export function Portfolio({
  haeuser,
  gefiltert,
  waechst: startWaechst = true,
  hausHuelle,
}: {
  haeuser: readonly PortfolioHaus[];
  gefiltert: boolean;
  waechst?: boolean;
  hausHuelle?: HausHuelle;
}) {
  const inseln = useMemo(() => verteileAufInseln(haeuser).map((i) => planeInsel(i.ort, i.haeuser)), [haeuser]);
  // Die Häuser wachsen nur beim ersten Öffnen: beim Zurückkommen aus einem Haus wandert dieses an seinen Platz
  const [waechst, setWaechst] = useState(startWaechst);
  useEffect(() => {
    const ende = setTimeout(() => setWaechst(false), 700 + 70 * 20);
    return () => clearTimeout(ende);
  }, []);

  if (inseln.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 rounded-[40px] bg-surface-outer px-6 py-16 text-center">
        <SearchX className="size-6 text-muted-foreground" aria-hidden="true" />
        <p className="font-medium">{gefiltert ? "Kein Haus passt zu Suche und Filter" : "Noch keine Häuser angelegt"}</p>
      </div>
    );
  }

  const starts = inseln.map((_, i) => inseln.slice(0, i).reduce((summe, insel) => summe + insel.haeuser.length, 0));
  return (
    <div className="relative isolate flex flex-1 flex-col justify-center gap-10 overflow-hidden rounded-[40px] bg-surface-outer px-4 py-10 sm:px-8">
      <BodenRaster className="[mask-image:radial-gradient(ellipse_60%_60%_at_50%_45%,black_20%,transparent_80%)]" />
      <div className="relative flex flex-wrap items-end justify-center gap-x-12 gap-y-10">
        {inseln.map((insel, i) => (
          <InselKarte key={insel.id} insel={insel} start={Math.min(starts[i], 20)} waechst={waechst} pixel={massstab(haeuser.length)} sparsam={haeuser.length > VIELE_HAEUSER} hausHuelle={hausHuelle} />
        ))}
      </div>
    </div>
  );
}
