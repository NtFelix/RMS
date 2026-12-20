"use client";

import { useState } from "react";
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { DetailKarte } from "./haus-detail-ui";

/** Hell die Primärfarbe; im Dark Mode ist sie zu dunkel für Marken auf der Karte, dort eine hellere Stufe desselben Blaus. */
export const SERIEN_FARBE = { light: "hsl(var(--primary))", dark: "hsl(212 55% 66%)" };

/** Merkt sich den Datenpunkt (Monat, Jahr) unter dem Zeiger; ohne Zeiger (null) zeigt die Karte ihre Gesamtsicht. */
export function useAktiverIndex() {
  const [aktiv, setAktiv] = useState<number | null>(null);
  return {
    aktiv,
    setAktiv,
    handlers: {
      onMouseMove: (state: { activeIndex?: number | string | null }) => {
        const index = Number(state.activeIndex);
        setAktiv(Number.isInteger(index) && index >= 0 ? index : null);
      },
      onMouseLeave: () => setAktiv(null),
    },
  };
}

/**
 * Inhalt der Infokarte einer Verlaufskachel: Titel, großer Wert (bei Hover der des Monats/Jahres unter dem Zeiger),
 * Zusatz und Diagramm. Die Tabelle für Screenreader trägt die Kachel, weil die Infokarte nur offen im DOM steht.
 */
export function VerlaufKarte({
  titel,
  wert,
  zusatz,
  auswahl,
  chart,
  className,
}: {
  titel: string;
  wert: React.ReactNode;
  zusatz: React.ReactNode;
  /** Optional: Auswahl (z. B. Zählerart) zwischen Kopf und Diagramm. */
  auswahl?: React.ReactNode;
  chart: React.ReactNode;
  className?: string;
}) {
  return (
    <DetailKarte className={cn("gap-3", className)}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col">
          <h2 className="text-sm font-medium text-muted-foreground">{titel}</h2>
          {/* aria-live bewusst aus: der Wert wechselt mit dem Zeiger, das soll nicht vorgelesen werden */}
          <p className="truncate text-2xl font-semibold tabular-nums tracking-tight">{wert}</p>
        </div>
        <p className="shrink-0 pt-0.5 text-right text-xs text-muted-foreground">{zusatz}</p>
      </div>
      {auswahl}
      {chart}
    </DetailKarte>
  );
}

/** Eine Reihe der Mini-Balken; die Farbe hell/dunkel wie bei den großen Diagrammen. */
export interface MiniSerie {
  schluessel: string;
  farbe: { light: string; dark: string };
  werte: number[];
}

/**
 * Vorschau ohne Achsen und Zahlen: ein (gestapelter) Balken je Zeitraum, auf den höchsten Wert skaliert. Leere
 * Zeiträume bleiben als flacher Stummel sichtbar, damit die Zahl der Zeiträume erkennbar bleibt. Jeder Zeitraum ist
 * über die volle Höhe zeigbar (`onAktiv`); der gezeigte bleibt kräftig, die übrigen treten zurück.
 */
export function MiniBalken({
  serien,
  aktiv = null,
  onAktiv,
}: {
  serien: MiniSerie[];
  aktiv?: number | null;
  onAktiv?: (index: number | null) => void;
}) {
  const anzahl = serien[0]?.werte.length ?? 0;
  const summen = Array.from({ length: anzahl }, (_, i) =>
    serien.reduce((summe, s) => summe + Math.max(0, s.werte[i] ?? 0), 0),
  );
  const hoechster = Math.max(0, ...summen);

  return (
    <div className="flex h-7 w-full items-stretch" aria-hidden="true" onPointerLeave={() => onAktiv?.(null)}>
      {summen.map((summe, i) => (
        <div
          key={i}
          data-mini-index={i}
          className={cn(
            "flex min-w-0 flex-1 items-end px-[1.5px] transition-opacity",
            aktiv !== null && aktiv !== i && "opacity-35",
          )}
          onPointerEnter={() => onAktiv?.(i)}
        >
          {summe > 0 ? (
            <div
              className="flex w-full flex-col-reverse overflow-hidden rounded-[3px]"
              style={{ height: `${Math.max(12, (summe / hoechster) * 100)}%` }}
            >
              {serien.map((s) =>
                (s.werte[i] ?? 0) > 0 ? (
                  <div
                    key={s.schluessel}
                    className="bg-(--mini-hell) dark:bg-(--mini-dunkel)"
                    style={
                      {
                        flexGrow: s.werte[i],
                        "--mini-hell": s.farbe.light,
                        "--mini-dunkel": s.farbe.dark,
                      } as React.CSSProperties
                    }
                  />
                ) : null,
              )}
            </div>
          ) : (
            <div className="h-[3px] w-full rounded-full bg-muted-foreground/25" />
          )}
        </div>
      ))}
    </div>
  );
}

const KACHEL_CLASS =
  "flex h-16 w-44 shrink-0 flex-col justify-between gap-1 rounded-2xl bg-surface-outer px-3 py-2 text-left";

/**
 * Kleine Kachel neben dem Seitentitel: Bezeichnung und Mini-Balken. Zeigen (Hover, Fokus) oder Tippen öffnet die
 * Infokarte mit Zahlen und großem Diagramm; Escape oder ein Tipp daneben schließt sie. Die Werte als Tabelle stehen
 * immer für Screenreader im DOM, weil Radix die Infokarte vor ihnen verbirgt.
 */
export function VerlaufKachel({
  titel,
  vorschau,
  tabellenTitel,
  tabelle,
  children,
}: {
  titel: string;
  vorschau: React.ReactNode;
  tabellenTitel: string;
  tabelle: React.ReactNode;
  /** Die Infokarte (VerlaufKarte). */
  children: React.ReactNode;
}) {
  const [offen, setOffen] = useState(false);
  return (
    <>
      <HoverCard open={offen} onOpenChange={setOffen} openDelay={120} closeDelay={150}>
        <HoverCardTrigger asChild>
          {/* Tippen öffnet nur: am Desktop ist die Karte nach dem Hover schon offen, ein Klick soll sie nicht schließen */}
          <button
            type="button"
            onClick={() => setOffen(true)}
            aria-expanded={offen}
            className={cn(
              KACHEL_CLASS,
              "cursor-pointer transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              offen && "bg-muted",
            )}
          >
            <span className="truncate text-xs font-medium text-muted-foreground">{titel}</span>
            {vorschau}
          </button>
        </HoverCardTrigger>
        <HoverCardContent
          align="end"
          sideOffset={8}
          collisionPadding={16}
          className="w-[min(34rem,calc(100vw-2rem))] rounded-[40px] border-0 bg-transparent p-0 shadow-xl"
        >
          {children}
        </HoverCardContent>
      </HoverCard>
      <table className="sr-only">
        <caption>{tabellenTitel}</caption>
        {tabelle}
      </table>
    </>
  );
}

/** Kachel ohne Infokarte, für Ladefehler. */
export function VerlaufKachelHinweis({ titel, children }: { titel: string; children: React.ReactNode }) {
  return (
    <div className={KACHEL_CLASS}>
      <span className="truncate text-xs font-medium text-muted-foreground">{titel}</span>
      <p role="alert" className="truncate text-xs text-muted-foreground">
        {children}
      </p>
    </div>
  );
}

export function VerlaufKachelSkeleton() {
  return (
    <div className={KACHEL_CLASS} aria-hidden="true">
      <Skeleton className="h-3 w-20 bg-surface-container" />
      <Skeleton className="h-7 w-full bg-surface-container" />
    </div>
  );
}
