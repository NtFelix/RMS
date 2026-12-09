"use client"

import { useSyncExternalStore } from "react"

const emptySubscribe = () => () => {}

/**
 * `false` on the server and while hydrating, `true` from the first render after hydration (and right away in
 * components mounted later). For values the server cannot know (persisted stores, feature flags from the
 * browser cache, media queries): render the server value first, so hydration does not mismatch.
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  )
}
