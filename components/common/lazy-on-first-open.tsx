"use client"

import { useEffect, useState, useSyncExternalStore } from "react"

/**
 * Renders its children only once `open` has been true. After that they stay mounted, so closing animations
 * (Radix, framer-motion) keep running and the state of the window survives closing and reopening. Used for the
 * global windows of the dashboard: next/dynamic loads a chunk on the first render of the element, so a window that
 * is always rendered is loaded with every page, even if it is never opened.
 */
export function LazyOnFirstOpen({ open, children }: { open: boolean; children: React.ReactNode }) {
  const [seen, setSeen] = useState(open)
  // Derived during render instead of in an effect: the window mounts in the same commit as the open state
  if (open && !seen) setSeen(true)
  return seen || open ? <>{children}</> : null
}

const emptySubscribe = () => () => {}

/** False on the server and while hydrating, true afterwards. For state that is only known on the client (persisted stores). */
export function useHydrated() {
  return useSyncExternalStore(emptySubscribe, () => true, () => false)
}

type Loader = () => Promise<unknown>

/**
 * Loads the given chunks once the browser is idle after the first paint, so the first click on a frequently used
 * window does not wait for the network. Failures are ignored: the window loads again when it opens.
 */
export function usePreloadWhenIdle(loaders: readonly Loader[]) {
  useEffect(() => {
    const run = () => {
      for (const load of loaders) load().catch(() => {})
    }
    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(run, { timeout: 5000 })
      return () => window.cancelIdleCallback(id)
    }
    const id = window.setTimeout(run, 2000)
    return () => window.clearTimeout(id)
    // The loaders are module constants; running once per mount is intended
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
}
