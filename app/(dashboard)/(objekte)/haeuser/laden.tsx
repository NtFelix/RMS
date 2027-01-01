"use client"

import { usePathname } from "next/navigation"
import { HausBuehneVorschau } from "@/components/houses/gebaeude/buehne"
import { HausDetailSkeleton } from "./[id]/skeleton"
import { HaeuserSkeleton } from "./skeleton"

/**
 * Platzhalter der Häusertabelle. loading.tsx gilt auch für die Seiten unter /haeuser/[id]; dort steht der Platzhalter
 * der Hausansicht.
 */
export function HaeuserLaden() {
  if (!usePathname()?.startsWith("/haeuser/")) return <HaeuserSkeleton />
  return (
    <>
      <HausBuehneVorschau />
      <HausDetailSkeleton />
    </>
  )
}
