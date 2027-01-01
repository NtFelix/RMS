"use client";

import { Portfolio } from "@/components/houses/gebaeude/portfolio";
import { useObjekteRahmen } from "@/components/objekte/objekte-rahmen";
import { AuswertungSkeleton, KarteSkeleton } from "./skeleton";

/**
 * Platzhalter von /objekte. Kommt man aus einem Haus oder der Tabelle zur Karte zurück, steht sie sofort wieder da (aus
 * den Daten vom letzten Mal), sonst hätte das Gebäude beim Übergang kein Ziel.
 */
export function ObjekteLaden() {
  const rahmen = useObjekteRahmen();
  if (rahmen?.objekteTab === "overview") return <AuswertungSkeleton />;
  if (!rahmen || rahmen.portfolio.length === 0) return <KarteSkeleton />;
  return (
    <div className="flex flex-1 flex-col p-4 sm:p-6" aria-busy="true">
      <Portfolio haeuser={rahmen.portfolio} gefiltert={false} waechst={false} />
    </div>
  );
}
