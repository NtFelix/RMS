"use client";

import { cn } from "@/lib/utils";
import { OBJEKTE_ANSICHTEN, useObjekteListe } from "./ansichten";

/**
 * Umschalter der Ansicht über dem Inhalt, nur solange die Seitenleiste eine Schublade ist (< lg): dort bräuchte der
 * Wechsel sonst zwei Griffe. Steht im Layout und damit schon vor den Daten, sonst rutschte der Inhalt nach.
 */
export function ObjekteAnsichtPille() {
  const { liste, steuerung } = useObjekteListe();
  if (!liste) return null;
  return (
    <div className="px-4 pt-4 sm:px-6 sm:pt-6 lg:hidden">
      <div role="group" aria-label="Ansicht" className="mx-auto flex max-w-md rounded-full border border-border-subtle bg-surface-outer p-1">
        {OBJEKTE_ANSICHTEN[liste].map(({ tab, label }) => {
          const aktiv = steuerung?.tab === tab;
          return (
            <button
              key={tab}
              type="button"
              aria-pressed={aktiv}
              disabled={!steuerung}
              onClick={() => steuerung?.setTab(tab)}
              className={cn(
                "h-9 min-w-0 flex-1 cursor-pointer truncate rounded-full px-3 text-sm font-medium transition-colors max-md:h-11",
                aktiv ? "bg-surface-container text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
