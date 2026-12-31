"use client"

import { usePathname } from "next/navigation"
import { HausBuehneVorschau } from "@/components/houses/gebaeude/buehne"
import { Portfolio } from "@/components/houses/gebaeude/portfolio"
import { useObjekteRahmen } from "@/components/objekte/objekte-rahmen"
import { HausDetailSkeleton } from "./[id]/skeleton"
import { HAEUSER_START, gemerkteHaeuserAnsicht } from "@/components/houses/ansicht"
import { HaeuserKarteSkeleton, HaeuserSkeleton } from "./skeleton"

/**
 * Platzhalter der Häuserseite. Kommt man aus einem Haus ins Portfolio zurück, steht es sofort wieder da (aus den
 * Daten vom letzten Mal), sonst hätte das Gebäude beim Übergang kein Ziel. loading.tsx gilt auch für die Seiten
 * unter /haeuser/[id]; dort steht der Platzhalter der Hausansicht. Die vorab gebaute Hülle kennt die gemerkte Ansicht
 * nicht und zeigt den Platzhalter der Karte, beim Wechsel innerhalb der App steht der passende.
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
  const ansicht = rahmen?.haeuserTab ?? gemerkteHaeuserAnsicht() ?? HAEUSER_START
  if (ansicht === "portfolio" && rahmen && rahmen.portfolio.length > 0) {
    return (
      <div className="flex flex-1 flex-col p-4 sm:p-6" aria-busy="true">
        <Portfolio haeuser={rahmen.portfolio} gefiltert={false} waechst={false} />
      </div>
    )
  }
  return ansicht === "portfolio" ? <HaeuserKarteSkeleton /> : <HaeuserSkeleton />
}
