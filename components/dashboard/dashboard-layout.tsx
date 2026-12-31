"use client"

import type React from "react"
import { useCallback, useEffect, useRef } from "react"
import { usePathname } from "next/navigation"
import dynamic from "next/dynamic"
import {
  DASHBOARD_CONTAINER_CLASS,
  DASHBOARD_FRAME_CLASS,
  DASHBOARD_MAIN_CLASS,
  DASHBOARD_ROOT_CLASS,
} from "@/components/dashboard/dashboard-layout-classes"
import { PrimaryRail } from "@/components/dashboard/shell/primary-rail"
import { OrganisationSwitch } from "@/components/dashboard/shell/organisation-switch"
import { useSidebarOrganisations } from "@/components/dashboard/sidebar-shared"
// Direkt statt über das Barrel: sonst landen Toolbar, Top-Bar und Pille im Layout-Chunk jeder Dashboard-Seite
import { SecondaryRailProvider, useSecondaryRail } from "@/components/dashboard/shell/secondary-rail-context"
import { SECONDARY_RAIL_ID } from "@/components/dashboard/shell/secondary-rail-context-value"
import { routeHasRail } from "@/components/dashboard/shell/rail-routes"
import { OnboardingStatusContainer } from "@/components/onboarding/status-container"
import { cn } from "@/lib/utils"
import type { SidebarUserData } from "@/lib/server/user-data"
import { useAIChatStore } from "@/hooks/use-ai-chat-store"
import { useHydrated } from "@/hooks/use-hydrated"
import { useMediaQuery } from "@/hooks/use-media-query"

// One element for all renders, so the rails do not re-render with the layout
const ONBOARDING_STATUS = <OnboardingStatusContainer />

const SupportLauncher = dynamic(
  () => import("@/components/support/support-launcher").then((mod) => mod.SupportLauncher),
  { ssr: false },
)

export function DashboardLayout({
  children,
  sidebarData,
  hinweis,
}: {
  children: React.ReactNode
  sidebarData: SidebarUserData
  /** Strip above the container, outside the scroll area, so pages keep their own height. */
  hinweis?: React.ReactNode
}) {
  // Only the push margin waits for hydration (persisted store, media query); the shell renders on the server
  const mounted = useHydrated()
  const isMobile = useMediaQuery("(max-width: 767px)")
  const { isOpen, displayMode } = useAIChatStore()
  const isPushMode = mounted && isOpen && displayMode === 'push' && !isMobile
  // Loaded once here, not per page: the switch in the head of the rail remounts with every page
  const { organisations, currentOrgId } = useSidebarOrganisations(sidebarData.user?.id)

  return (
    <SecondaryRailProvider
        orgSwitch={
          <OrganisationSwitch organisations={organisations} currentOrgId={currentOrgId} userId={sidebarData.user?.id} />
        }
        footer={ONBOARDING_STATUS}
      >
        <div className={DASHBOARD_ROOT_CLASS}>
          <PrimaryRail sidebarData={sidebarData} />

          <div className={cn(
            DASHBOARD_FRAME_CLASS,
            // Push mode: shift content by adding right margin matching sidebar width
            isPushMode && "md:mr-[450px]",
            hinweis && "flex flex-col"
          )}>
            {hinweis}
            <ShellContainer>{children}</ShellContainer>
          </div>

          <SupportLauncher />
        </div>
      </SecondaryRailProvider>
  )
}

// Rounded container with the contextual secondary rail (host of the portals of SecondaryRail) and the main area.
// Below `lg` the host is a drawer over the main area; it is the same element, so portaled content never remounts.
function ShellContainer({ children }: { children: React.ReactNode }) {
  const { setHostNode, hasRail, drawerOpen, setDrawerOpen } = useSecondaryRail()
  const pathname = usePathname()
  // On routes with a rail the column is there from the first render, before the page's rail registers (portal)
  const showColumn = hasRail || routeHasRail(pathname)

  // Below `lg` the rail is a drawer; at `lg` and up a column, so an open drawer state must not survive the switch
  const isDrawerViewport = useMediaQuery("(max-width: 1023.98px)")
  useEffect(() => {
    setDrawerOpen(false)
  }, [pathname, isDrawerViewport, setDrawerOpen])

  // Fokus-Führung des Drawers (< lg): beim Öffnen in die Rail, beim Schließen zurück zum Toggle in der Top-Bar
  const asideRef = useRef<HTMLElement | null>(null)
  // Stabiler Ref-Callback: ein Inline-Callback würde bei jedem Render mit null und neu aufgerufen
  const setAsideNode = useCallback(
    (node: HTMLElement | null) => {
      asideRef.current = node
      setHostNode(node)
    },
    [setHostNode],
  )
  const wasOpen = useRef(false)
  useEffect(() => {
    const aside = asideRef.current
    if (!aside || !window.matchMedia("(max-width: 1023.98px)").matches) {
      wasOpen.current = drawerOpen
      return
    }
    if (drawerOpen) {
      aside.querySelector<HTMLElement>("a[href], button:not([disabled]), input, [tabindex]:not([tabindex='-1'])")?.focus()
    } else if (wasOpen.current) {
      const active = document.activeElement
      if (!active || active === document.body || aside.contains(active)) {
        document.querySelector<HTMLElement>(`[aria-controls="${SECONDARY_RAIL_ID}"]`)?.focus()
      }
    }
    wasOpen.current = drawerOpen
  }, [drawerOpen])

  useEffect(() => {
    if (!drawerOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      // An open menu inside the drawer (Radix calls preventDefault when it closes) takes Escape first
      if (e.key === "Escape" && !e.defaultPrevented) setDrawerOpen(false)
    }
    document.addEventListener("keydown", onKeyDown)
    return () => document.removeEventListener("keydown", onKeyDown)
  }, [drawerOpen, setDrawerOpen])

  return (
    <div className={DASHBOARD_CONTAINER_CLASS}>
      <aside
        ref={setAsideNode}
        id={SECONDARY_RAIL_ID}
        aria-label="Kontextnavigation"
        className={cn(
          "flex-col border-r border-border-subtle bg-surface-rail",
          showColumn ? "flex" : "hidden",
          // >= lg: fixed column next to main
          "lg:w-[248px] lg:shrink-0",
          // < lg: drawer over the main area; invisible while closed so it cannot take focus
          "max-lg:absolute max-lg:inset-y-0 max-lg:left-0 max-lg:z-30 max-lg:w-[248px] max-lg:max-w-[85%] max-lg:shadow-xl",
          "max-lg:transition-[transform,visibility] max-lg:duration-200 max-lg:ease-in-out motion-reduce:transition-none",
          drawerOpen ? "max-lg:translate-x-0" : "max-lg:invisible max-lg:-translate-x-full",
        )}
      />

      {hasRail && drawerOpen && (
        <button
          type="button"
          aria-label="Navigation schließen"
          tabIndex={-1}
          className="absolute inset-0 z-20 cursor-default bg-background/60 backdrop-blur-xs lg:hidden"
          onClick={() => setDrawerOpen(false)}
        />
      )}

      {/* Behind the open drawer the page is covered: inert keeps Tab and screen readers inside the drawer */}
      <main className={DASHBOARD_MAIN_CLASS} inert={drawerOpen && isDrawerViewport}>
        {children}
      </main>
    </div>
  )
}
