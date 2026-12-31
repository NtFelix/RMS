"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import { KACHEL_CLASS, Leer } from "./block";
import { prozent } from "./format";

export interface RingTeil {
  name: string;
  wert: number;
  /** Fertig formatierter Wert */
  text: string;
  farbe: { strich: string; flaeche: string };
}

const MITTE = 80;
const RADIUS = 64;
const BREITE = 20;
const UMFANG = 2 * Math.PI * RADIUS;
/** Fuge zwischen zwei Teilen; ein einzelnes Teil ist ein geschlossener Ring */
const FUGE = 2.5;

/**
 * Ringdiagramm mit Legende. Alle Werte stehen als Text in der Legende; der Zeiger auf einem Teil oder seiner Zeile
 * hebt beide hervor und zeigt den Wert in der Mitte. Reines SVG, damit die Seite ohne recharts auskommt.
 */
export function Ring({
  teile,
  mitte,
  leer,
}: {
  teile: RingTeil[];
  mitte: { wert: string; label: string };
  leer: string;
}) {
  const [aktiv, setAktiv] = useState<string | null>(null);
  const sichtbar = teile.filter((t) => t.wert > 0);
  const gesamt = sichtbar.reduce((s, t) => s + t.wert, 0);
  if (gesamt === 0) return <div className={cn(KACHEL_CLASS, "flex flex-1")}><Leer>{leer}</Leer></div>;

  const gewaehlt = sichtbar.find((t) => t.name === aktiv);
  const fuge = sichtbar.length > 1 ? FUGE : 0;
  const boegen = sichtbar.map((teil, i) => {
    const davor = sichtbar.slice(0, i).reduce((s, t) => s + t.wert, 0);
    return { teil, start: (davor / gesamt) * UMFANG, laenge: Math.max((teil.wert / gesamt) * UMFANG - fuge, 1) };
  });

  return (
    <div className={cn(KACHEL_CLASS, "@container flex flex-1 items-center p-4")} onPointerLeave={() => setAktiv(null)}>
      <div className="flex w-full flex-col items-center gap-x-6 gap-y-4 @sm:flex-row">
        <div className="relative size-40 shrink-0">
          <svg viewBox="0 0 160 160" className="size-full -rotate-90" aria-hidden="true">
            {boegen.map(({ teil, start, laenge }) => (
              <circle
                key={teil.name}
                data-testid="ring-teil"
                cx={MITTE}
                cy={MITTE}
                r={RADIUS}
                fill="none"
                strokeWidth={BREITE}
                strokeDasharray={`${laenge} ${UMFANG - laenge}`}
                strokeDashoffset={-start}
                onPointerEnter={() => setAktiv(teil.name)}
                className={cn(
                  teil.farbe.strich,
                  "[pointer-events:stroke] transition-opacity duration-150 motion-reduce:transition-none",
                  gewaehlt && gewaehlt !== teil && "opacity-30",
                )}
              />
            ))}
          </svg>
          <div className="pointer-events-none absolute inset-8 flex flex-col items-center justify-center text-center">
            <span className="text-base font-semibold tabular-nums">{gewaehlt ? gewaehlt.text : mitte.wert}</span>
            <span className="line-clamp-2 text-xs leading-tight text-muted-foreground">{gewaehlt ? gewaehlt.name : mitte.label}</span>
          </div>
        </div>
        <ul className="w-full min-w-0 flex-1 text-sm">
          {sichtbar.map((teil) => (
            <li
              key={teil.name}
              onPointerEnter={() => setAktiv(teil.name)}
              className={cn(
                "flex items-center gap-2.5 py-1.5 transition-opacity duration-150 motion-reduce:transition-none",
                gewaehlt && gewaehlt !== teil && "opacity-40",
              )}
            >
              <span aria-hidden="true" className={cn("size-2.5 shrink-0 rounded-[3px]", teil.farbe.flaeche)} />
              <span className="min-w-0 flex-1 truncate" title={teil.name}>{teil.name}</span>
              <span className="tabular-nums">{teil.text}</span>
              <span className="w-11 shrink-0 text-right tabular-nums text-muted-foreground">{prozent(teil.wert, gesamt)}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
