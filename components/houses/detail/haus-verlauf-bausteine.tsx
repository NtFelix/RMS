"use client";

import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { DATEN_FLAECHE_CLASS, DetailKarte, type Einstieg } from "./haus-detail-ui";

/**
 * Rahmen einer Verlaufskarte: Titel, großer Wert (bei Hover der des Monats unter dem Zeiger), Diagramm und eine
 * Tabelle für Screenreader, damit kein Wert nur über den Zeiger erreichbar ist.
 */
export function VerlaufKarte({
  titel,
  wert,
  zusatz,
  auswahl,
  chart,
  tabellenTitel,
  tabelle,
  einstieg,
  fuss,
  className,
}: {
  titel: string;
  wert: React.ReactNode;
  zusatz: React.ReactNode;
  /** Optional: Auswahl (z. B. Zählerart) zwischen Kopf und Diagramm. */
  auswahl?: React.ReactNode;
  chart: React.ReactNode;
  /** Feste Beschriftung der Tabelle; `titel` wechselt mit dem Zeiger und taugt dafür nicht. */
  tabellenTitel: string;
  tabelle: React.ReactNode;
  /** Auf der Übersicht führt die Karte in ihren Bereich; `titel` steht dann klein unter dem Wert. */
  einstieg?: Einstieg;
  /** Optional: Inhalt unter dem Diagramm. */
  fuss?: React.ReactNode;
  className?: string;
}) {
  return (
    <DetailKarte einstieg={einstieg} className={cn("gap-3", className)}>
      <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between sm:gap-3">
        <div className={cn("flex min-w-0", einstieg ? "flex-col-reverse" : "flex-col")}>
          {einstieg ? (
            <p className="text-xs text-muted-foreground">{titel}</p>
          ) : (
            <h2 className="text-sm font-medium text-muted-foreground">{titel}</h2>
          )}
          {/* aria-live bewusst aus: der Wert wechselt mit dem Zeiger, das soll nicht vorgelesen werden */}
          <p className="truncate text-2xl font-semibold tabular-nums tracking-tight">{wert}</p>
        </div>
        <p className="shrink-0 pt-0.5 text-xs text-muted-foreground sm:text-right">{zusatz}</p>
      </div>
      {auswahl}
      {/* Karten einer Reihe sind gleich hoch: das Diagramm füllt die Karte bis unten, statt Leerraum zu lassen */}
      <div className="relative flex min-h-28 flex-1 flex-col">{chart}</div>
      <table className="sr-only">
        <caption>{tabellenTitel}</caption>
        {tabelle}
      </table>
      {fuss}
    </DetailKarte>
  );
}

/** Text statt Diagramm, wenn es nichts zu zeigen gibt; füllt die Karte wie das Diagramm. */
export function VerlaufHinweis({ children }: { children: React.ReactNode }) {
  return (
    <p
      className={cn(
        DATEN_FLAECHE_CLASS,
        "flex min-h-28 flex-1 items-center justify-center px-4 py-3 text-center text-sm text-balance text-muted-foreground",
      )}
    >
      {children}
    </p>
  );
}

export function VerlaufKarteSkeleton({ className }: { className?: string }) {
  return (
    <DetailKarte className={cn("gap-3", className)}>
      <div className="flex flex-col gap-2" aria-hidden="true">
        <Skeleton className="h-4 w-40 bg-surface-container" />
        <Skeleton className="h-8 w-32 bg-surface-container" />
      </div>
      <Skeleton className="min-h-28 w-full flex-1 bg-surface-container" aria-hidden="true" />
    </DetailKarte>
  );
}
