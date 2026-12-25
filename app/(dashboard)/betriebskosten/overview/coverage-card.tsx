"use client";

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Building2 } from "lucide-react";
import type { Haus } from "@/lib/data-fetching";

interface CoverageCardProps {
  housesCoverage: number;
  houseCount: number;
  uncoveredHouses: Haus[];
  onCreateForHouse: (houseId: string) => void;
}

/** Objekt-Abdeckung: Abrechnungsquote und Häuser ohne Abrechnung (Klick öffnet "Neue Abrechnung") */
export function CoverageCard({ housesCoverage, houseCount, uncoveredHouses, onCreateForHouse }: CoverageCardProps) {
  return (
    <Card className="lg:col-span-8 bg-gray-50 dark:bg-[#22272e] border border-gray-200 dark:border-[#3C4251] shadow-xs rounded-[2rem] p-6 flex flex-col justify-between min-h-[450px] h-full">
      <CardHeader className="px-0 pt-0 shrink-0 pb-2">
        <CardTitle className="text-base font-semibold">Objekt-Abdeckung</CardTitle>
        <CardDescription className="text-xs text-muted-foreground mt-0.5">Status der Betriebskostenerfassung über Ihren gesamten Häuserbestand</CardDescription>
      </CardHeader>

      <CardContent className="px-0 pb-0 mt-4 flex-1 flex flex-col min-h-0 justify-between gap-4">
        <div className="flex flex-col gap-4 shrink-0">
          <div className="flex justify-between items-center text-sm font-bold text-zinc-800 dark:text-zinc-200">
            <span>Abrechnungsquote</span>
            <span className="text-accent text-lg">{housesCoverage}%</span>
          </div>
          <div className="h-3 w-full bg-zinc-200/50 dark:bg-zinc-800/80 rounded-full overflow-hidden shadow-inner">
            <div
              className="h-full bg-accent dark:bg-accent rounded-full transition-[width] duration-500 shadow-[0_0_8px_rgba(59,130,246,0.5)]"
              style={{ width: `${housesCoverage}%` }}
            />
          </div>
          <div className="text-xs text-zinc-500 dark:text-zinc-400 font-medium leading-relaxed mt-1">
            Es sind Betriebskosten für {Math.round((housesCoverage / 100) * houseCount)} von {houseCount} Häusern in Ihrem Portfolio erfasst.
          </div>
        </div>

        {uncoveredHouses.length > 0 && (
          <div className="mt-2 flex-1 flex flex-col min-h-0">
            <span className="text-[10px] font-bold text-zinc-400 dark:text-zinc-500 uppercase tracking-widest block mb-2 shrink-0">
              Ausstehende Häuser (Klicken zum Erstellen):
            </span>
            <div className="flex flex-col gap-2 overflow-y-auto pr-2 custom-scrollbar max-h-[210px] flex-1">
              {uncoveredHouses.map((h) => (
                <UncoveredHouseButton key={h.id} house={h} onCreateForHouse={onCreateForHouse} />
              ))}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

interface UncoveredHouseButtonProps {
  house: Haus;
  onCreateForHouse: (houseId: string) => void;
}

// Button statt klickbarem div (Tastatur, Screenreader). w-full und text-left gleichen die Button-Standardwerte aus,
// die inneren Elemente sind spans (in einem Button nur Phrasing-Inhalt), als Flex-Items sehen sie aus wie zuvor die divs.
function UncoveredHouseButton({ house, onCreateForHouse }: UncoveredHouseButtonProps) {
  return (
    <button
      type="button"
      onClick={() => onCreateForHouse(house.id)}
      className="group flex w-full items-center justify-between gap-4 p-2.5 rounded-xl bg-white dark:bg-zinc-900/40 border border-zinc-200/50 dark:border-zinc-800/30 hover:border-accent/40 hover:shadow-xs transition-[border-color,box-shadow] duration-200 cursor-pointer text-left animate-in fade-in duration-200 max-md:flex-col max-md:items-stretch max-md:gap-2"
    >
      <span className="flex items-center gap-2 max-md:min-w-0">
        <span className="p-1.5 rounded-lg bg-primary/5 text-primary group-hover:bg-accent/10 group-hover:text-accent transition-colors duration-200 shrink-0">
          <Building2 className="size-4 animate-in fade-in" />
        </span>
        <span className="min-w-0">
          <span className="font-semibold text-xs text-zinc-900 dark:text-zinc-100 block transition-colors duration-200 truncate max-w-[120px] sm:max-w-[180px] max-md:max-w-full max-md:sm:max-w-full">
            {house.name}
          </span>
          <span className="text-[9px] text-muted-foreground block mt-0.5 max-md:text-[11px]">
            Keine Abrechnung erfasst
          </span>
        </span>
      </span>
      <span className="max-md:py-2 max-md:text-center max-md:text-xs text-[9px] font-bold px-2 py-1 rounded-md bg-accent/5 text-accent border border-accent/10 group-hover:bg-accent group-hover:text-white transition-colors duration-200 shrink-0">
        Abrechnung erstellen
      </span>
    </button>
  );
}
