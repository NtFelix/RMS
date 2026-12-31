"use client"

import { usePathname } from "next/navigation"
import { HausBuehneVorschau } from "@/components/houses/gebaeude/buehne"
import { Portfolio } from "@/components/houses/gebaeude/portfolio"
import { useObjekteRahmen } from "@/components/objekte/objekte-rahmen"
import { HausDetailSkeleton } from "./[id]/skeleton"
import { HaeuserSkeleton } from "./skeleton"

/**
 * Platzhalter der Häuserseite. Kommt man aus einem Haus ins Portfolio zurück, steht es sofort wieder da (aus den
 * Daten vom letzten Mal), sonst hätte das Gebäude beim Übergang kein Ziel. loading.tsx gilt auch für die Seiten
 * unter /haeuser/[id]; dort steht der Platzhalter der Hausansicht.
 */
export function HaeuserLaden() {
  const aufHausseite = usePathname()?.startsWith("/haeuser/")
  const rahmen = useObjekteRahmen()

  if (aufHausseite) {
    return (
      <>
        <HausBuehneVorschau />
        <HausDetailSkeleton />
      </>
    )
  }
  if (rahmen?.haeuserTab === "portfolio" && rahmen.portfolio.length > 0) {
    return (
      <div className="flex flex-1 flex-col p-4 sm:p-6" aria-busy="true">
        <Portfolio haeuser={rahmen.portfolio} gefiltert={false} waechst={false} />
      </div>
    )
  }
  return <HaeuserSkeleton />
}
