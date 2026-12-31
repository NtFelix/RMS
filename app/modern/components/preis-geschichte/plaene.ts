import { useCallback, useEffect, useMemo, useState } from "react"
import { posthogLogger } from "@/lib/posthog-logger"
import { isPlanVisible, parsePlanStatus, type PlanStatus } from "@/lib/stripe-plan-status"

/** Ein Stripe-Preis, wie ihn /api/stripe/plans liefert */
export interface Plan {
  priceId: string
  productName: string
  /** Betrag in Cent */
  price: number
  currency: string
  interval: string | null
  features?: string[]
  limit_wohnungen?: number
  position?: number
  /** Fehlt das Feld (alte Antwort), gilt der Tarif als buchbar */
  status?: PlanStatus
  metadata?: Record<string, string>
}

export interface Tarif {
  name: string
  monatlich: Plan | null
  jaehrlich: Plan | null
  position: number
  status: PlanStatus
  merkmale: string[]
  /** So viele Wohnungen sind heute möglich, null ohne Grenze oder ohne Angabe */
  grenze: number | null
  /** Grenze laut Tarifbeschreibung. Beim kostenlosen Tarif liegt sie in der Vorschau-Phase unter der heutigen. */
  spaeter: number | null
  /** Speicherplatz für Dokumente, null ohne Dokumentenablage */
  speicher: string | null
}

const zahl = (text: string | undefined) => Number(text?.match(/\d+/)?.[0]) || null

/** Fasst Monats- und Jahrespreis je Produkt zusammen. Nicht verfügbare Tarife fehlen. */
export function tarife(plaene: Plan[]): Tarif[] {
  const nachName = new Map<string, Tarif>()
  for (const plan of plaene) {
    const { productName: name, metadata = {} } = plan
    const tarif = nachName.get(name) ?? {
      name,
      monatlich: null,
      jaehrlich: null,
      position: plan.position ?? Infinity,
      status: parsePlanStatus(plan.status),
      // Größe und Funktionsumfang stehen schon in eigenen Zeilen
      merkmale: (plan.features ?? []).filter((merkmal) => !/wohnungen|alle funktionen/i.test(merkmal)),
      grenze: plan.limit_wohnungen || null,
      spaeter: zahl(metadata.feat_units) ?? (plan.limit_wohnungen || null),
      speicher: zahl(metadata.feat_storage) ? metadata.feat_storage.replace(/(\d)\s*([A-Z]+)/i, "$1\u00a0$2") : null,
    }
    if (plan.interval === "year") tarif.jaehrlich = plan
    else tarif.monatlich = plan
    nachName.set(name, tarif)
  }
  return [...nachName.values()].filter((tarif) => isPlanVisible(tarif.status)).sort((a, b) => a.position - b.position)
}

export const istKostenlos = (tarif: Tarif) => (tarif.monatlich ?? tarif.jaehrlich)?.price === 0

/** Betrag in Cent als "10 €", Cent nur wenn es welche gibt */
export const preis = (cent: number, waehrung = "eur") =>
  new Intl.NumberFormat("de-DE", { style: "currency", currency: waehrung, minimumFractionDigits: cent % 100 ? 2 : 0 }).format(cent / 100)

/** Vorläufige Preise tragen ein "etwa" */
export const preisangabe = (plan: Plan, status: PlanStatus) => `${status === "preview" && plan.price ? "etwa " : ""}${preis(plan.price, plan.currency)}`

/** Bild des Hauses, in das so viele Wohnungen passen */
export const hausgroesse = (wohnungen: number | null) => ([2, 5, 10] as const).find((groesse) => wohnungen !== null && wohnungen <= groesse) ?? 25

/** Lädt die Tarife aus Stripe. `komponente` steht im Fehlerprotokoll. */
export function useTarife(komponente: string) {
  const [plaene, setPlaene] = useState<Plan[]>([])
  const [laedt, setLaedt] = useState(true)
  const [fehler, setFehler] = useState(false)

  const laden = useCallback(async () => {
    setLaedt(true)
    setFehler(false)
    try {
      const antwort = await fetch("/api/stripe/plans")
      if (!antwort.ok) {
        const { error } = await antwort.json().catch(() => ({}))
        throw new Error(error || `Failed to fetch plans: ${antwort.status}`)
      }
      setPlaene(await antwort.json())
    } catch (grund) {
      const error = (grund as Error).message || "An unexpected error occurred"
      console.error(grund)
      setFehler(true)
      posthogLogger.error("Pricing plans could not be loaded on frontend", { error, component: komponente })
    } finally {
      setLaedt(false)
    }
  }, [komponente])

  useEffect(() => {
    laden()
  }, [laden])

  return { tarife: useMemo(() => tarife(plaene), [plaene]), laedt, fehler, laden }
}
