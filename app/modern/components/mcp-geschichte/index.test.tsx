import { act, fireEvent, render, screen, within } from "@testing-library/react"
import { useFeatureFlagEnabled } from "posthog-js/react"
import { POSTHOG_FEATURE_FLAGS, ROUTES } from "@/lib/constants"
import McpGeschichte from "."
import { BEREICHE, FENSTER, FRAGEN, MCP_ADRESSE } from "./daten"

jest.mock("posthog-js/react", () => ({ useFeatureFlagEnabled: jest.fn() }))
jest.mock("@/lib/posthog-landing-events", () => ({ trackCTAClicked: jest.fn() }))

const stufe = (bereich: string, name: string) => within(screen.getByRole("group", { name: `Zugriff auf ${bereich}` })).getByRole("button", { name })
const fenster = (name: string) => screen.getByRole("button", { name: `Fenster ${name}` })
const klick = (name: string) => fireEvent.click(screen.getByRole("button", { name }))

it("verbindet Fenster und Freigaben in beide Richtungen", () => {
  render(<McpGeschichte />)
  expect(FENSTER.filter(({ name }) => fenster(name).getAttribute("aria-pressed") === "true").map(({ name }) => name)).toEqual(["Häuser", "Wohnungen", "Buchungen", "Betriebskosten"])
  expect(screen.getByText("Zwei von vier Bereichen sind offen.")).toBeInTheDocument()

  fireEvent.click(fenster("Mieter"))
  expect(stufe("Mieter", "Nur lesen")).toHaveAttribute("aria-pressed", "true")
  fireEvent.click(stufe("Zähler", "Nur lesen"))
  expect(fenster("Zähler")).toHaveAttribute("aria-pressed", "true")
  expect(screen.getByText("Alle vier Bereiche sind offen.")).toBeInTheDocument()

  for (const { name } of BEREICHE) fireEvent.click(stufe(name, "Kein Zugriff"))
  expect(screen.getByText("Alle Läden sind unten. Der Assistent sieht nichts.")).toBeInTheDocument()
  fireEvent.click(fenster("Häuser"))
  expect(screen.getByText("Einer von vier Bereichen ist offen.")).toBeInTheDocument()
})

it("bietet für Zähler kein Schreiben an, weil es dafür kein Werkzeug gibt", () => {
  render(<McpGeschichte />)
  expect(within(screen.getByRole("group", { name: "Zugriff auf Zähler" })).getAllByRole("button").map((b) => b.textContent)).toEqual(["Kein Zugriff", "Nur lesen"])
})

it("antwortet nur mit passender Freigabe und fragt vor dem Löschen nach", () => {
  render(<McpGeschichte />)
  expect(screen.getByText(FRAGEN[0].antwort)).toBeInTheDocument()

  klick(FRAGEN[3].frage)
  expect(screen.getByText("Dafür fehlt mir die Freigabe. Ich brauche bei „Finanzen“ mindestens „Lesen und schreiben“.")).toBeInTheDocument()
  expect(screen.getByText("Mietevo hat write_transaction abgelehnt")).toBeInTheDocument()

  klick("Freigeben")
  expect(screen.getByText(FRAGEN[3].antwort)).toBeInTheDocument()
  expect(stufe("Finanzen", "Lesen und schreiben")).toHaveAttribute("aria-pressed", "true")

  klick(FRAGEN[4].frage)
  expect(screen.getByText("Fragt nach, bevor er write_transaction benutzt")).toBeInTheDocument()
})

it.each([
  [true, "Die Adresse liegt in der Zwischenablage."],
  [false, "Das Kopieren hat nicht geklappt. Markieren Sie die Adresse und kopieren Sie sie von Hand."],
])("meldet beim Kopieren der Adresse das Ergebnis (geklappt: %s)", async (klappt, meldung) => {
  const writeText = jest.fn(() => (klappt ? Promise.resolve() : Promise.reject(new Error("verboten"))))
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true })
  render(<McpGeschichte />)
  await act(async () => klick("Kopieren"))
  expect(writeText).toHaveBeenCalledWith(MCP_ADRESSE)
  expect(screen.getByRole("status")).toHaveTextContent(meldung)
})

it("meldet es auch, wenn der Browser keine Zwischenablage anbietet", async () => {
  Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true })
  render(<McpGeschichte />)
  await act(async () => klick("Kopieren"))
  expect(screen.getByRole("status")).toHaveTextContent("Das Kopieren hat nicht geklappt.")
})

it("führt zum Verbinden, zu den Freigaben und mit Flag zur API", () => {
  const { container, rerender } = render(<McpGeschichte />)
  for (const [name, ziel] of [["Assistent verbinden", "#verbinden"], ["Freigaben ausprobieren", "#freigaben"]]) {
    expect(screen.getByRole("link", { name })).toHaveAttribute("href", ziel)
    expect(container.querySelector(ziel)).not.toBeNull()
  }
  expect(screen.queryByRole("link", { name: "Zur API" })).not.toBeInTheDocument()

  jest.mocked(useFeatureFlagEnabled).mockImplementation((key) => key === POSTHOG_FEATURE_FLAGS.SHOW_API)
  rerender(<McpGeschichte />)
  expect(screen.getByRole("link", { name: "Zur API" })).toHaveAttribute("href", ROUTES.FEATURES_API)
})
