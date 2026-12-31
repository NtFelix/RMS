"use client";

import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { DetailKarte } from "./haus-detail-ui";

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
  className?: string;
}) {
  return (
    <DetailKarte className={cn("gap-3", className)}>
      <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between sm:gap-3">
        <div className="flex min-w-0 flex-col">
          <h2 className="text-sm font-medium text-muted-foreground">{titel}</h2>
          {/* aria-live bewusst aus: der Wert wechselt mit dem Zeiger, das soll nicht vorgelesen werden */}
          <p className="truncate text-2xl font-semibold tabular-nums tracking-tight">{wert}</p>
        </div>
        <p className="shrink-0 pt-0.5 text-xs text-muted-foreground sm:text-right">{zusatz}</p>
      </div>
      {auswahl}
      {chart}
      <table className="sr-only">
        <caption>{tabellenTitel}</caption>
        {tabelle}
      </table>
    </DetailKarte>
  );
}

export function VerlaufKarteSkeleton({ className }: { className?: string }) {
  return (
    <DetailKarte className={cn("gap-3", className)}>
      <div className="flex flex-col gap-2" aria-hidden="true">
        <Skeleton className="h-4 w-40 bg-surface-container" />
        <Skeleton className="h-8 w-32 bg-surface-container" />
      </div>
      <Skeleton className="h-28 w-full bg-surface-container" aria-hidden="true" />
    </DetailKarte>
  );
}
