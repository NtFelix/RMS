import { fireEvent, render, screen, within } from "@testing-library/react"
import { trackCTAClicked } from "@/lib/posthog-landing-events"
import FinanzGeschichte from "."
import { MONATE, jahresstand } from "./daten"

jest.mock("@/lib/posthog-landing-events", () => ({ trackCTAClicked: jest.fn() }))

/** Text mit normalen statt geschützten Leerzeichen */
const text = (element: HTMLElement) => element.textContent?.replace(/\u00a0/g, " ")
const gruppe = (name: string) => within(screen.getByRole("group", { name }))
const klick = (element: HTMLElement) => fireEvent.click(element)

describe("FinanzGeschichte", () => {
  it("zeigt zu Beginn den März mit Leerstand, Beleg und Prognose", () => {
    const { container } = render(<FinanzGeschichte />)

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Sehen Sie, was jeden Monat übrig bleibt.")
    expect(text(container.querySelector("[aria-live]")!)).toContain("März 2026Einnahmen3.330 €Ausgaben1.860 €Bleibt übrig1.470 €")
    expect(screen.getByText("steht leer")).toBeInTheDocument()
    expect(screen.getByText("16.03.2026")).toBeInTheDocument()
    expect(text(screen.getByText("Voraussichtlich im Jahr").parentElement!)).toContain("33.080 €")
  })

  it("stellt mit einem Monat alle Räume um, egal wo er gewählt wird", () => {
    render(<FinanzGeschichte />)

    klick(gruppe("Monat im Archiv wählen").getByRole("button", { name: "Oktober" }))
    expect(gruppe("Monat wählen").getByRole("button", { name: /^Oktober/ })).toHaveAttribute("aria-pressed", "true")
    expect(gruppe("Monat wählen").getByRole("button", { name: /^März/ })).toHaveAttribute("aria-pressed", "false")
    expect(screen.queryByText("steht leer")).not.toBeInTheDocument()
    expect(screen.getByText("14.10.2026")).toBeInTheDocument()

    klick(gruppe("Was je Monat übrig bleibt").getByRole("button", { name: /^Dezember/ }))
    expect(screen.getByRole("table", { name: "Alle Buchungen im Dezember" })).toBeInTheDocument()

    klick(gruppe("Monat wählen").getByRole("button", { name: /^Januar/ }))
    expect(screen.getByRole("table", { name: "Alle Buchungen im Januar" })).toBeInTheDocument()
  })

  it("filtert die Buchungen und rechnet die Summe mit", () => {
    render(<FinanzGeschichte />)

    klick(gruppe("Buchungen filtern").getByRole("button", { name: "Ausgaben" }))
    const tabelle = screen.getByRole("table", { name: "Ausgaben im März" })
    expect(within(tabelle).queryByText("Miete März")).not.toBeInTheDocument()
    expect(text(within(tabelle).getByRole("row", { name: /Summe/ }))).toBe("Summe− 1.860 €")
    expect(gruppe("Ansicht").getByRole("button", { name: "Ausgaben" })).toHaveAttribute("aria-pressed", "true")
  })

  it("führt oben und unten zur Anmeldung und zählt nur den Aufruf am Seitenende", () => {
    render(<FinanzGeschichte />)

    const [oben, unten] = screen.getAllByRole("link", { name: "Kostenlos nutzen" })
    expect(oben).toHaveAttribute("href", "/auth/login")
    expect(unten).toHaveAttribute("href", "/auth/login")
    klick(oben)
    expect(trackCTAClicked).not.toHaveBeenCalled()
    klick(unten)
    expect(trackCTAClicked).toHaveBeenCalledWith("bottom_cta", "Kostenlos nutzen")
  })

  it("rechnet die Prognose wie die App als Durchschnitt mal zwölf", () => {
    const ganzesJahr = MONATE.reduce((s, m) => s + m.rest, 0)
    expect(jahresstand(11)).toEqual({ bisher: ganzesJahr, durchschnitt: ganzesJahr / 12, prognose: ganzesJahr })
    expect(jahresstand(0).prognose).toBe(MONATE[0].rest * 12)
  })
})
