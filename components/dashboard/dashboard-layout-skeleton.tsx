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
  DASHBOARD_RAIL_LOGO_TILE_CLASS,
  DASHBOARD_RAIL_NAV_ITEM_CLASS,
  DASHBOARD_RAIL_NAV_LABEL_HIDDEN_CLASS,
  DASHBOARD_RAIL_NAV_SIZES,
  DASHBOARD_RAIL_NAV_TILE_CLASS,
  DASHBOARD_ROOT_CLASS,
} from "@/components/dashboard/dashboard-layout-classes"

// Static skeleton of the dashboard shell: icon rail (organisation, navigation groups, user), the rounded
// container and a placeholder page. It needs no request data and no client state, so it can be prerendered as the
// Suspense fallback of the dashboard layout (DashboardLayout itself no longer renders it while hydrating). The geometry
// is the same on every viewport (the rail stays visible on phones), so it needs no responsive switching.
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

export function DashboardLayoutSkeleton() {
  return (
    <div className={DASHBOARD_ROOT_CLASS} role="status" aria-busy="true" aria-label="Wird geladen">
      <aside className={DASHBOARD_RAIL_CLASS}>
        {/* Organisation switcher: the real logo, in the tile of the loaded rail's default (icons only) */}
        <div className={`${DASHBOARD_RAIL_LOGO_TILE_CLASS} ${DASHBOARD_RAIL_NAV_SIZES.iconsOnly.tile}`}>
          <div className="relative size-8 overflow-hidden rounded-lg shadow-2xs">
            <Image src={LOGO_URL} alt="" fill className="rounded-lg object-cover" sizes="32px" unoptimized preload />
          </div>
        </div>

        <div className="mt-2 flex min-h-0 w-full flex-1 flex-col items-center overflow-hidden">
          {/* Default of the rail: icons only (the static skeleton cannot know the label preference) */}
          <div className={`flex flex-col items-center ${DASHBOARD_RAIL_NAV_SIZES.iconsOnly.list}`}>
            {NAV_ITEMS.map((item) => (
              <div key={item.href} className={`${DASHBOARD_RAIL_NAV_ITEM_CLASS} text-muted-foreground`}>
                <span className={`${DASHBOARD_RAIL_NAV_TILE_CLASS} ${DASHBOARD_RAIL_NAV_SIZES.iconsOnly.tile}`}>
                  <item.icon className={`shrink-0 ${DASHBOARD_RAIL_NAV_SIZES.iconsOnly.icon}`} aria-hidden="true" />
                </span>
                <span className={`${DASHBOARD_RAIL_NAV_LABEL_HIDDEN_CLASS} font-medium`}>{item.railLabel ?? item.title}</span>
              </div>
            ))}
          </div>
        </div>

        {/* User menu: avatar */}
        <div className="flex w-full shrink-0 flex-col items-center pt-2">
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
