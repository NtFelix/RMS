import { TOUR_STEPS } from "@/constants/onboarding-steps"
import { useOnboardingStore } from "./use-onboarding-store"

const store = () => useOnboardingStore.getState()
const current = () => store().steps[store().currentStepIndex].id
const fetchMock = jest.fn()

beforeEach(() => {
  fetchMock.mockReset().mockResolvedValue({ ok: true })
  global.fetch = fetchMock as unknown as typeof fetch
  localStorage.clear()
  useOnboardingStore.setState({ isActive: false, currentStepIndex: 0, steps: TOUR_STEPS, userId: null, resume: null })
  store().configure({ userId: "user-1", allowedModules: null })
})

describe("useOnboardingStore", () => {
  it("schaltet nur beim aktuellen Schritt weiter", () => {
    store().completeStep("create-house-start")
    expect(store().isActive).toBe(false)

    store().startTour()
    store().completeStep("create-apartment-start")
    expect(current()).toBe("create-house-start")
    store().completeStep("create-house-start")
    expect(current()).toBe("create-house-form")
  })

  it("überspringt ganze Kapitel und geht kapitelweise zurück", () => {
    store().startTour()
    store().goToPreviousChapter()
    expect(current()).toBe("create-house-start")
    store().skipChapter()
    expect(current()).toBe("create-apartment-start")
    store().completeStep("create-apartment-start")
    store().goToPreviousChapter()
    expect(current()).toBe("create-house-start")
  })

  it("kehrt nach einem geschlossenen Formular zum Anfang des Kapitels zurück", () => {
    store().startTour()
    store().completeStep("create-house-start")
    store().returnToChapterStart()
    expect(current()).toBe("create-house-start")
  })

  it("setzt nach einem Neuladen beim Kapitel fort, aber nur für dieselbe Person", () => {
    store().startTour()
    store().skipChapter()
    store().completeStep("create-apartment-start")
    expect(JSON.parse(localStorage.getItem("onboarding-storage")!).state).toEqual({
      resume: { userId: "user-1", chapter: "wohnung" },
    })

    useOnboardingStore.setState({ isActive: false, currentStepIndex: 0 })
    store().startTour()
    expect(current()).toBe("create-apartment-start")

    useOnboardingStore.setState({ isActive: false, currentStepIndex: 0 })
    store().configure({ userId: "user-2", allowedModules: null })
    store().startTour()
    expect(current()).toBe("create-house-start")
  })

  it("beginnt von vorn, wenn das gemerkte Kapitel nicht mehr freigegeben ist", () => {
    useOnboardingStore.setState({ resume: { userId: "user-1", chapter: "haus" } })
    store().configure({ userId: "user-1", allowedModules: new Set(["mieter"]) })
    store().startTour()
    expect(current()).toBe("assign-tenant-start")
  })

  it("beginnt über die Einstellungen von vorn", () => {
    store().startTour()
    store().skipChapter()
    store().resetTour()
    expect(current()).toBe("create-house-start")
  })

  it("startet nicht, wenn es außer dem Abschluss nichts zu zeigen gibt", () => {
    store().configure({ userId: "user-1", allowedModules: new Set() })
    store().startTour()
    expect(store().isActive).toBe(false)
  })

  it("lässt die Schritte einer laufenden Tour unverändert", () => {
    store().startTour()
    store().configure({ userId: "user-1", allowedModules: new Set(["mieter"]) })
    expect(store().steps).toBe(TOUR_STEPS)
  })

  it.each(["stopTour", "finishTour"] as const)("%s beendet die Tour und merkt es auf dem Server", (action) => {
    store()[action]()
    expect(fetchMock).not.toHaveBeenCalled()

    store().startTour()
    store()[action]()
    expect(store()).toMatchObject({ isActive: false, currentStepIndex: 0, resume: null })
    expect(fetchMock).toHaveBeenCalledWith("/api/user/onboarding", { method: "POST" })
  })

  it("beendet die Tour mit dem letzten Schritt", () => {
    store().startTour()
    useOnboardingStore.setState({ currentStepIndex: TOUR_STEPS.length - 1 })
    store().completeStep("overview-open")
    expect(store().isActive).toBe(false)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it("bleibt bedienbar, wenn der Server den Abschluss nicht speichern kann", async () => {
    const error = jest.spyOn(console, "error").mockImplementation(() => {})
    fetchMock.mockResolvedValue({ ok: false, status: 500 })
    store().startTour()
    store().stopTour()
    await Promise.resolve()
    await Promise.resolve()
    expect(store().isActive).toBe(false)
    expect(error).toHaveBeenCalled()
    error.mockRestore()
  })
})
