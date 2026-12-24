import { act, render, screen } from "@testing-library/react"
import { TOUR_STEPS } from "@/constants/onboarding-steps"
import { useOnboardingStore } from "@/hooks/use-onboarding-store"
import { OnboardingTour } from "./onboarding-tour"

interface HighlightedStep {
  element?: HTMLElement
  allowPageInteraction?: boolean
  focus?: string
  popover: {
    title: string
    description: string
    progressText?: string
    showButtons: string[]
    nextBtnText?: string
    prevBtnText?: string
    onNextClick: () => void
    onPrevClick: () => void
  }
}

// driver.js only draws. What counts is which element and which text it gets, and what its buttons do
let shown: HighlightedStep | null = null
let config: { onCloseClick: () => void; onPopoverRender: (popover: { wrapper: HTMLElement }) => void }
jest.mock("driver.js", () => ({
  driver: (options: typeof config) => {
    config = options
    return {
      highlight: (step: HighlightedStep) => { shown = step },
      getActiveElement: () => shown?.element,
      destroy: () => { shown = null },
    }
  },
}))

let pathname = "/haeuser"
const push = jest.fn()
const router = { push }
jest.mock("next/navigation", () => ({ usePathname: () => pathname, useRouter: () => router }))

const store = () => useOnboardingStore.getState()
const currentId = () => store().steps[store().currentStepIndex].id
const fetchMock = jest.fn()

// Lets MutationObserver callbacks and the promises behind them run
const settle = (ms = 0) => act(async () => { await jest.advanceTimersByTimeAsync(ms) })

function add(html: string) {
  const host = document.createElement("div")
  host.innerHTML = html
  const element = host.firstElementChild as HTMLElement
  document.body.append(element)
  return element
}

async function startAt(id: string) {
  store().configure({ userId: "user-1", allowedModules: null })
  store().startTour()
  useOnboardingStore.setState({ currentStepIndex: TOUR_STEPS.findIndex((step) => step.id === id) })
  const view = render(<OnboardingTour />)
  await settle()
  return view
}

beforeEach(() => {
  jest.useFakeTimers()
  // jsdom has no layout: every element counts as visible unless it is hidden
  jest.spyOn(Element.prototype, "getClientRects").mockImplementation(function (this: Element) {
    return (this.hasAttribute("hidden") ? [] : [{}]) as unknown as DOMRectList
  })
  fetchMock.mockReset().mockResolvedValue({ ok: true })
  global.fetch = fetchMock as unknown as typeof fetch
  push.mockReset()
  pathname = "/haeuser"
  shown = null
  document.body.innerHTML = ""
  useOnboardingStore.setState({ isActive: false, currentStepIndex: 0, steps: TOUR_STEPS, resume: null })
})

afterEach(() => {
  jest.useRealTimers()
  jest.restoreAllMocks()
})

describe("OnboardingTour", () => {
  it("hebt den sichtbaren Knopf hervor und nennt den Fortschritt", async () => {
    add('<button id="create-object-btn" hidden></button>')
    const button = add('<button id="create-object-btn"></button>')
    await startAt("create-house-start")
    expect(shown?.element).toBe(button)
    expect(shown?.popover).toMatchObject({ title: "Haus anlegen", progressText: "1 von 6", showButtons: ["next", "close"] })

    act(() => shown?.popover.onNextClick())
    expect(currentId()).toBe("create-apartment-start")
  })

  it("führt über den Menüpunkt zur Seite des Schritts", async () => {
    pathname = "/dashboard"
    const entry = add('<a id="sidebar-nav-haeuser"></a>')
    await startAt("create-house-start")
    expect(shown?.element).toBe(entry)
    act(() => shown?.popover.onNextClick())
    expect(push).toHaveBeenCalledWith("/haeuser")
    expect(currentId()).toBe("create-house-start")
  })

  it("bleibt bedienbar, wenn die Seite keinen Menüpunkt hat", async () => {
    pathname = "/dashboard"
    await startAt("create-apartment-start")
    expect(shown?.element).toBeUndefined()
    expect(shown?.popover.nextBtnText).toBe("Seite öffnen")
    act(() => shown?.popover.onNextClick())
    expect(push).toHaveBeenCalledWith("/wohnungen")
  })

  it("erklärt einen fehlenden Knopf und nimmt ihn auf, sobald er da ist", async () => {
    await startAt("create-house-start")
    expect(shown).toBeNull()
    await settle(6000)
    expect(shown?.element).toBeUndefined()
    expect(shown?.popover.description).toContain("gerade nicht möglich")
    expect(shown?.popover.nextBtnText).toBe("Überspringen")

    const button = add('<button id="create-object-btn"></button>')
    await settle()
    expect(shown?.element).toBe(button)
    expect(shown?.popover.description).toContain("„Neues Haus“")
  })

  it("erklärt einen gesperrten Knopf und merkt, wenn er frei wird", async () => {
    const button = add('<button id="create-object-btn" disabled></button>') as HTMLButtonElement
    await startAt("create-house-start")
    expect(shown?.popover.description).toContain("gesperrt")
    button.disabled = false
    await settle()
    expect(shown?.popover.description).not.toContain("gesperrt")
  })

  it("lässt das Formular bedienbar und kehrt um, wenn es ohne Speichern geschlossen wird", async () => {
    const form = add('<div role="dialog" id="house-form-container" data-state="open"></div>')
    await startAt("create-house-form")
    expect(shown).toMatchObject({ element: form, allowPageInteraction: true, focus: "none" })
    expect(shown?.popover.showButtons).toEqual(["close"])

    form.dataset.state = "closed"
    await settle(600)
    expect(currentId()).toBe("create-house-start")
  })

  it("geht nach dem Speichern weiter, auch wenn sich das Formular gleich danach schließt", async () => {
    pathname = "/wohnungen"
    const form = add('<div role="dialog" id="wohnung-form-container" data-state="open"></div>')
    add('<button data-tour="apartment-meter"></button>')
    await startAt("create-apartment-form")
    act(() => store().completeStep("create-apartment-form"))
    form.dataset.state = "closed"
    await settle(600)
    form.remove()
    await settle(1000)
    expect(currentId()).toBe("create-meter-select")
    expect(shown?.popover.title).toBe("Zähler hinzufügen")
  })

  it("tritt zurück, solange ein Fenster offen ist, auch wenn es erst später aufgeht", async () => {
    pathname = "/betriebskosten"
    const form = add('<div role="dialog" id="utility-bill-form-container" data-state="open"></div>')
    await startAt("create-bill-form")
    act(() => store().completeStep("create-bill-form"))
    await settle(600)
    expect(shown).toMatchObject({ element: form, popover: { title: "Weiter nach dem Schließen" } })

    form.remove()
    await settle(1000)
    expect(shown?.popover.title).toBe("Das war die Einführung")

    const overview = add('<div role="dialog" data-state="open"></div>')
    await settle()
    expect(shown?.element).toBe(overview)
    overview.remove()
    await settle()
    expect(shown?.popover.title).toBe("Das war die Einführung")
  })

  it("beendet die Tour auf dem letzten Schritt und öffnet das Dashboard", async () => {
    await startAt("overview-open")
    act(() => shown?.popover.onNextClick())
    expect(push).toHaveBeenCalledWith("/dashboard")
    expect(store().isActive).toBe(false)
    expect(fetchMock).toHaveBeenCalledWith("/api/user/onboarding", { method: "POST" })
    expect(shown).toBeNull()
  })

  describe("Einführung beenden", () => {
    it("fragt im Popover nach, ohne eine zweite modale Ebene über das Formular zu legen", async () => {
      const form = add('<div role="dialog" id="tenant-form-container" data-state="open"></div>')
      await startAt("assign-tenant-form")
      act(() => config.onCloseClick())
      expect(shown?.element).toBe(form)
      expect(shown?.popover.title).toBe("Einführung beenden?")
      expect(screen.queryByRole("alertdialog")).toBeNull()

      act(() => shown?.popover.onPrevClick())
      await settle()
      expect(store().isActive).toBe(true)
      expect(shown?.popover.title).toBe("Mieterdaten eintragen")

      act(() => config.onCloseClick())
      act(() => shown?.popover.onNextClick())
      expect(store().isActive).toBe(false)
      expect(shown).toBeNull()
    })

    it("wartet nach „Weitermachen“ nicht auf ein Menü, das inzwischen zu ist", async () => {
      const menu = add('<div role="menu" id="utility-bill-dropdown-content" data-state="open"></div>')
      await startAt("create-bill-select")
      act(() => config.onCloseClick())
      menu.remove()
      act(() => shown?.popover.onPrevClick())
      expect(currentId()).toBe("create-bill-start")
    })
  })

  it("hält Klicks im Popover vom Formular fern, das sich sonst schließen würde", async () => {
    await startAt("create-house-start")
    const wrapper = add("<div><p>Text</p></div>")
    config.onPopoverRender({ wrapper })
    const outside = jest.fn()
    document.addEventListener("pointerdown", outside)
    wrapper.firstElementChild?.dispatchEvent(new Event("pointerdown", { bubbles: true }))
    document.removeEventListener("pointerdown", outside)
    expect(outside).not.toHaveBeenCalled()
    expect(wrapper).toHaveAttribute("data-dialog-ignore-interaction")
  })

  it("räumt beim Aushängen auf", async () => {
    add('<button id="create-object-btn"></button>')
    const { unmount } = await startAt("create-house-start")
    expect(shown).not.toBeNull()
    unmount()
    expect(shown).toBeNull()
  })
})
