import { fireEvent, render, screen, within } from "@testing-library/react"
import { BERECHNUNGSART_OPTIONS, EXAMPLE_BILL_PDF_URL } from "@/lib/constants"
import { trackCTAClicked } from "@/lib/posthog-landing-events"
import BetriebskostenGeschichte from "."
import { KOSTEN, MUELL, STATIONEN, UMLAGEN, VERTIPPT, WOHNUNGEN, jahreskosten, prozent, zaehler } from "./daten"

jest.mock("@/lib/posthog-landing-events", () => ({ trackCTAClicked: jest.fn() }))

/** Text mit normalen statt geschützten Leerzeichen */
const text = (element: HTMLElement) => element.textContent?.replace(/\u00a0/g, " ")
const klick = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }))
const abschnitt = (ueberschrift: string) => screen.getByRole("heading", { level: 2, name: ueberschrift }).closest("section")!
const zeilen = (ueberschrift: string) => within(abschnitt(ueberschrift)).getAllByRole("listitem").map(text)

beforeEach(() => jest.mocked(trackCTAClicked).mockClear())

describe("Beispieldaten", () => {
  it("verteilen alle Kosten und die Müllrechnung ohne Rest auf die Wohnungen", () => {
    expect(KOSTEN).toBe(12000)
    expect(WOHNUNGEN.reduce((summe, w) => summe + jahreskosten(w), 0)).toBeCloseTo(KOSTEN)
    for (const { betrag } of UMLAGEN) expect(WOHNUNGEN.reduce((summe, w) => summe + betrag(w), 0)).toBeCloseTo(MUELL)
  })

  it("kennen genau die Umlageschlüssel der App", () => {
    expect(UMLAGEN.map((u) => (u.schluessel === "nach Rechnung" ? u.schluessel : `pro ${u.schluessel}`)).sort()).toEqual(
      BERECHNUNGSART_OPTIONS.map((o) => o.label).sort(),
    )
  })

  it("zeigen als Abrechnung nur Wohnungen mit einem Mieter, denn abgerechnet wird je Mieter", () => {
    const wohnungen = STATIONEN[3].zeilen.flatMap((z) => WOHNUNGEN.find((w) => z.name === `Abrechnung ${w.name}`) ?? [])
    expect(wohnungen.map((w) => w.mieter)).toEqual([1, 1])
  })

  it("lösen nur mit dem Zahlendreher die Warnung aus", () => {
    const auffaellig = (korrigiert: boolean) => zaehler(korrigiert).flatMap((z, i) => (z.auffaellig ? i : []))
    expect(auffaellig(false)).toEqual([VERTIPPT])
    expect(auffaellig(true)).toEqual([])
    expect([prozent(0.573), prozent(-0.0171, 1)]).toEqual(["+57\u00a0%", "−1,7\u00a0%"])
  })
})

describe("BetriebskostenGeschichte", () => {
  it("zeigt zu jeder Station ihren Schritt mit Beispielen", () => {
    const { container } = render(<BetriebskostenGeschichte />)
    // Auf Handys fährt die Halle zu dieser Stelle
    const halle = () => container.querySelector<HTMLElement>(".halle")!.style.getPropertyValue("--x")

    expect(halle()).toBe(String(STATIONEN[0].x))
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Vorne Rechnungen rein, hinten Abrechnungen raus.")
    expect(screen.getByRole("button", { name: "1 Erfassen" })).toHaveAttribute("aria-pressed", "true")
    expect(zeilen("Rechnungen kommen in den Trichter")).toEqual(["Hauswart und Reinigungpro Fläche2.160 €", "Müll und Entsorgungpro Wohnung1.680 €", "Grundsteuerpro Fläche1.440 €"])

    klick("2 Prüfen")
    expect(zeilen("Zählerstände laufen durch die Kontrolle")[0]).toBe("2. OG links+57 % zur letzten Ablesung151 m³")
    klick("3 Verteilen")
    expect(zeilen("Der Schlüssel teilt auf")).toEqual(["EG links58 m²1.774,40 €", "1. OG links72 m²2.129,60 €", "2. OG links72 m²2.189,60 €"])
    klick("4 Drucken")
    expect(zeilen("Hinten kommen Abrechnungen heraus").slice(0, 2)).toEqual(["Abrechnung EG rechtsNachzahlung 115,20 €PDF", "Abrechnung 2. OG rechtsGuthaben 14,00 €PDF"])
    expect(halle()).toBe(String(STATIONEN[3].x))
    expect(screen.getByText(/Schritt 4 von 4/)).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "1 Erfassen" })).toHaveAttribute("aria-pressed", "false")
  })

  it("verteilt die Müllrechnung nach dem gewählten Schlüssel", () => {
    render(<BetriebskostenGeschichte />)
    const erste = () => zeilen("Ein Hebel, und die Müllrechnung verteilt sich neu")[0]

    expect(erste()).toBe("243,60 €EG links58 m²")
    klick("Mieter")
    expect(erste()).toBe("280,00 €EG links2 Mieter")
    klick("Wohnung")
    expect(erste()).toBe("280,00 €EG links1 von 6")
    klick("nach Rechnung")
    expect(erste()).toBe("250,00 €EG linkslaut Rechnung")
    expect(screen.getByText(/der auf der Rechnung steht/)).toBeInTheDocument()
  })

  it("schaltet die Warnlampe aus, sobald der Zahlendreher korrigiert ist", () => {
    const { container } = render(<BetriebskostenGeschichte />)
    const lampe = container.querySelector<HTMLElement>("[data-an]")!
    const zeile = () => text(screen.getByRole("row", { name: /^2\. OG links/ }))

    expect([zeile(), lampe.dataset.an]).toEqual(["2. OG links96 m³151 m³+57 %", "true"])
    klick(/Auf 1\.129.m³ korrigieren/)
    expect([zeile(), lampe.dataset.an]).toEqual(["2. OG links96 m³88 m³−8 %", "false"])
    expect(screen.getByText(/Alle Zähler liegen im üblichen Rahmen/)).toBeInTheDocument()
    klick(/Zurück auf 1\.192.m³/)
    expect(lampe.dataset.an).toBe("true")
  })

  it("führt zur Anmeldung und zur Beispiel-Abrechnung und zählt nur die Aufrufe am Seitenende", () => {
    render(<BetriebskostenGeschichte />)
    const [obenStart, untenStart] = screen.getAllByRole("link", { name: "Kostenlos nutzen" })
    const [obenBeispiel, untenBeispiel] = screen.getAllByRole("link", { name: "Beispiel-Abrechnung ansehen" })

    expect(obenStart).toHaveAttribute("href", "/auth/login")
    for (const link of [obenBeispiel, untenBeispiel]) {
      expect(link).toHaveAttribute("href", EXAMPLE_BILL_PDF_URL)
      expect(link).toHaveAttribute("rel", "noopener noreferrer")
      link.addEventListener("click", (e) => e.preventDefault())
    }
    fireEvent.click(obenStart)
    fireEvent.click(obenBeispiel)
    expect(trackCTAClicked).not.toHaveBeenCalled()
    fireEvent.click(untenStart)
    fireEvent.click(untenBeispiel)
    expect(jest.mocked(trackCTAClicked).mock.calls).toEqual([["bottom_cta", "Kostenlos nutzen"], ["bottom_cta", "Beispiel-Abrechnung ansehen"]])
  })
})
