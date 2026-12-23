import { act, fireEvent, render, screen, within } from "@testing-library/react"
import { trackCTAClicked } from "@/lib/posthog-landing-events"
import WohnungsGeschichte from "."
import { EINRICHTUNGEN, HAEUSER, NEUE_MIETER, WOHNUNGEN, ZAEHLER, leerstand, wechsle } from "./daten"

jest.mock("@/lib/posthog-landing-events", () => ({ trackCTAClicked: jest.fn() }))

/** Text mit normalen statt geschützten Leerzeichen */
const text = (element: HTMLElement) => element.textContent?.replace(/\u00a0/g, " ")
const klick = (element: HTMLElement) => fireEvent.click(element)
const haus = (name: string) => within(screen.getByRole("group", { name: "Haus wählen" })).getByRole("button", { name: (label) => label.includes(name) })
const karte = (container: HTMLElement) => text(container.querySelector<HTMLElement>("[aria-atomic]")!)
const wohnung = (name: string) => screen.getByRole("heading", { level: 3, name }).closest("article")!
const lichter = (element: HTMLElement) => element.querySelectorAll('span[data-an="true"]').length

afterEach(() => {
  jest.restoreAllMocks()
  jest.mocked(trackCTAClicked).mockClear()
  window.scrollY = 0
})

describe("wechsle", () => {
  // Auch wenn alle Wohnungen an neue Mieter gehen, bleibt immer jemand übrig, der noch nirgends wohnt und nicht gerade auszog
  it.each([0, 0.5, 0.999])("findet bei Zufall %d immer einen anderen Mieter und andere Möbel", (zufall) => {
    let wohnungen = WOHNUNGEN
    for (let runde = 0; runde < 5; runde++) {
      for (let nr = 0; nr < WOHNUNGEN.length; nr++) {
        const vorher = wohnungen[nr]
        if (vorher.mieter) wohnungen = wechsle(wohnungen, nr, () => zufall)
        expect(wohnungen[nr].mieter).toBeUndefined()
        wohnungen = wechsle(wohnungen, nr, () => zufall)
        const { mieter, umzug } = wohnungen[nr]
        expect(NEUE_MIETER).toContain(mieter)
        expect(mieter).not.toBe(vorher.mieter)
        expect(umzug!.einrichtung).toBeLessThan(EINRICHTUNGEN)
        expect(umzug!.einrichtung).not.toBe(vorher.umzug?.einrichtung)
        const figuren = wohnungen.flatMap((w) => w.mieter?.figur ?? [])
        expect(new Set(figuren).size).toBe(figuren.length)
      }
    }
  })

  it("beschreibt den Leerstand für jede Anzahl", () => {
    const leer = (anzahl: number) => leerstand(WOHNUNGEN.map((w, i) => ({ ...w, mieter: i < anzahl ? undefined : NEUE_MIETER[0] })))
    expect([0, 1, 2, 6].map(leer)).toEqual([
      "Jetzt brennt überall Licht, das Haus ist voll.",
      "Im 3. OG links ist es dunkel, dort fehlt ein Mieter.",
      "In zwei Wohnungen ist es dunkel, dort fehlen Mieter.",
      "In allen Wohnungen ist es dunkel, dort fehlen Mieter.",
    ])
  })
})

describe("WohnungsGeschichte", () => {
  it("zeigt zu Beginn das eigene Haus mit einer freien Wohnung", () => {
    const { container } = render(<WohnungsGeschichte />)

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Jede Wohnung an ihrem Platz.")
    expect(karte(container)).toBe("Haus LindenhofHeidelbergWohnungen6Vermietet5Belegung83 %")
    expect(haus("Lindenhof")).toHaveAttribute("aria-pressed", "true")
    expect(screen.getAllByRole("article")).toHaveLength(WOHNUNGEN.length)
    expect(text(wohnung("3. OG links"))).toBe("3. OG linksGröße65 m²Miete850 €Quadratmeterpreis13,08 €/m²vermietet")
    expect(text(wohnung("2. OG rechts"))).toBe("2. OG rechtsfreiGröße72 m²Miete920 €Quadratmeterpreis12,78 €/m²Mieter eintragen")
  })

  it("zeigt je Haus Ort und Belegung und lässt für jede vermietete Wohnung Licht brennen", () => {
    const { container } = render(<WohnungsGeschichte />)

    klick(haus("Marktblick"))
    expect(karte(container)).toBe("Haus MarktblickKarlsruheWohnungen8Vermietet8Belegung100 %")
    expect(haus("Lindenhof")).toHaveAttribute("aria-pressed", "false")
    klick(haus("Rosengarten"))
    expect(karte(container)).toBe("Haus RosengartenUlmWohnungen3Vermietet2Belegung67 %")
    HAEUSER.slice(1).forEach(({ name, fenster, leer }) => expect(lichter(haus(name))).toBe(fenster.length - leer.length))
  })

  it("macht mit einem neuen Mieter in Wohnung, Modellhaus und Mieterliste Licht, und mit dem Auszug wieder aus", () => {
    const { container } = render(<WohnungsGeschichte />)
    const zeile = () => text(within(screen.getByRole("table", { name: "Mieter je Wohnung" })).getByRole("row", { name: /^2\. OG rechts/ }))
    const dunkel = () => wohnung("2. OG rechts").querySelector<HTMLElement>("div[data-an]")!.dataset.an
    jest.spyOn(Math, "random").mockReturnValue(0)

    expect([lichter(haus("Lindenhof")), dunkel()]).toEqual([5, "true"])
    expect(zeile()).toBe("2. OG rechtsNoch kein MieterWohnung ist frei")
    expect(screen.getByText(/Im 2\. OG rechts ist es dunkel/)).toBeInTheDocument()

    klick(screen.getByRole("button", { name: "Mieter eintragen, 2. OG rechts" }))
    expect([lichter(haus("Lindenhof")), dunkel()]).toEqual([6, "false"])
    expect(karte(container)).toContain("Vermietet6Belegung100 %")
    expect(zeile()).toBe("2. OG rechtsLea Hofmannhofmann@example.org")
    expect(screen.getByText(/Jetzt brennt überall Licht/)).toBeInTheDocument()

    klick(screen.getByRole("button", { name: "2. OG rechts vermietet, Auszug eintragen" }))
    expect([lichter(haus("Lindenhof")), dunkel()]).toEqual([5, "true"])
    expect(zeile()).toContain("Noch kein Mieter")
  })

  it("lässt jede Wohnung räumen und neu vermieten, der Fokus bleibt auf dem Knopf", () => {
    const { container } = render(<WohnungsGeschichte />)
    const knopf = within(wohnung("3. OG links")).getByRole("button")
    const szene = () => wohnung("3. OG links").querySelector<HTMLElement>(".umzug")

    expect(szene()).toBeNull()
    knopf.focus()
    klick(knopf)
    expect(karte(container)).toContain("Vermietet4Belegung67 %")
    expect(screen.getByText(/In zwei Wohnungen ist es dunkel, dort fehlen Mieter/)).toBeInTheDocument()
    expect(szene()).toHaveClass("aus", "einrichtungAlt")
    klick(knopf)
    expect(szene()).toHaveClass("ein")
    expect(szene()).not.toHaveClass("einrichtungAlt")
    expect(knopf).toHaveFocus()
    expect(screen.queryByText("Familie Sommer")).not.toBeInTheDocument()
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

  it("lässt die Modellbahn dem Scrollen nachlaufen und danach nicht zurückrollen", () => {
    jest.useFakeTimers()
    // jest.setup.js meldet überall reduzierte Bewegung, dann gäbe es keinen Nachlauf
    jest.spyOn(window, "matchMedia").mockReturnValue({ matches: false } as MediaQueryList)
    try {
      jest.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
        () => ({ bottom: window.innerHeight - window.scrollY, height: 400 }) as DOMRect,
      )
      const { container } = render(<WohnungsGeschichte />)
      const weg = () => Number(container.querySelector<HTMLElement>('[style*="--weg"]')!.style.getPropertyValue("--weg"))
      const stellen: number[] = []
      for (let bild = 0; bild < 120; bild++) {
        act(() => {
          if (bild < 20) {
            window.scrollY += 8
            window.dispatchEvent(new Event("scroll"))
          }
          jest.advanceTimersByTime(16)
        })
        stellen.push(weg())
      }
      const ziel = 160 / (window.innerHeight - 400)
      expect(stellen[19]).toBeLessThan(ziel)
      expect(Math.max(...stellen)).toBeCloseTo(ziel, 3)
      expect(stellen.at(-1)).toBeCloseTo(ziel, 3)
    } finally {
      jest.useRealTimers()
    }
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
