// Routes whose page renders a SecondaryRail (pages migrated to the new layout). Known up front, so the shell and
// its loading states can reserve the rail column before the page registers its rail (a portal, client only):
// otherwise the main area shrinks by the column width when the rail appears (layout shift on load).
// No "use client": also read by the static shell skeleton.
export const RAIL_ROUTES = ["/haeuser", "/betriebskosten", "/finanzen", "/wohnungen", "/objekte", "/mieter", "/mails", "/agenten", "/dateien", "/todos", "/kontakte", "/organisation", "/dashboard"] as const

export function routeHasRail(pathname: string | null | undefined): boolean {
  if (!pathname) return false
  return RAIL_ROUTES.some((route) => pathname === route || pathname.startsWith(route + "/"))
}

// Column of the rail at >= lg: the same classes as the host <aside> in ShellContainer (dashboard-layout.tsx; below
// lg it is a drawer that takes no space while closed). Keep both in step; dashboard-layout.test.tsx compares them.
export const RAIL_COLUMN_CLASS = "flex-col border-r border-border-subtle bg-surface-rail lg:w-[248px] lg:shrink-0"
