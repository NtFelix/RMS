"use client"

import { useRef, useState, useMemo } from "react"
import { cn } from "@/lib/utils"
import { ChevronDown, Search, Settings } from "lucide-react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import type { Tab } from "@/types/settings"
import { SETTINGS_MENU_BUTTON_CLASS, SETTINGS_SIDEBAR_CLASS } from "@/components/settings/settings-layout-classes"

const MENU_ID = "einstellungen-menue"

interface SettingsSidebarProps {
  tabs: Omit<Tab, 'content'>[]
}

export function SettingsSidebar({ tabs }: SettingsSidebarProps) {
  const pathname = usePathname()
  const activeTab = useMemo(() => {
    const segments = pathname.split("/")
    const index = segments.indexOf("einstellungen")
    return index !== -1 && segments[index + 1] ? segments[index + 1] : ""
  }, [pathname])
  const [searchQuery, setSearchQuery] = useState("")
  // Only below `md`, where the sidebar is a menu that opens above the content
  const [menuOpen, setMenuOpen] = useState(false)
  const menuButtonRef = useRef<HTMLButtonElement>(null)
  const currentTab = tabs.find((tab) => tab.value === activeTab)
  const CurrentIcon = currentTab?.icon ?? Settings

  const closeMenu = () => {
    if (!menuOpen) return
    setMenuOpen(false)
    setSearchQuery("")
    // The chosen link is hidden with the menu, so the focus would get lost
    menuButtonRef.current?.focus()
  }

  const filteredTabs = useMemo(
    () =>
      tabs.filter((tab) =>
        tab.label.toLowerCase().includes(searchQuery.toLowerCase()),
      ),
    [tabs, searchQuery],
  )

  const groupedTabs = useMemo(() => {
    const groups: { name?: string; items: Omit<Tab, 'content'>[] }[] = []
    const groupMap = new Map<string | undefined, Omit<Tab, 'content'>[]>()

    for (const tab of filteredTabs) {
      const g = tab.group
      let list = groupMap.get(g)
      if (!list) {
        list = []
        groupMap.set(g, list)
        groups.push({ name: g, items: list })
      }
      list.push(tab)
    }
    return groups
  }, [filteredTabs])

  return (
    <nav
      className={SETTINGS_SIDEBAR_CLASS}
      aria-label="Einstellungen"
      onKeyDown={(e) => {
        if (e.key === "Escape") closeMenu()
      }}
    >
      <button
        ref={menuButtonRef}
        type="button"
        className={cn(
          SETTINGS_MENU_BUTTON_CLASS,
          "cursor-pointer rounded-2xl text-sm font-medium",
          "focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-primary",
        )}
        aria-expanded={menuOpen}
        aria-controls={MENU_ID}
        onClick={() => (menuOpen ? closeMenu() : setMenuOpen(true))}
      >
        <CurrentIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="min-w-0 flex-1 truncate text-left">{currentTab?.label ?? "Einstellungen"}</span>
        <ChevronDown
          className={cn("h-4 w-4 shrink-0 text-muted-foreground transition-transform", menuOpen && "rotate-180")}
          aria-hidden="true"
        />
      </button>

      <div id={MENU_ID} className={cn("flex min-h-0 flex-1 flex-col", !menuOpen && "max-md:hidden")}>
        {/* Search */}
        <div className="relative z-10 p-3 pb-2">
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
            <input
              type="text"
              aria-label="Einstellungen durchsuchen"
              placeholder="Suchen..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className={cn(
                "w-full h-11 md:h-9 rounded-lg pl-8 pr-3 text-base md:text-sm",
                "bg-muted/50 border border-border/50",
                "placeholder:text-muted-foreground/60",
                "focus:outline-hidden focus:ring-2 focus:ring-primary focus:border-transparent",
              )}
            />
          </div>
        </div>

        {/* Tabs */}
        <div className="relative flex-1 pb-3 px-2 overflow-y-auto">
          <div className="space-y-3">
            {groupedTabs.map((grp, idx) => (
              <div key={grp.name || `group-${idx}`} className="space-y-0.5">
                {grp.name && (
                  <div className="px-2.5 pt-2 pb-1 text-[11px] font-bold text-muted-foreground/60 uppercase tracking-widest">
                    {grp.name}
                  </div>
                )}
                {grp.items.map((tab) => {
                  const isActive = activeTab === tab.value
                  return (
                    <Link
                      key={tab.value}
                      href={`/einstellungen/${tab.value}`}
                      onClick={closeMenu}
                      aria-current={isActive ? "page" : undefined}
                      className={cn(
                        "flex items-center gap-2.5 w-full h-11 md:h-9 rounded-lg px-2.5 text-sm font-medium no-underline transition-all duration-150 active:scale-[0.98]",
                        "focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
                        isActive
                          ? "bg-primary text-primary-foreground"
                          : "text-muted-foreground hover:bg-hover-bg hover:text-foreground",
                      )}
                    >
                      <tab.icon className="h-4 w-4 shrink-0" />
                      <span className="truncate">{tab.label}</span>
                    </Link>
                  )
                })}
              </div>
            ))}
          </div>

          {searchQuery && filteredTabs.length === 0 && (
            <p className="text-xs text-muted-foreground text-center pt-6">
              Keine Ergebnisse
            </p>
          )}
        </div>
      </div>
    </nav>
  )
}
