import { Suspense } from "react"
import Image from "next/image"
import { LOGO_URL } from "@/lib/constants"
import {
  FEATURE_FLAGGED_NAV_HREFS,
  SIDEBAR_MODULE_MAP,
  sidebarNavGroups,
} from "@/components/dashboard/sidebar-nav-config"
import { RailRouteColumnSkeleton, RailRouteTopBarSkeleton } from "@/components/dashboard/shell/rail-route-skeleton"
import {
  DASHBOARD_CONTAINER_CLASS,
  DASHBOARD_FRAME_CLASS,
  DASHBOARD_MAIN_CLASS,
  DASHBOARD_RAIL_CLASS,
  DASHBOARD_RAIL_FOOTER_CLASS,
  DASHBOARD_RAIL_LOGO_CLASS,
  DASHBOARD_RAIL_LOGO_TILE_CLASS,
  DASHBOARD_RAIL_NAV_CLASS,
  DASHBOARD_RAIL_NAV_ITEM_CLASS,
  DASHBOARD_RAIL_NAV_LABEL_HIDDEN_CLASS,
  DASHBOARD_RAIL_NAV_LIST_CLASS,
  DASHBOARD_RAIL_NAV_SIZES,
  DASHBOARD_RAIL_NAV_TILE_CLASS,
  DASHBOARD_ROOT_CLASS,
  MOBILE_TAB_COUNT,
  MOBILE_TAB_PREFERENCE,
} from "@/components/dashboard/dashboard-layout-classes"

// Static skeleton of the dashboard shell: icon rail (organisation, navigation groups, user), the rounded
// container and a placeholder page. It needs no request data and no client state, so it can be prerendered as the
// Suspense fallback of the dashboard layout (DashboardLayout itself no longer renders it while hydrating). The rail turns
// into the tab bar on phones by CSS only (shared classes), so it needs no switching in JavaScript.
// The secondary rail column (and the top bar) are only rendered on routes known to have a rail (rail-routes.ts).

// Only the leading entries every user sees (no module permission, no feature flag, not the organisation page):
// Dashboard and Suche. Which entries follow depends on the user (permissions, flags); showing a fixed set made the
// entries of the loaded rail move up or down (e.g. 67 px without "Organisation"). The remaining entries now only
// appear below the skeleton ones, none of them moves.
const isUnconditional = (href: string) =>
  !FEATURE_FLAGGED_NAV_HREFS.has(href) && !(href in SIDEBAR_MODULE_MAP)
const ALL_ITEMS = sidebarNavGroups.flatMap((group) => group.items)
const firstConditional = ALL_ITEMS.findIndex((item) => !isUnconditional(item.href))
const NAV_ITEMS = firstConditional === -1 ? ALL_ITEMS : ALL_ITEMS.slice(0, firstConditional)
// "Suche" only gets a tab for users who may see little else, so it is not among the certain ones
const SKELETON_TABS = new Set(
  NAV_ITEMS.map((item) => item.href).filter((href) => MOBILE_TAB_PREFERENCE.slice(0, MOBILE_TAB_COUNT).includes(href)),
)

export function DashboardLayoutSkeleton() {
  return (
    <div className={DASHBOARD_ROOT_CLASS} role="status" aria-busy="true" aria-label="Wird geladen">
      <aside className={DASHBOARD_RAIL_CLASS}>
        {/* Organisation switcher: the real logo, in the tile of the loaded rail's default (icons only) */}
        <div className={`${DASHBOARD_RAIL_LOGO_TILE_CLASS} ${DASHBOARD_RAIL_NAV_SIZES.iconsOnly.tile}`}>
          <div className={DASHBOARD_RAIL_LOGO_CLASS}>
            <Image src={LOGO_URL} alt="" fill className="object-cover" sizes="32px" unoptimized preload />
          </div>
        </div>

        <div className={`${DASHBOARD_RAIL_NAV_CLASS} overflow-hidden`}>
          {/* Default of the rail: icons only (the static skeleton cannot know the label preference) */}
          <div className={`${DASHBOARD_RAIL_NAV_SIZES.iconsOnly.list} ${DASHBOARD_RAIL_NAV_LIST_CLASS}`}>
            {NAV_ITEMS.map((item) => (
              <div key={item.href} className={`${DASHBOARD_RAIL_NAV_ITEM_CLASS} text-muted-foreground ${SKELETON_TABS.has(item.href) ? "" : "max-md:hidden"}`}>
                <span className={`${DASHBOARD_RAIL_NAV_TILE_CLASS} ${DASHBOARD_RAIL_NAV_SIZES.iconsOnly.tile}`}>
                  <item.icon className={`shrink-0 ${DASHBOARD_RAIL_NAV_SIZES.iconsOnly.icon}`} aria-hidden="true" />
                </span>
                <span className={`${DASHBOARD_RAIL_NAV_LABEL_HIDDEN_CLASS} font-medium`}>{item.railLabel ?? item.title}</span>
              </div>
            ))}
            {/* Tab bar on phones: empty places for the tabs that depend on the user, and "Mehr" */}
            {Array.from({ length: MOBILE_TAB_COUNT + 1 - SKELETON_TABS.size }, (_, i) => (
              <div key={i} className={`${DASHBOARD_RAIL_NAV_ITEM_CLASS} md:hidden`} />
            ))}
          </div>
        </div>

        {/* User menu: avatar */}
        <div className={DASHBOARD_RAIL_FOOTER_CLASS}>
          <div className="size-10 rounded-full bg-muted animate-pulse" />
        </div>
      </aside>

      <div className={DASHBOARD_FRAME_CLASS}>
        <div className={DASHBOARD_CONTAINER_CLASS}>
          {/* Auf Routen mit Rail: Spalte und Top-Bar in der Geometrie der geladenen Seite. Sonst bleibt main leer:
              welche Seite kommt, ist unbekannt, eine generische Form würde als dritter Ladezustand aufblitzen. */}
          <Suspense fallback={null}>
            <RailRouteColumnSkeleton />
          </Suspense>
          <main className={DASHBOARD_MAIN_CLASS}>
            <Suspense fallback={null}>
              <RailRouteTopBarSkeleton />
            </Suspense>
          </main>
        </div>
      </div>
    </div>
  )
}
