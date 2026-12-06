"use client"

import type React from "react"
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react"
import { usePathname } from "next/navigation"
import dynamic from "next/dynamic"
import { DashboardLayoutSkeleton } from "@/components/dashboard/dashboard-layout-skeleton"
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
import { cn } from "@/lib/utils"
import type { SidebarUserData } from "@/lib/server/user-data"
import { TaskDndProvider } from "@/components/tasks/task-dnd-provider"
import { useAIChatStore } from "@/hooks/use-ai-chat-store"
import { useMediaQuery } from "@/hooks/use-media-query"

const emptySubscribe = () => () => {}
const DRAWER_TRANSITION_MS = 200

const SupportLauncher = dynamic(
  () => import("@/components/support/support-launcher").then((mod) => mod.SupportLauncher),
  { ssr: false },
)

export function DashboardLayout({
  children,
  sidebarData
}: {
  children: React.ReactNode
  sidebarData: SidebarUserData
}) {
  const mounted = useSyncExternalStore(emptySubscribe, () => true, () => false)
  const isMobile = useMediaQuery("(max-width: 767px)")
  // Selektor statt ganzem Store: enabledToolIds und Actions lösen keinen Layout-Render aus
  const isPushOpen = useAIChatStore((s) => s.isOpen && s.displayMode === 'push')
  const isPushMode = mounted && isPushOpen && !isMobile
  // Loaded once here, not per page: the switch in the head of the rail remounts with every page
  const { organisations, currentOrgId } = useSidebarOrganisations(sidebarData.user?.id)
  // Memoisiert: ein neues Element pro Render würde den Context-Value (useMemo im Provider) jedes Mal ungültig machen
  const orgSwitch = useMemo(
    () => <OrganisationSwitch organisations={organisations} currentOrgId={currentOrgId} userId={sidebarData.user?.id} />,
    [organisations, currentOrgId, sidebarData.user?.id],
  )

  // Render the CSS-only skeleton during hydration to prevent mismatches (same markup as the Suspense fallback)
  if (!mounted) {
    return <DashboardLayoutSkeleton />
  }

  return (
    <TaskDndProvider>
      <SecondaryRailProvider orgSwitch={orgSwitch}>
        <div className={DASHBOARD_ROOT_CLASS}>
          <PrimaryRail sidebarData={sidebarData} />

          <div className={cn(
            DASHBOARD_FRAME_CLASS,
            // Push mode: shift content by adding right margin matching sidebar width
            isPushMode && "md:mr-[450px]"
          )}>
            <ShellContainer>{children}</ShellContainer>
          </div>

          <SupportLauncher />
        </div>
      </SecondaryRailProvider>
    </TaskDndProvider>
  )
}

// Rounded container with the contextual secondary rail (host of the portals of SecondaryRail) and the main area.
// Below `lg` the host is a drawer over the main area; it is the same element, so portaled content never remounts.
function ShellContainer({ children }: { children: React.ReactNode }) {
  const { setHostNode, hasRail, drawerOpen, setDrawerOpen } = useSecondaryRail()
  const pathname = usePathname()

  useEffect(() => {
    setDrawerOpen(false)
  }, [pathname, setDrawerOpen])

  // Übergang des Drawers nur nach einem Umschalten (Toggle, Scrim, Escape, Routenwechsel), nicht dauerhaft: sonst animiert
  // `visibility` beim Überschreiten von `lg` mit und der Rail-Schatten blitzt kurz auf. "Während des Renderns" gesetzt,
  // damit Übergangs-Klassen und neue Position im selben Commit landen (ein Effekt käme einen Frame zu spät).
  const [prevDrawerOpen, setPrevDrawerOpen] = useState(drawerOpen)
  const [drawerAnimating, setDrawerAnimating] = useState(false)
  if (prevDrawerOpen !== drawerOpen) {
    setPrevDrawerOpen(drawerOpen)
    setDrawerAnimating(true)
  }
  useEffect(() => {
    if (!drawerAnimating) return
    // Dauer = max-lg:duration-200; Timer statt transitionend, weil bei >= lg gar kein Übergang läuft
    const timer = setTimeout(() => setDrawerAnimating(false), DRAWER_TRANSITION_MS + 50)
    return () => clearTimeout(timer)
  }, [drawerAnimating, drawerOpen])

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
      if (e.key === "Escape") setDrawerOpen(false)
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
          hasRail ? "flex" : "hidden",
          // >= lg: fixed column next to main
          "lg:w-[248px] lg:shrink-0",
          // < lg: drawer over the main area; invisible while closed so it cannot take focus
          "max-lg:absolute max-lg:inset-y-0 max-lg:left-0 max-lg:z-30 max-lg:w-[248px] max-lg:max-w-[85%] max-lg:shadow-xl",
          // Tailwind v4 setzt -translate-x-full als Property `translate` (nicht `transform`)
          drawerAnimating && "max-lg:transition-[translate,visibility] max-lg:duration-200 max-lg:ease-in-out motion-reduce:transition-none",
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

      <main className={DASHBOARD_MAIN_CLASS}>{children}</main>
    </div>
  )
}
