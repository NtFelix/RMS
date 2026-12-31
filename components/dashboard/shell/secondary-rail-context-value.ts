import { createContext } from "react"

// State of the contextual secondary rail. The shell owns one host element (always mounted); pages portal their
// rail content into it (see SecondaryRail), so the content never remounts when the viewport crosses `lg`.

export interface SecondaryRailContextValue {
  hostNode: HTMLElement | null
  setHostNode: (node: HTMLElement | null) => void
  /** True while at least one SecondaryRail is mounted; the shell shows the column only then. */
  hasRail: boolean
  /** Called by a mounted SecondaryRail; the returned function unregisters it. */
  registerRail: () => () => void
  /** Called by a generic loading state (SecondaryRailHold): keeps the column as it was until the page arrives. */
  registerHold: () => () => void
  /** Drawer state below `lg`. */
  drawerOpen: boolean
  setDrawerOpen: (open: boolean) => void
  /** Organisation switch for the head of the rail (built by the layout); null without one. */
  orgSwitch: React.ReactNode
  /** Fixed below the scrolling content of every rail (onboarding status); null without one. */
  footer: React.ReactNode
}

/** id of the rail host; the drawer toggle points at it via aria-controls. */
export const SECONDARY_RAIL_ID = "secondary-rail"

export const SecondaryRailContext = createContext<SecondaryRailContextValue | null>(null)

// Narrow parts of the same state, for consumers that need only them. The actions never change, so e.g. every
// RailNavItem (it only closes the drawer) no longer re-renders when the drawer opens or the column appears.
export type SecondaryRailActions = Pick<
  SecondaryRailContextValue,
  "setHostNode" | "registerRail" | "registerHold" | "setDrawerOpen"
>
export const SecondaryRailActionsContext = createContext<SecondaryRailActions | null>(null)

/** What the portal of SecondaryRail needs: the host element, the head and the foot of the rail. */
export type SecondaryRailHost = Pick<SecondaryRailContextValue, "hostNode" | "orgSwitch" | "footer">
export const SecondaryRailHostContext = createContext<SecondaryRailHost | null>(null)

// Fallback outside the shell (e.g. unit tests of pages): no rail, nothing to open.
export const NO_SHELL: SecondaryRailContextValue = {
  hostNode: null,
  setHostNode: () => {},
  hasRail: false,
  registerRail: () => () => {},
  registerHold: () => () => {},
  drawerOpen: false,
  setDrawerOpen: () => {},
  orgSwitch: null,
  footer: null,
}
