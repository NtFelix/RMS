import { act, fireEvent, render, screen, within } from "@testing-library/react"
import { trackCTAClicked } from "@/lib/posthog-landing-events"
import WohnungsGeschichte from "."
import { HAEUSER, WOHNUNGEN, ZAEHLER } from "./daten"

jest.mock("@/lib/posthog-landing-events", () => ({ trackCTAClicked: jest.fn() }))

/** Text mit normalen statt geschützten Leerzeichen */
const text = (element: HTMLElement) => element.textContent?.replace(/\u00a0/g, " ")
const klick = (element: HTMLElement) => fireEvent.click(element)
const haus = (name: RegExp) => within(screen.getByRole("group", { name: "Haus wählen" })).getByRole("button", { name })
const karte = (container: HTMLElement) => text(container.querySelector<HTMLElement>("[aria-atomic]")!)
const wohnung = (name: string) => screen.getByRole("heading", { level: 3, name }).closest("article")!
const lichter = (element: HTMLElement) => element.querySelectorAll('span[data-an="true"]').length

afterEach(() => {
  jest.restoreAllMocks()
  jest.mocked(trackCTAClicked).mockClear()
  window.scrollY = 0
})

describe("WohnungsGeschichte", () => {
  it("zeigt zu Beginn das eigene Haus mit einer freien Wohnung", () => {
    const { container } = render(<WohnungsGeschichte />)

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Jede Wohnung an ihrem Platz.")
    expect(karte(container)).toBe("Haus LindenhofHeidelbergWohnungen6Vermietet5Belegung83 %")
    expect(haus(/Lindenhof/)).toHaveAttribute("aria-pressed", "true")
    expect(screen.getAllByRole("article")).toHaveLength(WOHNUNGEN.length)
    expect(text(wohnung("3. OG links"))).toBe("3. OG linksGröße65 m²Miete850 €Quadratmeterpreis13,08 €/m²vermietet")
    expect(text(wohnung("2. OG rechts"))).toContain("12,78 €/m²freiMieter eintragen")
  })

  it("zeigt je Haus Ort und Belegung und lässt für jede vermietete Wohnung Licht brennen", () => {
    const { container } = render(<WohnungsGeschichte />)

    klick(haus(/Marktblick/))
    expect(karte(container)).toBe("Haus MarktblickKarlsruheWohnungen8Vermietet8Belegung100 %")
    expect(haus(/Lindenhof/)).toHaveAttribute("aria-pressed", "false")
    klick(haus(/Rosengarten/))
    expect(karte(container)).toBe("Haus RosengartenUlmWohnungen3Vermietet2Belegung67 %")
    HAEUSER.slice(1).forEach(({ name, fenster, leer }) => expect(lichter(haus(new RegExp(name)))).toBe(fenster.length - leer.length))
  })

  it("macht mit einem neuen Mieter in Wohnung, Modellhaus und Mieterliste Licht, und mit dem Auszug wieder aus", () => {
    const { container } = render(<WohnungsGeschichte />)
    const zeile = () => text(within(screen.getByRole("table", { name: "Mieter je Wohnung" })).getByRole("row", { name: /^2\. OG rechts/ }))
    const dunkel = () => wohnung("2. OG rechts").querySelector<HTMLElement>("div[data-an]")!.dataset.an

    expect([lichter(haus(/Lindenhof/)), dunkel()]).toEqual([5, "true"])
    expect(zeile()).toBe("2. OG rechtsNoch kein MieterWohnung ist frei")
    expect(screen.getByText(/Im 2\. OG rechts ist es noch dunkel/)).toBeInTheDocument()

    klick(screen.getByRole("button", { name: "Mieter eintragen" }))
    expect([lichter(haus(/Lindenhof/)), dunkel()]).toEqual([6, "false"])
    expect(karte(container)).toContain("Vermietet6Belegung100 %")
    expect(zeile()).toBe("2. OG rechtsLea Hofmannhofmann@example.org")
    expect(screen.getByText(/Jetzt brennt überall Licht/)).toBeInTheDocument()

    klick(screen.getByRole("button", { name: "Auszug eintragen" }))
    expect([lichter(haus(/Lindenhof/)), dunkel()]).toEqual([5, "true"])
    expect(zeile()).toContain("Noch kein Mieter")
  })

  it("fährt die Modellbahn beim Scrollen über den Tisch", () => {
    // Tisch 400 px hoch, Unterkante anfangs am unteren Fensterrand
    jest.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
      () => ({ bottom: window.innerHeight - window.scrollY, height: 400 }) as DOMRect,
    )
    const { container } = render(<WohnungsGeschichte />)
    const weg = () => Number(container.querySelector<HTMLElement>('[style*="--weg"]')!.style.getPropertyValue("--weg"))
    const scrolle = (y: number) => act(() => {
      window.scrollY = y
      window.dispatchEvent(new Event("scroll"))
    })

    expect(weg()).toBe(0)
    scrolle((window.innerHeight - 400) / 2)
    expect(weg()).toBeCloseTo(0.5)
    scrolle(5000)
    expect(weg()).toBe(1)
  })

  it("nennt im Keller alle Zähler mit Einheit", () => {
    render(<WohnungsGeschichte />)

    expect(screen.getAllByRole("listitem").map(text)).toEqual(
      ZAEHLER.map(({ name, stand, nachkomma, einheit }) => `${name}${stand},${nachkomma}${einheit}`),
    )
  })

  it("führt oben und unten zur Anmeldung und zählt nur den Aufruf am Seitenende", () => {
    render(<WohnungsGeschichte />)

    const [oben, unten] = screen.getAllByRole("link", { name: "Kostenlos nutzen" })
    expect(oben).toHaveAttribute("href", "/auth/login")
    klick(oben)
    expect(trackCTAClicked).not.toHaveBeenCalled()
    klick(unten)
    expect(trackCTAClicked).toHaveBeenCalledWith("bottom_cta", "Kostenlos nutzen")
    expect(screen.getByText(/verwalten Sie bis zu 25 Wohnungen kostenlos/)).toBeInTheDocument()
  })
})
