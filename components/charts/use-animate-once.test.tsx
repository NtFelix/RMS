import { act, renderHook } from "@testing-library/react";
import { useAnimateOnce } from "./use-animate-once";

describe("useAnimateOnce", () => {
  it("animiert zunächst", () => {
    const { result } = renderHook(() => useAnimateOnce());
    expect(result.current.isAnimationActive).toBe(true);
  });

  it("schaltet die Animation nach dem ersten Animationsende ab", () => {
    const { result } = renderHook(() => useAnimateOnce());
    act(() => result.current.onAnimationEnd());
    expect(result.current.isAnimationActive).toBe(false);
  });

  it("zählt ein Animationsende vor 'ready' (Platzhalterdaten) nicht", () => {
    const { result, rerender } = renderHook(({ ready }) => useAnimateOnce(ready), {
      initialProps: { ready: false },
    });
    act(() => result.current.onAnimationEnd());
    expect(result.current.isAnimationActive).toBe(true);

    rerender({ ready: true });
    expect(result.current.isAnimationActive).toBe(true);
    act(() => result.current.onAnimationEnd());
    expect(result.current.isAnimationActive).toBe(false);
  });

  it("bleibt nach dem Ende aus, auch wenn sich ready ändert", () => {
    const { result, rerender } = renderHook(({ ready }) => useAnimateOnce(ready), {
      initialProps: { ready: true },
    });
    act(() => result.current.onAnimationEnd());
    rerender({ ready: false });
    expect(result.current.isAnimationActive).toBe(false);
  });

  it("liefert eine stabile onAnimationEnd-Referenz bei gleichem ready", () => {
    const { result, rerender } = renderHook(() => useAnimateOnce(true));
    const first = result.current.onAnimationEnd;
    rerender();
    expect(result.current.onAnimationEnd).toBe(first);
  });
});
