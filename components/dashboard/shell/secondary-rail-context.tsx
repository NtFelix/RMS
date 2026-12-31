"use client"

import { useCallback, useContext, useLayoutEffect, useMemo, useRef, useState } from "react"
import {
  NO_SHELL,
  SecondaryRailActionsContext,
  SecondaryRailContext,
  SecondaryRailHostContext,
  type SecondaryRailActions,
  type SecondaryRailContextValue,
  type SecondaryRailHost,
} from "./secondary-rail-context-value"

export function SecondaryRailProvider({
  children,
  orgSwitch = null,
  footer = null,
}: {
  children: React.ReactNode
  orgSwitch?: React.ReactNode
  footer?: React.ReactNode
}) {
  const [hostNode, setHostNode] = useState<HTMLElement | null>(null)
  const [railCount, setRailCount] = useState(0)
  const [hold, setHold] = useState({ count: 0, keepVisible: false })
  const [drawerOpen, setDrawerOpen] = useState(false)
  // Visibility of the column as last rendered. When a navigation hides the old page (its rail unregisters) and only
  // the generic loading state of the route group can be shown yet (route not prefetched), the hold keeps the column
  // as it was; it then changes together with the new page in one step instead of collapsing and reopening, which
  // would shift the whole main area by the rail width. Read only in registerHold (an effect), never during render.
  const lastHasRail = useRef(false)

  const registerRail = useCallback(() => {
    setRailCount((count) => count + 1)
    return () => setRailCount((count) => count - 1)
  }, [])

  const registerHold = useCallback(() => {
    // Runs in the hold's layout effect, before the shell's own layout effect updates lastHasRail: it still holds
    // the visibility from before this navigation.
    const keepVisible = lastHasRail.current
    setHold((h) => ({ count: h.count + 1, keepVisible: h.count === 0 ? keepVisible : h.keepVisible }))
    return () => setHold((h) => ({ count: h.count - 1, keepVisible: h.count > 1 && h.keepVisible }))
  }, [])

  const hasRail = railCount > 0 || (hold.count > 0 && hold.keepVisible)

  useLayoutEffect(() => {
    lastHasRail.current = hasRail
  })

  const value = useMemo<SecondaryRailContextValue>(
    () => ({ hostNode, setHostNode, hasRail, registerRail, registerHold, drawerOpen, setDrawerOpen, orgSwitch, footer }),
    [hostNode, hasRail, registerRail, registerHold, drawerOpen, orgSwitch, footer],
  )

  // State setters and register callbacks are stable: this value is created once
  const actions = useMemo<SecondaryRailActions>(
    () => ({ setHostNode, registerRail, registerHold, setDrawerOpen }),
    [registerRail, registerHold],
  )
  const host = useMemo<SecondaryRailHost>(() => ({ hostNode, orgSwitch, footer }), [hostNode, orgSwitch, footer])

  return (
    <SecondaryRailActionsContext.Provider value={actions}>
      <SecondaryRailHostContext.Provider value={host}>
        <SecondaryRailContext.Provider value={value}>{children}</SecondaryRailContext.Provider>
      </SecondaryRailHostContext.Provider>
    </SecondaryRailActionsContext.Provider>
  )
}

/** Only the stable actions (no re-render when the drawer or the column changes); null outside of a provider. */
export function useSecondaryRailActions() {
  return useContext(SecondaryRailActionsContext)
}

/** Host element, head and foot of the rail; null outside of a provider. */
export function useSecondaryRailHost() {
  return useContext(SecondaryRailHostContext)
}

/** The shell context, or null outside of a SecondaryRailProvider. */
export function useOptionalSecondaryRail() {
  return useContext(SecondaryRailContext)
}

export function useSecondaryRail(): SecondaryRailContextValue {
  return useContext(SecondaryRailContext) ?? NO_SHELL
}
