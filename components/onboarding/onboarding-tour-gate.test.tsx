import { act, render, screen, waitFor } from "@testing-library/react"
import { useOnboardingStore } from "@/hooks/use-onboarding-store"
import { OnboardingTourGate } from "./onboarding-tour-gate"

// The tour itself (driver.js) is replaced by a marker that shows the props it gets
jest.mock("next/dynamic", () => () => {
  const Tour = ({ setupData }: { setupData?: object | null }) => (
    <div data-testid="tour" data-wizard={String(Boolean(setupData))} />
  )
  return Tour
})

const fetchMock = jest.fn()
const reply = (body: unknown, ok = true) => Promise.resolve({ ok, statusText: ok ? "OK" : "Error", json: () => Promise.resolve(body) })

beforeEach(() => {
  fetchMock.mockReset()
  global.fetch = fetchMock as unknown as typeof fetch
  useOnboardingStore.setState({ isActive: false, currentStepIndex: 0, resume: null })
  Object.defineProperty(window, "innerWidth", { configurable: true, value: 1280 })
})

describe("OnboardingTourGate", () => {
  it("lädt die Tour nicht, wenn Einrichtung und Tour abgeschlossen sind", async () => {
    fetchMock.mockImplementation((url: string) =>
      url === "/api/user/setup" ? reply({ setupCompleted: true }) : reply({ completed: true }),
    )
    render(<OnboardingTourGate userId="user-1" allowedModules={null} />)
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith("/api/user/onboarding", expect.objectContaining({ signal: expect.any(AbortSignal) })))
    expect(screen.queryByTestId("tour")).toBeNull()
  })

  it("zeigt den Einrichtungsassistenten, wenn die Einrichtung fehlt", async () => {
    fetchMock.mockImplementation(() => reply({ setupCompleted: false }))
    render(<OnboardingTourGate userId="user-1" allowedModules={null} />)
    expect(await screen.findByTestId("tour")).toHaveAttribute("data-wizard", "true")
    expect(fetchMock).not.toHaveBeenCalledWith("/api/user/onboarding", expect.anything())
  })

  it("startet die Tour, wenn sie noch nicht abgeschlossen ist", async () => {
    fetchMock.mockImplementation((url: string) =>
      url === "/api/user/setup" ? reply({ setupCompleted: true }) : reply({ completed: false }),
    )
    render(<OnboardingTourGate userId="user-1" allowedModules={null} />)
    expect(await screen.findByTestId("tour")).toHaveAttribute("data-wizard", "false")
    expect(useOnboardingStore.getState().isActive).toBe(true)
  })

  it("zeigt nur die Schritte der freigegebenen Module", async () => {
    fetchMock.mockImplementation((url: string) =>
      url === "/api/user/setup" ? reply({ setupCompleted: true }) : reply({ completed: false }),
    )
    render(<OnboardingTourGate userId="user-1" allowedModules={new Set(["mieter"])} />)
    await screen.findByTestId("tour")
    expect(useOnboardingStore.getState().steps[0].id).toBe("assign-tenant-start")
  })

  it("lädt die Tour, wenn sie später gestartet wird (Einstellungen), und lässt sie danach eingehängt", async () => {
    fetchMock.mockImplementation((url: string) =>
      url === "/api/user/setup" ? reply({ setupCompleted: true }) : reply({ completed: true }),
    )
    render(<OnboardingTourGate userId="user-1" allowedModules={null} />)
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2))
    expect(screen.queryByTestId("tour")).toBeNull()

    act(() => useOnboardingStore.getState().resetTour())
    const tour = screen.getByTestId("tour")
    act(() => useOnboardingStore.getState().stopTour())
    expect(screen.getByTestId("tour")).toBe(tour)
  })

  it("überspringt die Prüfung auf Telefonen", () => {
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 375 })
    render(<OnboardingTourGate userId="user-1" allowedModules={null} />)
    expect(fetchMock).not.toHaveBeenCalled()
    expect(screen.queryByTestId("tour")).toBeNull()
  })

  it("startet nichts, wenn der Status nicht geladen werden kann", async () => {
    const error = jest.spyOn(console, "error").mockImplementation(() => {})
    fetchMock.mockImplementation(() => reply({}, false))
    render(<OnboardingTourGate userId="user-1" allowedModules={null} />)
    await waitFor(() => expect(error).toHaveBeenCalled())
    expect(screen.queryByTestId("tour")).toBeNull()
    expect(useOnboardingStore.getState().isActive).toBe(false)
    error.mockRestore()
  })

  it("bricht die Anfrage beim Aushängen ab und startet danach nichts mehr", async () => {
    let signal: AbortSignal | undefined
    fetchMock.mockImplementation((_url: string, init?: RequestInit) => {
      signal = init?.signal ?? undefined
      return reply({ setupCompleted: false })
    })
    const { unmount } = render(<OnboardingTourGate userId="user-1" allowedModules={null} />)
    expect(signal?.aborted).toBe(false)
    unmount()
    expect(signal?.aborted).toBe(true)
    await act(async () => {})
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})
