"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { AlertTriangle } from "lucide-react"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"

const ABO_SEITE = "/einstellungen/abo"

/** Für den neuen Inhaber: Die Zahlungsmethode des bisherigen wurde entfernt, das Abo endet ohne sein Zutun. */
export function AboUebergabeHinweis({ endetAm }: { endetAm: string }) {
  const aufAboSeite = usePathname() === ABO_SEITE
  // Feste Zeitzone: Der Server läuft in UTC und nennt sonst bei Zeiten kurz nach Mitternacht den Vortag.
  const datum = new Date(endetAm).toLocaleDateString("de-DE", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Europe/Berlin",
  })

  return (
    <Alert
      role="status"
      className="mb-2 flex shrink-0 items-center justify-between gap-3 rounded-2xl border-amber-500/50 bg-amber-500/10 px-4 py-2.5 max-md:mb-0 max-md:flex-col max-md:items-stretch max-md:rounded-none max-md:border-x-0 max-md:border-t-0"
    >
      <div className="flex items-start gap-2">
        <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
        <AlertDescription>
          <strong className="font-medium">Sie sind jetzt Inhaber, das Abo endet am {datum}.</strong>{" "}
          Hinterlegen Sie zuerst Ihre Zahlungsmethode und setzen Sie es danach fort.{" "}
          {/* Am Handy steht die Folge nur auf der Abo-Seite, sonst nimmt der Hinweis auf jeder Seite zu viel Platz. */}
          <span className={aufAboSeite ? undefined : "max-md:hidden"}>
            Sonst wird die Organisation gesperrt, bis Sie einen Tarif buchen; Ihre Daten bleiben erhalten.
          </span>
        </AlertDescription>
      </div>
      {!aufAboSeite && (
        <Button asChild size="sm" variant="outline" className="shrink-0">
          <Link href={ABO_SEITE}>Zum Abo</Link>
        </Button>
      )}
    </Alert>
  )
}
