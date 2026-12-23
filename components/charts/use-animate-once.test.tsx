import { act, renderHook } from "@testing-library/react";
import { useAnimateOnce } from "./use-animate-once";

// onAnimationEnd bestätigt das Ende erst im Microtask (siehe Hook-Kommentar)
const end = (result: { current: ReturnType<typeof useAnimateOnce> }) =>
  act(async () => {
    result.current.onAnimationEnd();
    await Promise.resolve();
  });


// Diese Tests prüfen die Animation selbst, also für Nutzer ohne reduzierte Bewegung (jest.setup.js meldet "reduce")
const setupMatchMedia = window.matchMedia;
beforeEach(() => {
  window.matchMedia = ((query: string) => ({ ...setupMatchMedia(query), matches: false })) as typeof window.matchMedia;
});
afterEach(() => {
  window.matchMedia = setupMatchMedia;
});

describe("useAnimateOnce", () => {
  it("animiert zunächst", () => {
    const { result } = renderHook(() => useAnimateOnce());
    expect(result.current.isAnimationActive).toBe(true);
  });

  it("schaltet die Animation nach dem ersten Animationsende ab", async () => {
    const { result } = renderHook(() => useAnimateOnce());
    await end(result);
    expect(result.current.isAnimationActive).toBe(false);
  });

  it("zählt ein Animationsende vor 'ready' (Platzhalterdaten) nicht", async () => {
    const { result, rerender } = renderHook(({ ready }) => useAnimateOnce(ready), {
      initialProps: { ready: false },
    });
    await end(result);
    expect(result.current.isAnimationActive).toBe(true);

    rerender({ ready: true });
    expect(result.current.isAnimationActive).toBe(true);
    await end(result);
    expect(result.current.isAnimationActive).toBe(false);
  });

  it("bleibt nach dem Ende aus, auch wenn sich ready ändert", async () => {
    const { result, rerender } = renderHook(({ ready }) => useAnimateOnce(ready), {
      initialProps: { ready: true },
    });
    await end(result);
    rerender({ ready: false });
    expect(result.current.isAnimationActive).toBe(false);
  });

  it("ignoriert ein Ende, auf das sofort ein neuer Start folgt (Effekt-Cleanup/Remount in recharts)", async () => {
    const { result } = renderHook(() => useAnimateOnce());
    await act(async () => {
      result.current.onAnimationStart();
      result.current.onAnimationEnd(); // Cleanup der alten Animation
      result.current.onAnimationStart(); // Effekt startet direkt neu
      await Promise.resolve();
    });
    expect(result.current.isAnimationActive).toBe(true);

    await end(result); // echtes Ende ohne Folgestart
    expect(result.current.isAnimationActive).toBe(false);
  });

  it("liefert stabile Callback-Referenzen bei gleichem ready", () => {
    const { result, rerender } = renderHook(() => useAnimateOnce(true));
    const first = result.current;
    rerender();
    expect(result.current.onAnimationEnd).toBe(first.onAnimationEnd);
    expect(result.current.onAnimationStart).toBe(first.onAnimationStart);
  });

  it("animiert bei prefers-reduced-motion gar nicht", () => {
    window.matchMedia = setupMatchMedia; // jest.setup.js: "(prefers-reduced-motion: reduce)" trifft zu
    const { result } = renderHook(() => useAnimateOnce());
    expect(result.current.isAnimationActive).toBe(false);
  });
});
