import { fireEvent, render, screen, within } from "@testing-library/react"
import { useFeatureFlagEnabled } from "posthog-js/react"
import { INFO_EMAIL } from "@/lib/constants"
import { posthogLogger } from "@/lib/posthog-logger"
import type { Profile } from "@/types/supabase"
import PreisGeschichte from "."
import { tarife, type Plan } from "./plaene"

jest.mock("posthog-js/react", () => ({ useFeatureFlagEnabled: jest.fn() }))
jest.mock("../waitlist-button", () => ({ WaitlistButton: () => <button type="button">Warteliste</button> }))
jest.mock("@/lib/posthog-logger", () => ({ posthogLogger: { error: jest.fn() } }))
jest.mock("@/lib/posthog-landing-events", () => ({ trackBillingCycleChanged: jest.fn(), trackCTAClicked: jest.fn(), trackPricingPlanSelected: jest.fn() }))

const text = (element: HTMLElement) => element.textContent?.replace(/\u00a0/g, " ")

/** Monats- und Jahrespreis eines Tarifs, zehn Monatspreise im Jahr */
const produkt = (productName: string, euro: number, status?: string, rest: Partial<Plan> = {}): Plan[] =>
  ["month", "year"].map((interval) => ({
    priceId: `${productName}_${interval}`,
    productName,
    price: euro * (interval === "year" ? 1000 : 100),
    currency: "eur",
    interval,
    position: euro,
    limit_wohnungen: 5,
    ...rest,
    ...(status && { status: status as Plan["status"] }),
  }))

const EINSTEIGER: Plan = {
  priceId: "gratis",
  productName: "Einsteiger",
  price: 0,
  currency: "eur",
  interval: "month",
  position: 0,
  limit_wohnungen: 25,
  status: "active",
  metadata: { feat_units: "Bis zu 2", feat_storage: "Nicht enthalten" },
}
const LIVE = [
  ...produkt("Mogul", 25, "preview", { limit_wohnungen: 25 }),
  EINSTEIGER,
  ...produkt("Basis", 10, "preview", { metadata: { feat_storage: "100MB" }, features: ["Zugriff auf alle Funktionen", "Bis zu 5 Wohnungen", "Mail Support"] }),
]

const antworte = (plaene: unknown, ok = true) => {
  global.fetch = jest.fn(() => Promise.resolve({ ok, status: ok ? 200 : 500, json: () => Promise.resolve(plaene) })) as jest.Mock
}
const profil = (daten: Partial<Profile>) => daten as Profile

async function zeige(plaene: Plan[], userProfile: Profile | null = null) {
  antworte(plaene)
  const onSelectPlan = jest.fn()
  const { container } = render(<PreisGeschichte onSelectPlan={onSelectPlan} userProfile={userProfile} />)
  const liste = await screen.findByRole("list", { name: "Tarife" })
  const karte = (name: string) => within(liste).getByRole("heading", { name }).closest("li")!
  return { container, liste, karte, onSelectPlan, knopf: (name: string) => within(karte(name)).getByRole("button") }
}

beforeEach(() => {
  jest.clearAllMocks()
  jest.mocked(useFeatureFlagEnabled).mockReturnValue(false)
})

describe("tarife", () => {
  it("fasst Preise je Produkt zusammen, sortiert nach Position und lässt nicht verfügbare weg", () => {
    const ergebnis = tarife([...LIVE, ...produkt("Alt", 5, "inactive")])
    expect(ergebnis.map((t) => t.name)).toEqual(["Einsteiger", "Basis", "Mogul"])
    expect(ergebnis[0]).toMatchObject({ grenze: 25, spaeter: 2, speicher: null, jaehrlich: null })
    expect(ergebnis[1]).toMatchObject({ grenze: 5, spaeter: 5, speicher: "100\u00a0MB", merkmale: ["Mail Support"] })
  })
})

describe("Status der Tarife aus Stripe", () => {
  it("lässt Tarife ohne Status buchen (alte Antwort)", async () => {
    const { knopf, onSelectPlan } = await zeige(produkt("Basis", 10))
    expect(knopf("Basis")).toHaveTextContent("Kostenlos testen")
    fireEvent.click(knopf("Basis"))
    expect(onSelectPlan).toHaveBeenCalledWith("Basis_month")
  })

  it("zeigt vorläufige Tarife mit etwa und ohne Buchung", async () => {
    const { karte, knopf, onSelectPlan } = await zeige(LIVE)
    expect(karte("Basis")).toHaveAttribute("data-plan-status", "preview")
    expect(text(karte("Basis"))).toBe("Basisetwa 10 €im MonatBis zu 5 Wohnungen100 MB für DokumenteMail SupportNoch nicht buchbar")
    expect(knopf("Basis")).toBeDisabled()
    fireEvent.click(knopf("Basis"))
    expect(onSelectPlan).not.toHaveBeenCalled()
    expect(text(karte("Einsteiger"))).toBe("Einsteiger0 €heute und späterHeute bis zu 25 Wohnungen, später bis zu 2Ohne DokumentenablageKostenlos nutzen")
    expect(knopf("Einsteiger")).toBeEnabled()
  })

  it.each(["paused", "actve"])("sperrt Neuanmeldungen beim Status %s und zeigt den Preis ohne etwa", async (status) => {
    const { karte, knopf } = await zeige(produkt("Basis", 10, status))
    expect(knopf("Basis")).toBeDisabled()
    expect(knopf("Basis")).toHaveTextContent("Neuanmeldungen pausiert")
    expect(karte("Basis")).not.toHaveTextContent("etwa")
  })

  it("meldet, wenn kein Tarif verfügbar ist", async () => {
    antworte(produkt("Basis", 10, "inactive"))
    render(<PreisGeschichte onSelectPlan={jest.fn()} userProfile={null} />)
    expect(await screen.findByRole("heading", { name: "Keine Tarife verfügbar" })).toBeInTheDocument()
  })
})

describe("Angemeldete", () => {
  it("verwalten ihren Tarif auch dann noch, wenn er pausiert ist", async () => {
    const { knopf, onSelectPlan } = await zeige([...produkt("Basis", 10, "paused"), ...produkt("Mogul", 25)], profil({ stripe_subscription_status: "active", stripe_price_id: "Basis_month" }))
    expect(knopf("Basis")).toHaveTextContent("Abonnement verwalten")
    fireEvent.click(knopf("Basis"))
    expect(onSelectPlan).toHaveBeenCalledWith("Basis_month")
    expect(knopf("Mogul")).toHaveTextContent("Tarif wechseln")
  })

  it("bekommen nach einem früheren Abo keine Testphase mehr angeboten", async () => {
    const { knopf } = await zeige([EINSTEIGER, ...produkt("Basis", 10)], profil({ stripe_subscription_status: "canceled", stripe_price_id: "alt" }))
    expect(knopf("Basis")).toHaveTextContent("Abo auswählen")
    expect(knopf("Einsteiger")).toHaveTextContent("Kostenlos nutzen")
  })
})

it("behält beim Umschalten auf jährlich den kostenlosen Tarif und rechnet die Ersparnis aus", async () => {
  const { karte, onSelectPlan, knopf } = await zeige([EINSTEIGER, ...produkt("Basis", 10, "active"), ...produkt("Mogul", 25, "active")])
  fireEvent.click(screen.getByRole("button", { name: "Jährlich" }))
  expect(karte("Einsteiger")).toHaveTextContent("Kostenlos nutzen")
  expect(text(karte("Basis"))).toContain("100 €im Jahr")
  fireEvent.click(knopf("Basis"))
  expect(onSelectPlan).toHaveBeenCalledWith("Basis_year")

  const jahr = screen.getByRole("heading", { name: "Wer jährlich zahlt, spart zwei Monate" }).closest("section")!
  expect(text(jahr)).toContain("Der Tarif Mogul kostet dann 250 € im Jahr statt 300 €.")
  fireEvent.click(within(jahr).getByRole("button", { name: "Basis" }))
  expect(text(jahr)).toContain("Der Tarif Basis kostet dann 100 € im Jahr statt 120 €.")
  expect(within(jahr).getAllByRole("listitem").map(text).slice(9)).toEqual(["Okt10 €", "Nov0 €", "Dez0 €"])
})

it("bietet beim Jahrespreis nur Tarife an, die etwas sparen", async () => {
  await zeige([...produkt("Basis", 10, "active"), ...produkt("Mogul", 25, "active").map((plan) => (plan.interval === "year" ? { ...plan, price: 30000 } : plan))])
  const jahr = screen.getByRole("heading", { name: "Wer jährlich zahlt, spart zwei Monate" }).closest("section")!
  expect(within(within(jahr).getByRole("group", { name: "Tarif wählen" })).getAllByRole("button").map(text)).toEqual(["Basis"])
})

it("baut mit dem Regler das Haus und nennt den passenden Tarif", async () => {
  const { karte } = await zeige(LIVE)
  const regler = screen.getByRole("slider", { name: "Wie viele Wohnungen verwalten Sie?" })
  const stelle = (menge: number) => fireEvent.change(regler, { target: { value: menge } })

  expect(screen.getByRole("img", { name: "Baustelle: ein Haus mit 3 Stockwerken, 12 Fenster sind hell" })).toBeInTheDocument()
  expect(screen.getByText(/^Später voraussichtlich etwa 25/)).toBeInTheDocument()
  expect(karte("Mogul")).toHaveAttribute("data-passt", "true")

  stelle(1)
  expect(regler).toHaveAttribute("aria-valuetext", "1 Wohnung")
  expect(screen.getByRole("img", { name: "Baustelle: ein Haus mit 1 Stockwerk, 1 Fenster ist hell" })).toBeInTheDocument()
  expect(screen.getByText("Auch später voraussichtlich kostenlos")).toBeInTheDocument()

  stelle(26)
  expect(regler).toHaveAttribute("aria-valuetext", "Mehr als 25 Wohnungen")
  expect(screen.getByRole("link", { name: "Kontakt aufnehmen" })).toHaveAttribute("href", `mailto:${INFO_EMAIL}`)
  expect(karte("Mogul")).toHaveAttribute("data-passt", "false")
})

it("startet aus dem Seitenkopf mit dem kostenlosen Tarif", async () => {
  const { onSelectPlan } = await zeige(LIVE)
  fireEvent.click(screen.getAllByRole("button", { name: "Kostenlos nutzen" })[0])
  expect(onSelectPlan).toHaveBeenCalledWith("gratis")
})

it("sperrt alle Knöpfe zum Buchen, solange ein Checkout läuft", async () => {
  antworte(LIVE)
  const onSelectPlan = jest.fn()
  render(<PreisGeschichte onSelectPlan={onSelectPlan} userProfile={null} isLoading />)
  await screen.findByRole("list", { name: "Tarife" })
  const knoepfe = screen.getAllByRole("button", { name: "Wird verarbeitet..." })
  expect(knoepfe).toHaveLength(2)
  for (const knopf of knoepfe) fireEvent.click(knopf)
  expect(onSelectPlan).not.toHaveBeenCalled()
})

it("beschreibt die Vorschau-Phase statt einer Testphase von 14 Tagen", async () => {
  const { container } = await zeige(LIVE)
  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Für bis zu 25 Wohnungen zahlen Sie heute nichts")
  expect(screen.getByText("In der Vorschau-Phase ist Mietevo kostenlos. Eine Zahlungsmethode ist nicht nötig.")).toBeInTheDocument()
  expect(container).not.toHaveTextContent(/14-tägige|14 Tage/)
})

it("zeigt beim Laden Platzhalter und nach einem Fehler einen neuen Versuch", async () => {
  jest.spyOn(console, "error").mockImplementation(() => {})
  antworte({ error: "Stripe secret key not configured." }, false)
  render(<PreisGeschichte onSelectPlan={jest.fn()} userProfile={null} />)
  expect(screen.getByTestId("pricing-skeleton")).toBeInTheDocument()

  expect(await screen.findByRole("alert")).toHaveTextContent("Verbindung fehlgeschlagen")
  expect(posthogLogger.error).toHaveBeenCalledWith("Pricing plans could not be loaded on frontend", { component: "Pricing", error: "Stripe secret key not configured." })

  antworte(LIVE)
  fireEvent.click(screen.getByRole("button", { name: "Erneut versuchen" }))
  expect(await screen.findByRole("heading", { name: "Mogul" })).toBeInTheDocument()
  jest.mocked(console.error).mockRestore()
})

it("zeigt mit dem Wartelisten-Flag nur die Warteliste", async () => {
  jest.mocked(useFeatureFlagEnabled).mockReturnValue(true)
  antworte(LIVE)
  render(<PreisGeschichte onSelectPlan={jest.fn()} userProfile={null} />)
  expect(await screen.findByRole("button", { name: "Warteliste" })).toBeInTheDocument()
  expect(screen.queryByRole("heading", { name: "Mogul" })).not.toBeInTheDocument()
})
