import { act, fireEvent, render, screen, within } from "@testing-library/react"
import { trackCTAClicked } from "@/lib/posthog-landing-events"
import FinanzGeschichte from "."
import { MONATE, jahresstand } from "./daten"

jest.mock("@/lib/posthog-landing-events", () => ({ trackCTAClicked: jest.fn() }))

/** Text mit normalen statt geschützten Leerzeichen */
const text = (element: HTMLElement) => element.textContent?.replace(/\u00a0/g, " ")
const gruppe = (name: string) => within(screen.getByRole("group", { name }))
const klick = (element: HTMLElement) => fireEvent.click(element)
const scrolle = (y: number) => act(() => {
  window.scrollY = y
  window.dispatchEvent(new Event("scroll"))
})
const maerz = () => gruppe("Monat wählen").getByRole("button", { name: /^März/ })
/** Legt die Oberkante aller Elemente fest, gemessen vom Seitenanfang */
const legeAlles = (oben: () => number) =>
  jest.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(() => ({ top: oben() - window.scrollY }) as DOMRect)

afterEach(() => {
  jest.useRealTimers()
  jest.restoreAllMocks()
  jest.mocked(trackCTAClicked).mockClear()
  window.scrollY = 0
})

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

  it("hakt Mieten mit dem heutigen Datum ab und rechnet in allen Räumen mit", () => {
    jest.useFakeTimers({ now: new Date(2026, 11, 22, 12) })
    const { container } = render(<FinanzGeschichte />)
    const miete = () => screen.getByRole("checkbox", { name: /^2\. OG/ })
    const zeile = () => text(miete().closest("label")!)
    const tafel = () => text(container.querySelector("[aria-live]")!)
    const archiv = () => text(screen.getByRole("table", { name: "Alle Buchungen im März" }))

    expect(screen.getAllByRole("checkbox")).toHaveLength(4)
    expect(miete()).toBeChecked()
    expect(zeile()).toBe("2. OGbezahlt 02.03.780 €")

    klick(miete())
    expect(miete()).not.toBeChecked()
    expect(zeile()).toBe("2. OGoffen780 €")
    expect(text(container.querySelector("ul")!.parentElement!)).toContain("2.550 € von 3.330 €")
    expect(tafel()).toContain("Einnahmen2.550 €Ausgaben1.860 €Bleibt übrig690 €")
    expect(archiv()).not.toContain("+ 780 €")
    expect(archiv()).toContain("Summe+ 690 €")

    klick(miete())
    expect(zeile()).toBe("2. OGbezahlt 22.12.780 €")
    expect(tafel()).toContain("Bleibt übrig1.470 €")
    expect(archiv()).toContain("22.12.Miete März2. OG+ 780 €")

    // Andere Monate bleiben unberührt
    klick(gruppe("Monat im Archiv wählen").getByRole("button", { name: "Oktober" }))
    expect(zeile()).toBe("2. OGbezahlt 03.10.820 €")
  })

  it("zeigt ein Minus sauber an, wenn keine Miete bezahlt ist", () => {
    legeAlles(() => 900)
    const { container } = render(<FinanzGeschichte />)
    screen.getAllByRole("checkbox").forEach(klick)
    scrolle(650)

    expect(text(maerz())).toBe("−1.860 €Mär")
    // Screenreader hören die geänderten Beträge samt Bezeichnung
    const tafel = container.querySelector<HTMLElement>("[aria-live]")!
    expect(tafel).toHaveAttribute("aria-atomic", "true")
    expect(text(tafel)).toContain("Einnahmen0 €Ausgaben1.860 €Bleibt übrig−1.860 €")
    const glas = gruppe("Was je Monat übrig bleibt").getByRole("button", { name: /^März/ }).querySelector<HTMLElement>("[data-geschaetzt]")!
    expect(glas.style.getPropertyValue("--stand")).toBe("0.0%")
  })

  it("rechnet an der Straße beim Scrollen vor", () => {
    let gehweg = 900
    legeAlles(() => gehweg)
    render(<FinanzGeschichte />)

    expect(text(maerz())).toBe("+3.330 €Mär")
    scrolle(450)
    expect(text(maerz())).toBe("−1.860 €Mär")
    scrolle(650)
    expect(text(maerz())).toBe("=1.470 €Mär")
    expect(screen.getByRole("table", { name: "Alle Buchungen im März" })).toBeInTheDocument()
    scrolle(0)
    expect(text(maerz())).toBe("+3.330 €Mär")

    // Die Leitung füllt sich erst mit dem Ergebnis
    const lauf = () => Number(maerz().parentElement!.style.getPropertyValue("--lauf"))
    expect(lauf()).toBe(0)
    scrolle(2000)
    expect(lauf()).toBe(1)

    // Hoher Bildschirm: Der Gehweg steht schon ohne Scrollen in der oberen Hälfte
    gehweg = 200
    scrolle(0)
    expect(text(maerz())).toBe("+3.330 €Mär")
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
    expect(jahresstand(MONATE, 11)).toEqual({ bisher: ganzesJahr, durchschnitt: ganzesJahr / 12, prognose: ganzesJahr })
    expect(jahresstand(MONATE, 0).prognose).toBe(MONATE[0].rest * 12)
  })
})
