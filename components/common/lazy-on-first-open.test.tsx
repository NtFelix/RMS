import { act, cleanup, render, screen } from "@testing-library/react"
import { LazyOnFirstOpen, usePreloadWhenIdle } from "./lazy-on-first-open"

function Window() {
  return <div data-testid="window" />
}

describe("LazyOnFirstOpen", () => {
  it("rendert nichts, solange das Fenster nie offen war", () => {
    render(
      <LazyOnFirstOpen open={false}>
        <Window />
      </LazyOnFirstOpen>,
    )
    expect(screen.queryByTestId("window")).toBeNull()
  })

  it("hängt das Fenster im selben Render ein, in dem es geöffnet wird", () => {
    const { rerender } = render(
      <LazyOnFirstOpen open={false}>
        <Window />
      </LazyOnFirstOpen>,
    )
    rerender(
      <LazyOnFirstOpen open>
        <Window />
      </LazyOnFirstOpen>,
    )
    expect(screen.getByTestId("window")).toBeInTheDocument()
  })

  it("lässt das Fenster nach dem Schließen eingehängt (Schließ-Animation, Zustand bleibt)", () => {
    const { rerender } = render(
      <LazyOnFirstOpen open>
        <Window />
      </LazyOnFirstOpen>,
    )
    const node = screen.getByTestId("window")
    rerender(
      <LazyOnFirstOpen open={false}>
        <Window />
      </LazyOnFirstOpen>,
    )
    expect(screen.getByTestId("window")).toBe(node)
  })
})

describe("usePreloadWhenIdle", () => {
  function Preloader({ loaders }: { loaders: (() => Promise<unknown>)[] }) {
    usePreloadWhenIdle(loaders)
    return null
  }

  afterEach(() => {
    // Unmount first: the effect cleanup still needs the idle callback API
    cleanup()
    jest.useRealTimers()
    // @ts-expect-error cleanup of the test double
    delete window.requestIdleCallback
    // @ts-expect-error cleanup of the test double
    delete window.cancelIdleCallback
  })

  it("lädt erst, wenn der Browser untätig ist, und nur einmal", () => {
    let idle: (() => void) | undefined
    window.requestIdleCallback = jest.fn((cb: IdleRequestCallback) => {
      idle = () => cb({ didTimeout: false, timeRemaining: () => 50 })
      return 1
    })
    window.cancelIdleCallback = jest.fn()
    const load = jest.fn(() => Promise.resolve())

    const { rerender } = render(<Preloader loaders={[load]} />)
    expect(load).not.toHaveBeenCalled()
    act(() => idle?.())
    rerender(<Preloader loaders={[load]} />)
    expect(load).toHaveBeenCalledTimes(1)
  })

  it("fällt ohne requestIdleCallback auf einen Timer zurück und schluckt Ladefehler", async () => {
    jest.useFakeTimers()
    const load = jest.fn(() => Promise.reject(new Error("offline")))
    render(<Preloader loaders={[load]} />)
    await act(async () => {
      jest.advanceTimersByTime(2000)
    })
    expect(load).toHaveBeenCalledTimes(1)
  })

  it("bricht ab, wenn die Komponente vorher verschwindet", () => {
    window.requestIdleCallback = jest.fn(() => 7)
    window.cancelIdleCallback = jest.fn()
    const { unmount } = render(<Preloader loaders={[jest.fn()]} />)
    unmount()
    expect(window.cancelIdleCallback).toHaveBeenCalledWith(7)
  })
})
