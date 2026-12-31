import { fireEvent, render, screen, within } from "@testing-library/react"
import { useFeatureFlagEnabled } from "posthog-js/react"
import { INFO_EMAIL, POSTHOG_FEATURE_FLAGS, ROUTES } from "@/lib/constants"
import ApiGeschichte from "."
import { AKTIONEN, MODULE, WAGEN, anfrage, antwort } from "./daten"

jest.mock("posthog-js/react", () => ({ useFeatureFlagEnabled: jest.fn() }))
jest.mock("@/lib/posthog-landing-events", () => ({ trackCTAClicked: jest.fn() }))

const klick = (name: string) => fireEvent.click(screen.getByRole("button", { name }))
const gesetzt = () => within(screen.getByRole("table", { name: "Rechte des Schlüssels" })).queryAllByRole("button", { pressed: true }).map((b) => b.getAttribute("aria-label"))

it.each(WAGEN)("$pfad: Beispielantworten sind gültiges JSON und passen zur Anfrage", (wagen) => {
  const [liste, neu, geaendert] = [0, 1, 2].map((aktion) => JSON.parse(antwort(wagen, aktion)!))
  const [feld, wert] = wagen.aenderung
  expect(liste.data).toEqual([neu.data])
  expect(liste.meta.total).toBe(1)
  expect(geaendert.data).toEqual({ ...neu.data, [feld]: JSON.parse(wert) })
  expect(geaendert.data[feld]).not.toEqual(neu.data[feld])
  expect(antwort(wagen, 3)).toBeNull()

  expect(AKTIONEN.map((_, aktion) => anfrage(wagen, aktion).split(" ")[0])).toEqual(["GET", "POST", "PATCH", "DELETE"])
  expect(JSON.parse(anfrage(wagen, 1).split("\n\n")[1])).toEqual({ ...neu.data, id: undefined })
})

it("wechselt den Wagen über das Bild und über die Auswahl", () => {
  render(<ApiGeschichte />)
  expect(screen.getByRole("heading", { name: "Häuser: /haeuser" })).toBeInTheDocument()
  klick("Wagen Zähler")
  expect(screen.getByRole("heading", { name: "Zähler: /zaehler" })).toBeInTheDocument()
  klick("Ablesungen")
  expect(screen.getByRole("button", { name: "Wagen Ablesungen" })).toHaveAttribute("aria-pressed", "true")
  expect(screen.getByText(/^GET https:\/\/api\.mietevo\.de\/zaehler-ablesungen\?page=1&limit=20/)).toBeInTheDocument()

  klick("Löschen")
  expect(screen.queryByText("Antwort, gekürzt")).not.toBeInTheDocument()
  expect(screen.getByText(/Der Eintrag verschwindet aus allen Listen/)).toBeInTheDocument()
})

it("setzt Rechte nach Vorlage und einzeln", () => {
  render(<ApiGeschichte />)
  expect(gesetzt()).toEqual(["Zähler und Ablesungen: Lesen", "Zähler und Ablesungen: Anlegen"])

  klick("Mieter: Lesen")
  expect(screen.getByText(/^Dieser Schlüssel hat 3 von 24 Rechten\./)).toBeInTheDocument()
  expect(screen.getByRole("button", { name: "Ablesedienst" })).toHaveAttribute("aria-pressed", "false")

  klick("Buchhaltung")
  expect(gesetzt()).toEqual(["Wohnungen: Lesen", "Finanzen: Lesen", "Finanzen: Anlegen", "Finanzen: Ändern"])
  klick("Wohnungen: Lesen")
  klick("Finanzen: Lesen")
  expect(gesetzt()).toEqual([])
  expect(screen.getByText("Dieser Schlüssel darf nichts. Jede Anfrage endet mit 403.")).toBeInTheDocument()

  klick("Nur lesen")
  expect(gesetzt()).toHaveLength(MODULE.length)
})

it("vergibt wie die App kein Schreibrecht ohne Leserecht", () => {
  render(<ApiGeschichte />)
  klick("Mieter: Ändern")
  expect(gesetzt()).toEqual(["Mieter: Lesen", "Mieter: Ändern", "Zähler und Ablesungen: Lesen", "Zähler und Ablesungen: Anlegen"])
  klick("Mieter: Ändern")
  klick("Zähler und Ablesungen: Lesen")
  expect(gesetzt()).toEqual(["Mieter: Lesen"])
})

it("fragt den Zugang per E-Mail an, weil ihn Mietevo je Organisation freischaltet", () => {
  const { container, rerender } = render(<ApiGeschichte />)
  const zugang = screen.getAllByRole("link", { name: "Zugang anfragen" })
  expect(zugang).toHaveLength(2)
  for (const link of zugang) expect(link).toHaveAttribute("href", `mailto:${INFO_EMAIL}?subject=API-Zugang%20freischalten`)
  expect(within(container).getByText(/schalten wir auf Anfrage für Ihre Organisation frei/)).toBeInTheDocument()
  expect(container.querySelector("#anfrage")).not.toBeNull()
  expect(screen.queryByRole("link", { name: "Zum MCP-Server" })).not.toBeInTheDocument()

  jest.mocked(useFeatureFlagEnabled).mockImplementation((key) => key === POSTHOG_FEATURE_FLAGS.SHOW_MCP_SERVER)
  rerender(<ApiGeschichte />)
  expect(screen.getByRole("link", { name: "Zum MCP-Server" })).toHaveAttribute("href", ROUTES.FEATURES_MCP_SERVER)
})
