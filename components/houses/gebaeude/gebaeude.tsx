"use client";

import { memo, useId, useMemo } from "react";
import { cn } from "@/lib/utils";
import type { Bauplan, Einheit } from "./bauplan";
import { Formen } from "./formen";
import { zeichneGebaeude, zeichneSchublade, type Detailgrad } from "./zeichnung";

/** Eine Wohnung, die gerade herausgefahren ist oder zurückfährt. */
export interface Schublade {
  id: string;
  groesse: number;
  offen: boolean;
}

function SchubladenBild({ plan, einheit, schublade }: { plan: Bauplan; einheit: Einheit; schublade: Schublade }) {
  const id = useId();
  const s = useMemo(() => zeichneSchublade(plan, einheit, schublade.groesse), [plan, einheit, schublade.groesse]);
  const weg = { "--weg-x": `${s.weg.x}px`, "--weg-y": `${s.weg.y}px` } as React.CSSProperties;
  return (
    <g className={cn("gebaeude-schublade", schublade.offen && "ist-offen")} style={weg}>
      <clipPath id={`${id}o`}>
        <path d={s.oeffnung} />
      </clipPath>
      <clipPath id={`${id}s`}>
        <path d={s.sichtbar} />
      </clipPath>
      <g clipPath={`url(#${id}o)`}>
        <Formen formen={s.schacht} />
      </g>
      <g clipPath={`url(#${id}s)`}>
        <g className="schublade-fahrt">
          <Formen formen={s.innen} />
          <g className="schublade-deckel">
            <Formen formen={s.deckel} />
          </g>
        </g>
      </g>
      {/* Der abhebende Deckel verlässt den Ausschnitt, deshalb liegt er ein zweites Mal darüber */}
      <g className="schublade-fahrt">
        <g className="schublade-deckel-frei">
          <Formen formen={s.deckel} />
        </g>
      </g>
    </g>
  );
}

/**
 * Das gezeichnete Haus, eng auf seine Umrisse zugeschnitten. Mit `einheitHuelle` wird jede Wohnung von einem eigenen
 * Element umschlossen (Link, Hover); ohne ist das Bild reine Darstellung.
 */
export const Gebaeude = memo(function Gebaeude({
  plan,
  detail = "voll",
  schubladen = [],
  einheitHuelle,
  className,
}: {
  plan: Bauplan;
  detail?: Detailgrad;
  schubladen?: readonly Schublade[];
  einheitHuelle?: (einheit: Einheit, bild: React.ReactNode) => React.ReactNode;
  className?: string;
}) {
  const bild = useMemo(() => zeichneGebaeude(plan, detail), [plan, detail]);
  const { x, y, w, h } = bild.rahmen;
  const gezogen = new Map(schubladen.map((s) => [s.id, s]));

  return (
    <svg viewBox={`${x} ${y} ${w} ${h}`} data-ton={plan.ton} aria-hidden="true" className={cn("gebaeude size-full overflow-visible", className)}>
      <g className="gebaeude-haus">
        <Formen formen={bild.bau} />
        {bild.einheiten.map(({ einheit, loch, tafel, giebel }) => {
          const inhalt = (
            <g className={cn("gebaeude-einheit", gezogen.has(einheit.id) && "ist-leer")}>
              <Formen formen={giebel} />
              {!gezogen.has(einheit.id) && (
                <>
                  <Formen formen={loch} />
                  <g className="einheit-tafel">
                    <Formen formen={tafel} />
                  </g>
                </>
              )}
            </g>
          );
          return <g key={einheit.id}>{einheitHuelle ? einheitHuelle(einheit, inhalt) : inhalt}</g>;
        })}
        <Formen formen={bild.davor} />
        {bild.schornstein && plan.einheiten.some((e) => e.belegt) && (
          <g className="gebaeude-rauch" style={{ transform: `translate(${bild.schornstein.x}px, ${bild.schornstein.y}px)` }}>
            <circle r="2.4" />
            <circle r="2.4" />
            <circle r="2.4" />
          </g>
        )}
      </g>
      {bild.einheiten.map(({ einheit }) => {
        const schublade = gezogen.get(einheit.id);
        return schublade && <SchubladenBild key={einheit.id} plan={plan} einheit={einheit} schublade={schublade} />;
      })}
    </svg>
  );
});
