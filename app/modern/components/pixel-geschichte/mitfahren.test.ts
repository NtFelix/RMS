import { mitfahren } from "./mitfahren"

const scrolle = (y: number) => {
  window.scrollY = y
  window.dispatchEvent(new Event("scroll"))
}

describe("mitfahren", () => {
  let abmelden: () => void
  const melde = jest.fn<void, [number, number]>()
  const nachlauf = () => melde.mock.lastCall![1]
  // jest.setup.js meldet überall reduzierte Bewegung, dann gäbe es hier nichts zu prüfen
  const { matchMedia } = window
  const reduziert = (matches: boolean) => {
    window.matchMedia = jest.fn(() => ({ matches })) as unknown as typeof window.matchMedia
  }

  beforeEach(() => {
    jest.useFakeTimers()
    reduziert(false)
    window.scrollY = 0
    abmelden = mitfahren(melde)
  })

  afterEach(() => {
    abmelden()
    melde.mockClear()
    window.matchMedia = matchMedia
    jest.useRealTimers()
  })

  it("meldet sofort die Ruhelage auf 55 % der Fensterhöhe", () => {
    expect(melde.mock.calls).toEqual([[window.innerHeight * 0.55, 0]])
  })

  it("hängt beim Scrollen weich nach, kommt zur Ruhe und rechnet dann nicht weiter", () => {
    scrolle(600)
    jest.advanceTimersByTime(3000)
    const verlauf = melde.mock.calls.map(([, n]) => n)
    const schritte = verlauf.slice(1).map((n, i) => Math.abs(n - verlauf[i]))

    expect(Math.min(...verlauf)).toBeLessThan(-3)
    expect(Math.min(...verlauf)).toBeGreaterThanOrEqual(-window.innerHeight * 0.09)
    expect(Math.max(...verlauf)).toBe(0)
    // Ein einzelner großer Ruck darf nicht als Sprung ankommen
    expect(Math.max(...schritte)).toBeLessThan(3)
    expect(nachlauf()).toBe(0)
    expect(jest.getTimerCount()).toBe(0)

    // In die Gegenrichtung hängt sie auf der anderen Seite nach
    scrolle(0)
    jest.advanceTimersByTime(100)
    expect(nachlauf()).toBeGreaterThan(0)
  })

  it("lässt die Kapsel bei reduzierter Bewegung nicht nachhängen", () => {
    reduziert(true)
    scrolle(600)
    expect(jest.getTimerCount()).toBe(0)
    expect(nachlauf()).toBe(0)
  })

  it("hört nach dem Abmelden auf, auch mitten im Ausgleiten", () => {
    scrolle(600)
    jest.advanceTimersByTime(50)
    abmelden()
    melde.mockClear()
    expect(jest.getTimerCount()).toBe(0)
    scrolle(900)
    window.dispatchEvent(new Event("resize"))
    jest.advanceTimersByTime(500)
    expect(melde).not.toHaveBeenCalled()
  })
})
