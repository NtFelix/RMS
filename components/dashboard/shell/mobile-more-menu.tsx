"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { Bell, ChevronDown, Ellipsis } from "lucide-react"
import { cn } from "@/lib/utils"
import { ROUTES } from "@/lib/constants"
import type { SidebarNavItemType } from "@/components/dashboard/sidebar-nav-config"
import {
  DASHBOARD_RAIL_NAV_ITEM_CLASS,
  DASHBOARD_RAIL_NAV_LABEL_CLASS,
  DASHBOARD_RAIL_NAV_SIZES,
  DASHBOARD_RAIL_NAV_TILE_ACTIVE_CLASS,
  DASHBOARD_RAIL_NAV_TILE_CLASS,
} from "@/components/dashboard/dashboard-layout-classes"
import { NotificationsPopoverBody } from "@/components/dashboard/sidebar-shared"
import { handleNavItemClick } from "@/components/dashboard/sidebar-utils"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet"

/** Last entry of the tab bar on phones: opens all navigation entries that have no tab of their own. */
export function MobileMoreMenu({
  items,
  isRouteActive,
  showLabel,
  openCommandMenu,
  showNotifications,
}: {
  items: SidebarNavItemType[]
  isRouteActive: (href: string) => boolean
  /** User setting, as for the other entries; without it the button keeps its aria-label. */
  showLabel: boolean
  openCommandMenu: (open: boolean) => void
  showNotifications: boolean
}) {
  const [open, setOpen] = useState(false)
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const containsActive = items.some((item) => isRouteActive(item.href))

  // Ab md gibt es die Leiste nicht mehr (Handy gedreht): offenes Blatt schließen, sonst bliebe nur sein Overlay stehen
  useEffect(() => {
    if (!open) return
    const desktop = window.matchMedia("(min-width: 768px)")
    const close = () => desktop.matches && setOpen(false)
    desktop.addEventListener("change", close)
    return () => desktop.removeEventListener("change", close)
  }, [open])

  if (items.length === 0 && !showNotifications) return null

  const handleClick = (event: React.MouseEvent, href: string) => {
    setOpen(false)
    // The search dialog opens after the sheet has let go of focus and scroll lock
    handleNavItemClick(event, href, (value) => window.setTimeout(() => openCommandMenu(value), 0))
  }

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <button
          type="button"
          aria-label="Weitere Bereiche öffnen"
          data-active={containsActive || open}
          className={cn(DASHBOARD_RAIL_NAV_ITEM_CLASS, "cursor-pointer active:scale-95 md:hidden")}
        >
          <span
            className={cn(
              DASHBOARD_RAIL_NAV_TILE_CLASS,
              containsActive || open
                ? DASHBOARD_RAIL_NAV_TILE_ACTIVE_CLASS
                : "text-muted-foreground",
            )}
          >
            <Ellipsis
              className={cn("shrink-0", DASHBOARD_RAIL_NAV_SIZES[showLabel ? "withLabels" : "iconsOnly"].icon)}
              aria-hidden="true"
            />
          </span>
          {showLabel && (
            <span
              className={cn(
                DASHBOARD_RAIL_NAV_LABEL_CLASS,
                containsActive ? "font-semibold text-foreground" : "font-medium text-muted-foreground",
              )}
            >
              Mehr
            </span>
          )}
        </button>
      </SheetTrigger>
      <SheetContent
        side="bottom"
        className="max-h-[85dvh] overflow-y-auto rounded-t-3xl p-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] md:hidden"
      >
        <SheetHeader className="mb-3 pl-8 text-left">
          <SheetTitle className="text-base">Weitere Bereiche</SheetTitle>
          <SheetDescription className="sr-only">Alle Bereiche ohne eigenen Platz in der unteren Leiste</SheetDescription>
        </SheetHeader>
        <nav aria-label="Weitere Bereiche" className="grid grid-cols-3 gap-2">
          {items.map((item) => {
            const active = isRouteActive(item.href)
            return (
              <Link
                key={item.href}
                href={item.href}
                prefetch={item.href === ROUTES.SEARCH ? false : undefined}
                aria-current={active ? "page" : undefined}
                onClick={(event) => handleClick(event, item.href)}
                className={cn(
                  "flex min-h-20 min-w-0 flex-col items-center justify-center gap-1.5 rounded-2xl px-1 text-xs font-medium",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  active
                    ? "bg-primary/10 text-primary dark:bg-primary/40 dark:text-primary-foreground"
                    : "bg-muted/60 text-foreground active:bg-muted",
                )}
              >
                <item.icon className="size-5 shrink-0" aria-hidden="true" />
                <span className="w-full truncate text-center">{item.title}</span>
              </Link>
            )
          })}
        </nav>
        {showNotifications && (
          <div className="mt-3 rounded-2xl bg-muted/60">
            <button
              type="button"
              aria-expanded={notificationsOpen}
              onClick={() => setNotificationsOpen((value) => !value)}
              className="flex h-12 w-full cursor-pointer items-center gap-3 px-4 text-sm font-medium"
            >
              <Bell className="size-5 shrink-0" aria-hidden="true" />
              <span className="flex-1 text-left">Benachrichtigungen</span>
              <ChevronDown
                className={cn("size-4 shrink-0 transition-transform", notificationsOpen && "rotate-180")}
                aria-hidden="true"
              />
            </button>
            {notificationsOpen && (
              <div className="p-4 pt-2">
                <NotificationsPopoverBody onNavigate={() => setOpen(false)} />
              </div>
            )}
          </div>
        )}
      </SheetContent>
    </Sheet>
  )
}
