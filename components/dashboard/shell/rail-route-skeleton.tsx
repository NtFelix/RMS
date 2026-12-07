"use client"

import { usePathname } from "next/navigation"
import { cn } from "@/lib/utils"
import { RAIL_COLUMN_CLASS, routeHasRail } from "./rail-routes"
import { ShellTopBarSkeleton } from "./page-skeleton"

/**
 * Parts of the shell skeleton that only routes with a secondary rail have: the rail column (>= lg) and the top bar.
 * With them the shell skeleton has the geometry of the page skeleton and of the loaded page, so the main area does
 * not shrink by the column width when the page arrives. Reads the pathname, so the static shell needs it wrapped in
 * Suspense (routes with unknown params); its fallback is the skeleton without these parts.
 */
export function RailRouteColumnSkeleton() {
  const pathname = usePathname()
  if (!routeHasRail(pathname)) return null
  return <div aria-hidden="true" className={cn(RAIL_COLUMN_CLASS, "hidden lg:flex")} />
}

export function RailRouteTopBarSkeleton() {
  const pathname = usePathname()
  if (!routeHasRail(pathname)) return null
  return <ShellTopBarSkeleton />
}
