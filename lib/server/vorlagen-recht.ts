import { cache } from "react"
import { hasPermission } from "@/lib/permissions"
import type { VorlagenRechte } from "@/types/template"

/**
 * Rechte des angemeldeten Nutzers im Modul `vorlagen`, pro Request nur einmal ausgewertet.
 * Nur UX (Menüpunkte, Knöpfe): maßgeblich bleiben die Routen unter /api/templates und die Datenbank.
 */
export const ladeVorlagenRechte = cache(async (): Promise<VorlagenRechte> => {
  const [ansehen, erstellen, bearbeiten, loeschen] = await Promise.all([
    hasPermission("vorlagen", "ansehen"),
    hasPermission("vorlagen", "erstellen"),
    hasPermission("vorlagen", "bearbeiten"),
    hasPermission("vorlagen", "loeschen"),
  ])
  return { ansehen, erstellen, bearbeiten, loeschen }
})
