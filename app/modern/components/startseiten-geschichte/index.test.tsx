import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { useFeatureFlagEnabled } from "posthog-js/react"
import { EXAMPLE_BILL_PDF_URL, POSTHOG_FEATURE_FLAGS, ROUTES } from "@/lib/constants"
import { trackCTAClicked, trackPricingViewAllClicked } from "@/lib/posthog-landing-events"
import StartseitenGeschichte from "."

jest.mock("@/lib/posthog-landing-events", () => ({ trackCTAClicked: jest.fn(), trackPricingViewAllClicked: jest.fn() }))
jest.mock("posthog-js/react", () => ({ useFeatureFlagEnabled: jest.fn() }))
jest.mock("@/lib/posthog-logger", () => ({ posthogLogger: { error: jest.fn() } }))

const text = (element: HTMLElement) => element.textContent?.replace(/\u00a0/g, " ")
const abschnitt = (ueberschrift: string) => screen.getByRole("heading", { level: 2, name: ueberschrift }).closest("section")!
const plan = (productName: string, price: number, position: number, rest = {}) => ({ priceId: `price_${position}`, productName, price, position, currency: "eur", interval: "month", ...rest })
const antworte = (ok: boolean, inhalt: unknown) => {
  global.fetch = jest.fn(() => Promise.resolve({ ok, status: ok ? 200 : 500, json: () => Promise.resolve(inhalt) })) as jest.Mock
}

beforeEach(() => {
  jest.clearAllMocks()
  jest.mocked(useFeatureFlagEnabled).mockReturnValue(false)
  antworte(true, [
    plan("Einsteiger", 0, 0, { limit_wohnungen: 25, metadata: { feat_units: "Bis zu 2" } }),
    plan("Basis", 1000, 1, { status: "preview", limit_wohnungen: 5 }),
    plan("Alt", 500, 2, { status: "inactive", limit_wohnungen: 5 }),
  ])
})

it("wechselt das Haus über das Bild und über die Auswahl", async () => {
  render(<StartseitenGeschichte />)
  await screen.findByRole("list", { name: "Tarife" })

  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Ein Tag Hausverwaltung, ohne Zettelberg.")
  expect(within(abschnitt("Im Mietshaus: wer wohnt wo?")).getByRole("link", { name: "Zur Wohnungsverwaltung" })).toHaveAttribute("href", ROUTES.FEATURES_WOHNUNGSVERWALTUNG)

  fireEvent.click(screen.getByRole("button", { name: "Bank: Finanzen" }))
  expect(screen.getByRole("button", { name: "Finanzen" })).toHaveAttribute("aria-pressed", "true")
  expect(within(abschnitt("In der Bank: was kam rein, was ging raus?")).getByRole("link", { name: "Zur Finanzverwaltung" })).toHaveAttribute("href", ROUTES.FEATURES_FINANZVERWALTUNG)

  fireEvent.click(screen.getByRole("button", { name: "Betriebskosten" }))
  expect(screen.getByRole("button", { name: "Fabrik: Betriebskosten" })).toHaveAttribute("aria-pressed", "true")
})

it("zählt abgehakte Mieten und Aufgaben mit", async () => {
  render(<StartseitenGeschichte />)
  await screen.findByRole("list", { name: "Tarife" })

  const mieten = abschnitt("Mittags sind die Mieten da")
  expect(text(mieten)).toContain("1.400 €von 2.950 €")
  fireEvent.click(within(mieten).getByRole("button", { name: /Wohnung 4/ }))
  expect(text(mieten)).toContain("2.210 €von 2.950 €")

  const aufgaben = abschnitt("Nachmittags tropft die Dachrinne")
  expect(aufgaben).toHaveTextContent("3 Aufgaben sind noch offen.")
  for (const name of [/Dachrinne einholen/, /Wasserzähler/]) fireEvent.click(within(aufgaben).getByRole("button", { name }))
  expect(aufgaben).toHaveTextContent("Eine Aufgabe ist noch offen.")
  fireEvent.click(within(aufgaben).getByRole("button", { name: /Fahrradkeller/ }))
  expect(aufgaben).toHaveTextContent("Alles erledigt. Der Kater auch.")
})

it("zeigt die Tarife aus Stripe, vorläufige mit etwa, und lässt nicht verfügbare weg", async () => {
  render(<StartseitenGeschichte />)
  const tarife = within(await screen.findByRole("list", { name: "Tarife" })).getAllByRole("listitem")
  expect(tarife.map(text)).toEqual(["0 €bis zu 2 Wohnungen", "etwa 10 €im Monat, bis zu 5 Wohnungen"])
  expect(screen.getByText(/Die Preise sind vorläufig/)).toBeInTheDocument()
})

it("behält ohne Antwort von Stripe den Verweis auf die Preisseite", async () => {
  jest.spyOn(console, "error").mockImplementation(() => {})
  antworte(false, { error: "kaputt" })
  render(<StartseitenGeschichte />)
  await waitFor(() => expect(console.error).toHaveBeenCalled())
  expect(screen.queryByRole("list", { name: "Tarife" })).not.toBeInTheDocument()
  expect(screen.getByRole("link", { name: "Alle Preise ansehen" })).toHaveAttribute("href", ROUTES.PRICING)
  jest.mocked(console.error).mockRestore()
})

it("führt Gäste zur Anmeldung und Angemeldete in die App", async () => {
  const { rerender } = render(<StartseitenGeschichte />)
  await screen.findByRole("list", { name: "Tarife" })
  const start = screen.getAllByRole("link", { name: "Kostenlos nutzen" })
  expect(start.map((link) => link.getAttribute("href"))).toEqual([ROUTES.LOGIN, ROUTES.LOGIN, ROUTES.LOGIN])

  start.forEach((link) => fireEvent.click(link))
  expect(jest.mocked(trackCTAClicked).mock.calls.map(([ort]) => ort)).toEqual(["hero", "pricing", "bottom_cta"])
  fireEvent.click(screen.getByRole("link", { name: "Alle Preise ansehen" }))
  expect(trackPricingViewAllClicked).toHaveBeenCalledTimes(1)

  const beispiel = screen.getByRole("link", { name: "Beispiel-Abrechnung ansehen" })
  expect(beispiel).toHaveAttribute("href", EXAMPLE_BILL_PDF_URL)
  expect(beispiel).toHaveAttribute("target", "_blank")
  fireEvent.click(beispiel)
  expect(trackCTAClicked).toHaveBeenLastCalledWith("bottom_cta", "Beispiel-Abrechnung ansehen")

  rerender(<StartseitenGeschichte angemeldet />)
  expect(screen.getAllByRole("link", { name: "Zur Übersicht" })[0]).toHaveAttribute("href", ROUTES.HOME)
})

it("erwähnt MCP-Server und API nur mit dem jeweiligen Flag", async () => {
  const mcp = () => screen.queryByRole("link", { name: "Zum MCP-Server" })
  const api = () => screen.queryByRole("link", { name: "Zur API" })
  const { container, rerender } = render(<StartseitenGeschichte />)
  await screen.findByRole("list", { name: "Tarife" })
  expect(container).not.toHaveTextContent(/KI-Assistent|MCP|\bAPI\b/)

  jest.mocked(useFeatureFlagEnabled).mockImplementation((key) => key === POSTHOG_FEATURE_FLAGS.SHOW_MCP_SERVER)
  rerender(<StartseitenGeschichte />)
  expect(mcp()).toHaveAttribute("href", ROUTES.FEATURES_MCP_SERVER)
  expect(api()).not.toBeInTheDocument()

  jest.mocked(useFeatureFlagEnabled).mockImplementation((key) => key === POSTHOG_FEATURE_FLAGS.SHOW_API)
  rerender(<StartseitenGeschichte />)
  expect(mcp()).not.toBeInTheDocument()
  expect(api()).toHaveAttribute("href", ROUTES.FEATURES_API)
})
