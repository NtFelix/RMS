// Class strings shared by DashboardLayout, PrimaryRail and DashboardLayoutSkeleton. The skeleton is the Suspense
// fallback of the dashboard layout, so it must keep the geometry of the real shell; sharing the strings keeps
// the two from drifting apart.
//
// Shell: `surface-outer` background, icon rail without a container on the left, and one rounded container
// (secondary rail + main area) next to it. The viewport does not scroll, only the parts inside the container do.

export const DASHBOARD_ROOT_CLASS = "flex h-dvh w-full max-w-full overflow-hidden bg-surface-outer max-md:relative max-md:flex-col max-md:[--mobile-nav-space:calc(4.5rem+max(0.75rem,env(safe-area-inset-bottom)))] max-md:[--mobile-bottom-space:var(--mobile-nav-space)] max-md:[body:has([data-ai-button])_&]:[--mobile-bottom-space:calc(var(--mobile-nav-space)+4.5rem)]"

// Below `md` the rail floats over the bottom edge (same element, laid out as a row): a glass pill with the tabs and a round
// glass button with the user menu next to it. The page scrolls underneath; `--mobile-nav-space` (root) is the height it
// covers. <main> and everything sticky at the bottom keep `--mobile-bottom-space`: the same height plus the AI button above
// it, as long as that one is shown (it is a sibling of the root, hence the `body:has`). Otherwise the button would lie on the
// actions of the selection pill and on the ⋮ of the last row. z-20: below the drawer of the secondary rail.
export const DASHBOARD_RAIL_CLASS =
  "flex h-full w-[60px] shrink-0 flex-col items-center py-2.5 max-md:pointer-events-none max-md:absolute max-md:inset-x-0 max-md:bottom-0 max-md:z-20 max-md:h-auto max-md:w-full max-md:flex-row max-md:justify-center max-md:gap-2 max-md:bg-linear-to-t max-md:from-surface-container/80 max-md:to-transparent max-md:px-3 max-md:pt-4 max-md:pb-[max(0.75rem,env(safe-area-inset-bottom))] max-md:items-center max-[22.5rem]:gap-1 max-[22.5rem]:px-2"

// Glass surface of the floating parts on phones; solid when the user asks for less transparency
const MOBILE_GLASS_CLASS =
  "max-md:pointer-events-auto max-md:rounded-full max-md:border max-md:border-black/[0.08] max-md:bg-popover/65 max-md:shadow-lg max-md:shadow-black/10 max-md:inset-shadow-2xs max-md:inset-shadow-white/60 max-md:backdrop-blur-lg max-md:backdrop-saturate-150 max-md:dark:border-white/15 max-md:dark:shadow-black/40 max-md:dark:inset-shadow-white/10 max-md:[@media(prefers-reduced-transparency:reduce)]:bg-popover"

// Rail with labels is a bit wider (from md on; on phones the pill gets higher instead, see the *_LABELS_CLASS below)
export const DASHBOARD_RAIL_LABELS_CLASS = "md:w-[68px]"

export const DASHBOARD_RAIL_ITEM_CLASS = "flex size-10 shrink-0 items-center justify-center rounded-xl"

// Navigation entry: a rounded rectangle tile around the icon (hover and active state), optionally with a small label
// below it (user setting, off by default). Without the label it is only the tile; the label stays for screen readers.
export const DASHBOARD_RAIL_NAV_ITEM_CLASS = "group flex shrink-0 flex-col items-center justify-center outline-none max-md:h-full max-md:min-w-0 max-md:flex-1 max-md:gap-0.5 max-md:rounded-full max-md:data-[active=true]:bg-foreground/[0.08]"

export const DASHBOARD_RAIL_NAV_ITEM_LABELS_CLASS = "md:w-16 md:gap-1 md:py-1"

// Square tile with a small fixed radius (the theme's rounded-lg is 16px and would turn it into a pill). Without labels
// (default) the tile and icon are a bit larger and the entries a bit further apart, so the icons alone are easy to hit
// and read; with labels the label adds the height, so tile and icon stay smaller.
export const DASHBOARD_RAIL_NAV_TILE_CLASS =
  "flex items-center justify-center rounded-[10px] group-focus-visible:ring-2 group-focus-visible:ring-ring max-md:h-6 max-md:w-10"

// Phones: the active state is the capsule around the whole entry, not the tile around the icon
export const DASHBOARD_RAIL_NAV_TILE_ACTIVE_CLASS =
  "bg-primary/10 text-primary dark:bg-primary/40 dark:text-primary-foreground max-md:bg-transparent max-md:dark:bg-transparent"

// Logo button (organisation switcher) on top of the rail: same tile shape and size as the navigation entries,
// transparent at rest, the navigation's hover tone on hover and while its menu is open.
export const DASHBOARD_RAIL_LOGO_TILE_CLASS =
  "flex shrink-0 cursor-pointer items-center justify-center rounded-[10px] outline-none max-md:hidden transition-colors duration-200 hover:bg-foreground/[0.07] data-[state=open]:bg-foreground/[0.07] focus-visible:ring-2 focus-visible:ring-ring"

// The logo inside that tile: a rounded square like the tiles (radius about the tile's 10px minus the inset), not a
// circle (the theme's rounded-lg is 16px, which turns 32px into a circle)
export const DASHBOARD_RAIL_LOGO_CLASS = "relative size-8 shrink-0 overflow-hidden rounded-[6px] shadow-2xs"

export const DASHBOARD_RAIL_NAV_SIZES = {
  iconsOnly: { list: "gap-1", tile: "size-11", icon: "size-[22px] max-md:size-6" },
  withLabels: { list: "gap-0.5", tile: "size-10", icon: "size-5" },
} as const

export const DASHBOARD_RAIL_NAV_LABEL_CLASS = "w-full truncate text-center text-[10px] leading-tight max-[22.5rem]:text-[9px] max-[22.5rem]:tracking-tight"

// Label of the rail without labels: only for screen readers. Not rendered on phones, where the aria-label of the entry
// names it: iOS uses the box of a visually hidden text as the VoiceOver target, and that box lay over the next entry.
export const DASHBOARD_RAIL_NAV_LABEL_HIDDEN_CLASS = "sr-only max-md:hidden"

// Scroll area and list of the entries: a column in the rail, a row in the pill. With labels the pill and the round user
// button are 4px higher; `--mobile-nav-space` is made for that height and leaves 4px more air without labels.
export const DASHBOARD_RAIL_NAV_CLASS =
  `mt-2 flex min-h-0 w-full flex-1 flex-col items-center max-md:mt-0 max-md:h-14 max-md:w-auto max-md:min-w-0 max-md:max-w-md max-md:flex-row max-md:p-1 ${MOBILE_GLASS_CLASS}`
export const DASHBOARD_RAIL_NAV_LABELS_CLASS = "max-md:h-15"
export const DASHBOARD_RAIL_NAV_LIST_CLASS = "flex flex-col items-center max-md:h-full max-md:w-full max-md:flex-row max-md:gap-0"
export const DASHBOARD_RAIL_FOOTER_CLASS =
  `flex w-full shrink-0 flex-col items-center gap-1 pt-2 max-md:size-14 max-md:justify-center max-md:pt-0 ${MOBILE_GLASS_CLASS}`
export const DASHBOARD_RAIL_FOOTER_LABELS_CLASS = "max-md:size-15 max-[22.5rem]:size-13"

/** Entries of the tab bar on phones: the first four of these the user may see; all others are under "Mehr". */
export const MOBILE_TAB_COUNT = 4
export const MOBILE_TAB_PREFERENCE = [
  "/dashboard", "/haeuser", "/mieter", "/finanzen", "/wohnungen", "/betriebskosten", "/todos", "/suche",
]

// Spacing between the container and the viewport edge: top and right only. Left the rail provides it, at the bottom
// the container ends flush with the viewport (no gap, square bottom corners, no bottom border).
export const DASHBOARD_FRAME_CLASS = "min-w-0 flex-1 pt-2 pr-2 max-md:min-h-0 max-md:p-0"

export const DASHBOARD_CONTAINER_CLASS =
  "relative flex h-full overflow-hidden rounded-t-shell border border-b-0 border-border-subtle bg-surface-container shadow-sm max-md:rounded-none max-md:border-0 max-md:shadow-none"

// Slim bar on top of the work area (PageTopBar and the page skeletons share it, so loading does not shift the content).
// box-content: the height is the bar's content box, the bottom border comes on top.
export const SHELL_BAR_CLASS =
  "box-content flex h-shell-bar shrink-0 items-center gap-2 border-b border-border-subtle pl-4 pr-shell-bar-inset"

export const DASHBOARD_MAIN_CLASS = "mobile-smooth-scroll relative min-w-0 flex-1 overflow-y-auto overflow-x-hidden max-md:scroll-pb-(--mobile-bottom-space) max-md:pb-(--mobile-bottom-space)"

// RailStat layout="stacked" and its skeleton row. Lives here, not in secondary-rail.tsx: that file is "use client", and
// a value imported from it into a server file (loading.tsx, skeleton.tsx) is a client reference, not the string.
export const RAIL_STAT_STACKED_CLASS = "flex flex-col gap-1 px-3 py-2.5"
