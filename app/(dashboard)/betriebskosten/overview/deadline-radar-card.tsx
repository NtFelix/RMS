"use client";

import { useMemo } from "react";
import { Building2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type { Haus } from "@/lib/data-fetching";
import type { OptimizedNebenkosten } from "@/types/optimized-betriebskosten";
import { computeDeadlines, type DeadlineStatus, type SettlementDeadline } from "./calculations";

interface DeadlineRadarCardProps {
  nebenkosten: OptimizedNebenkosten[];
  haeuser: Haus[];
  onCreateForHouse: (houseId: string) => void;
}

/** Verjährungs-Radar: die dringendsten Abgabefristen nach § 556 BGB */
export function DeadlineRadarCard({ nebenkosten, haeuser, onCreateForHouse }: DeadlineRadarCardProps) {
  const deadlines = useMemo(() => computeDeadlines(nebenkosten, haeuser), [nebenkosten, haeuser]);

  return (
    <Card className="lg:col-span-5 bg-gray-50 dark:bg-[#22272e] border border-gray-200 dark:border-[#3C4251] shadow-xs rounded-[2rem] p-6 flex flex-col justify-between min-h-[300px] h-full">
      <CardHeader className="px-0 pt-0 shrink-0 pb-2">
        <CardTitle className="text-base font-semibold">Verjährungs-Radar</CardTitle>
        <CardDescription className="text-xs text-muted-foreground mt-0.5">Gesetzliche 12-Monats-Fristen zur Abgabe der Betriebskostenabrechnung (§ 556 BGB)</CardDescription>
      </CardHeader>

      <CardContent className="px-0 pb-0 mt-4 flex-1 flex flex-col justify-start min-h-0">
        <div className="flex flex-col gap-3.5 py-2 w-full">
          {deadlines.length === 0 ? (
            <p className="text-xs text-muted-foreground italic text-center py-6">Keine offenen Abrechnungsfristen vorhanden.</p>
          ) : (
            deadlines.map((dl) => (
              <DeadlineRow key={dl.id} deadline={dl} onCreateForHouse={onCreateForHouse} />
            ))
          )}
        </div>

        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed font-medium mt-auto">
          * Nach Ablauf der 12-Monats-Frist können Nachforderungen rechtlich nicht mehr geltend gemacht werden.
        </p>
      </CardContent>
    </Card>
  );
}

function StatusIcon({ status }: { status: DeadlineStatus }) {
  if (status === 'red') {
    return (
      <span className="p-1 rounded-lg bg-rose-500/10 text-rose-500 shrink-0">
        <Building2 className="size-4" />
      </span>
    );
  }
  if (status === 'amber') {
    return <span className="w-2.5 h-2.5 rounded-full bg-amber-500 shrink-0 ml-1.5 mr-1" />;
  }
  return (
    <span className="p-1 rounded-lg bg-primary/5 text-primary group-hover:bg-accent/10 group-hover:text-accent transition-colors duration-200 shrink-0">
      <Building2 className="size-4 animate-in fade-in" />
    </span>
  );
}

function badgeClassName(deadline: SettlementDeadline): string {
  if (deadline.daysRemaining < 0) return "bg-zinc-100 text-zinc-400 border-zinc-200 dark:bg-zinc-800 dark:text-zinc-500 dark:border-zinc-700";
  if (deadline.status === 'red') return "bg-rose-500/10 text-rose-600 border-rose-500/20";
  if (deadline.status === 'amber') return "bg-amber-500/10 text-amber-600 border-amber-500/20";
  return "bg-emerald-500/10 text-emerald-600 border-emerald-500/20";
}

interface DeadlineRowProps {
  deadline: SettlementDeadline;
  onCreateForHouse: (houseId: string) => void;
}

// Button statt klickbarem div (Tastatur, Screenreader). w-full und text-left gleichen die Button-Standardwerte aus,
// die inneren Elemente sind spans (in einem Button nur Phrasing-Inhalt), als Flex-Items sehen sie aus wie zuvor die divs.
function DeadlineRow({ deadline: dl, onCreateForHouse }: DeadlineRowProps) {
  const isExpired = dl.daysRemaining < 0;
  return (
    <button
      type="button"
      disabled={!dl.houseId}
      onClick={() => dl.houseId && onCreateForHouse(dl.houseId)}
      className={cn(
        "group flex w-full items-center justify-between p-3 rounded-2xl bg-white dark:bg-zinc-900/40 border border-zinc-200/50 dark:border-zinc-800/30 text-left transition-[border-color,box-shadow] duration-200",
        dl.houseId ? "cursor-pointer hover:border-accent/40 hover:shadow-xs" : ""
      )}
    >
      <span className="flex items-center gap-3">
        <StatusIcon status={dl.status} />
        <span>
          <span className="text-xs font-bold text-zinc-800 dark:text-zinc-200 block group-hover:text-accent transition-colors duration-200">{dl.houseName} ({dl.year})</span>
          <span className="text-[10px] text-muted-foreground mt-0.5 block">
            {dl.isMissing ? "Abrechnung noch nicht gestartet" : `Abgabe bis: ${dl.deadlineDate}`}
          </span>
        </span>
      </span>

      <span className="flex items-center gap-2">
        <span className={cn("text-[10px] font-bold px-2 py-0.5 rounded-full border shrink-0", badgeClassName(dl))}>
          {isExpired ? "Abgelaufen" : `${dl.daysRemaining} Tage`}
        </span>
      </span>
    </button>
  );
}
