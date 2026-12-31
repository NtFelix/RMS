"use client"

import { useState } from "react"
import Link from "next/link"
import Image from "next/image"
import { Bell } from "lucide-react"
import { useFeatureFlagEnabled } from "posthog-js/react"
import { LOGO_URL, POSTHOG_FEATURE_FLAGS, ROUTES } from "@/lib/constants"
import { cn } from "@/lib/utils"
import type { SidebarNavItemType } from "@/components/dashboard/sidebar-nav-config"
import {
  DASHBOARD_RAIL_CLASS,
  DASHBOARD_RAIL_FOOTER_CLASS,
  DASHBOARD_RAIL_FOOTER_LABELS_CLASS,
  DASHBOARD_RAIL_LABELS_CLASS,
  DASHBOARD_RAIL_ITEM_CLASS,
  DASHBOARD_RAIL_LOGO_CLASS,
  DASHBOARD_RAIL_LOGO_TILE_CLASS,
  DASHBOARD_RAIL_NAV_CLASS,
  DASHBOARD_RAIL_NAV_ITEM_CLASS,
  DASHBOARD_RAIL_NAV_ITEM_LABELS_CLASS,
  DASHBOARD_RAIL_NAV_LABEL_CLASS,
  DASHBOARD_RAIL_NAV_LABEL_HIDDEN_CLASS,
  DASHBOARD_RAIL_NAV_LABELS_CLASS,
  DASHBOARD_RAIL_NAV_LIST_CLASS,
  DASHBOARD_RAIL_NAV_SIZES,
  DASHBOARD_RAIL_NAV_TILE_ACTIVE_CLASS,
  DASHBOARD_RAIL_NAV_TILE_CLASS,
  MOBILE_TAB_COUNT,
  MOBILE_TAB_PREFERENCE,
} from "@/components/dashboard/dashboard-layout-classes"
import {
  NOTIFICATIONS_POPOVER_CLASS,
  NotificationsPopoverBody,
  useSidebarFeatureFlags,
  useSidebarOrganisations,
  useVisibleNavGroups,
} from "@/components/dashboard/sidebar-shared"
import { getNavItemId, handleNavItemClick } from "@/components/dashboard/sidebar-utils"
import { UserSettings } from "@/components/common/user-settings"
import { MobileMoreMenu } from "@/components/dashboard/shell/mobile-more-menu"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import { useSidebarActiveState } from "@/hooks/use-active-state-manager"
import { useCommandMenu } from "@/hooks/use-command-menu"
import { useHydrated } from "@/hooks/use-hydrated"
import { useRailLabelsStore } from "@/hooks/use-rail-labels-store"
import type { SidebarUserData } from "@/lib/server/user-data"

const ACTIVE_ITEM_CLASS = "bg-primary/10 text-primary dark:bg-primary/40 dark:text-primary-foreground"
const INACTIVE_ITEM_CLASS = "text-muted-foreground hover:bg-primary/5 hover:text-foreground dark:hover:bg-accent/15"
// Navigation tile: the colours sit on the tile around the icon, the hover is triggered by the whole entry (label too)
const INACTIVE_TILE_CLASS = "text-muted-foreground group-hover:bg-foreground/[0.07] group-hover:text-foreground"

/**
 * Global navigation as a narrow icon rail without container: organisation, navigation groups, utilities. On phones the
 * same element floats at the bottom: a pill with four entries and "Mehr" for the others, next to it the user menu.
 */
export function PrimaryRail({ sidebarData }: { sidebarData: SidebarUserData }) {
  const { isRouteActive } = useSidebarActiveState()
  const { setOpen: setCommandMenuOpen } = useCommandMenu()
  const hydrated = useHydrated()
  const featureFlags = useSidebarFeatureFlags()
  const navGroups = useVisibleNavGroups(featureFlags, sidebarData)
  const { organisations, currentOrgId } = useSidebarOrganisations(sidebarData.user?.id)
  // Hidden until hydration ends, as on the server (flags are only known in the browser)
  const notificationCenterEnabled = useFeatureFlagEnabled(POSTHOG_FEATURE_FLAGS.NOTIFICATION_CENTER) && hydrated
  // Persisted preference: zustand renders the initial state (icons only) on the server and while hydrating
  const showLabels = useRailLabelsStore((state) => state.showLabels)

  const items = navGroups.flatMap((group) => group.items)
  const mobileTabs = new Set(
    MOBILE_TAB_PREFERENCE.filter((href) => items.some((item) => item.href === href)).slice(0, MOBILE_TAB_COUNT),
  )

  return (
    <TooltipProvider delayDuration={100} skipDelayDuration={300}>
      <aside className={cn(DASHBOARD_RAIL_CLASS, showLabels && DASHBOARD_RAIL_LABELS_CLASS)}>
        {/* Logo: leads to the dashboard. The organisation is switched at the top of the secondary rail. */}
        <Link
          href={ROUTES.HOME}
          aria-label="Mietevo, zum Dashboard"
          title="Zum Dashboard"
          className={cn(DASHBOARD_RAIL_LOGO_TILE_CLASS, DASHBOARD_RAIL_NAV_SIZES[showLabels ? "withLabels" : "iconsOnly"].tile)}
        >
          <span className={DASHBOARD_RAIL_LOGO_CLASS}>
            <Image src={LOGO_URL} alt="" fill className="object-cover" sizes="32px" unoptimized preload />
          </span>
        </Link>

        <nav
          aria-label="Hauptnavigation"
          className={cn(DASHBOARD_RAIL_NAV_CLASS, showLabels && DASHBOARD_RAIL_NAV_LABELS_CLASS, "overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden")}
        >
          {/* Eine durchgehende Liste ohne Gruppen; ohne sichtbare Beschriftung (Standard) nennt der title den Eintrag */}
          <div className={cn(DASHBOARD_RAIL_NAV_SIZES[showLabels ? "withLabels" : "iconsOnly"].list, DASHBOARD_RAIL_NAV_LIST_CLASS)}>
            {items.map((item) => (
              <RailLink
                key={item.href}
                item={item}
                isActive={isRouteActive(item.href) || !!item.activePaths?.some(isRouteActive)}
                showLabel={showLabels}
                hasMobileTab={mobileTabs.has(item.href)}
                openCommandMenu={setCommandMenuOpen}
              />
            ))}
            <MobileMoreMenu
              items={items.filter((item) => !mobileTabs.has(item.href))}
              isRouteActive={isRouteActive}
              showLabel={showLabels}
              openCommandMenu={setCommandMenuOpen}
              showNotifications={!!notificationCenterEnabled}
            />
          </div>
        </nav>

        <div className={cn(DASHBOARD_RAIL_FOOTER_CLASS, showLabels && DASHBOARD_RAIL_FOOTER_LABELS_CLASS)}>
          {notificationCenterEnabled && <NotificationsButton />}
          <UserSettings collapsed initialData={sidebarData} organisations={organisations} currentOrgId={currentOrgId} />
        </div>
      </aside>
    </TooltipProvider>
  )
}

function RailLink({
  item,
  isActive,
  showLabel,
  hasMobileTab,
  openCommandMenu,
}: {
  item: SidebarNavItemType
  isActive: boolean
  showLabel: boolean
  /** Shown in the tab bar on phones; the other entries are under "Mehr" there. */
  hasMobileTab: boolean
  openCommandMenu: (open: boolean) => void
}) {
  const sizes = DASHBOARD_RAIL_NAV_SIZES[showLabel ? "withLabels" : "iconsOnly"]
  const label = item.railLabel ?? item.title
  return (
    <Link
      href={item.href}
      // "Suche" öffnet das Befehlsmenü statt zu navigieren, ein Prefetch der Route wäre verschwendet
      prefetch={item.href === ROUTES.SEARCH ? false : undefined}
      id={getNavItemId(item.href)}
      title={item.title}
      aria-label={showLabel ? undefined : label}
      aria-current={isActive ? "page" : undefined}
      data-active={isActive}
      onClick={(e) => handleNavItemClick(e, item.href, openCommandMenu)}
      className={cn(DASHBOARD_RAIL_NAV_ITEM_CLASS, showLabel && DASHBOARD_RAIL_NAV_ITEM_LABELS_CLASS, "cursor-pointer active:scale-95", !hasMobileTab && "max-md:hidden")}
    >
      <span
        data-slot="rail-tile"
        className={cn(
          DASHBOARD_RAIL_NAV_TILE_CLASS,
          sizes.tile,
          // Colour changes are animated for the hover only: a transition on the active state made the previous entry
          // fade out (and the new one fade in) after a navigation, which looked like both being active for a moment.
          !isActive && "transition-colors duration-200",
          isActive ? DASHBOARD_RAIL_NAV_TILE_ACTIVE_CLASS : INACTIVE_TILE_CLASS,
        )}
      >
        <item.icon className={cn("shrink-0", sizes.icon)} aria-hidden="true" />
      </span>
      <span
        className={cn(
          showLabel ? DASHBOARD_RAIL_NAV_LABEL_CLASS : DASHBOARD_RAIL_NAV_LABEL_HIDDEN_CLASS,
          isActive
            ? "font-semibold text-foreground"
            : "font-medium text-muted-foreground transition-colors duration-200 group-hover:text-foreground",
        )}
      >
        {label}
      </span>
    </Link>
  )
}

function NotificationsButton() {
  const [open, setOpen] = useState(false)

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Tooltip>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            <button
              type="button"
              aria-label="Benachrichtigungen öffnen"
              className={cn(
                DASHBOARD_RAIL_ITEM_CLASS,
                // On phones the notifications are under "Mehr"
                "max-md:hidden",
                "cursor-pointer transition-colors active:scale-95",
                open ? ACTIVE_ITEM_CLASS : INACTIVE_ITEM_CLASS,
              )}
            >
              <Bell className="size-5" />
            </button>
          </PopoverTrigger>
        </TooltipTrigger>
        <TooltipContent side="right" className="font-medium">
          Benachrichtigungen
        </TooltipContent>
      </Tooltip>
      <PopoverContent side="right" align="end" sideOffset={12} className={NOTIFICATIONS_POPOVER_CLASS}>
        <NotificationsPopoverBody onNavigate={() => setOpen(false)} />
      </PopoverContent>
    </Popover>
  )
}
