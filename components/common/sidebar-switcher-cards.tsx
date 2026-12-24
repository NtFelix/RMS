"use client"

import { PanelLeft, ChevronRight, CheckCircle2 } from "lucide-react"
import { cn } from "@/lib/utils"
import { useToast } from "@/hooks/use-toast"
import { useSidebarStore, SidebarPreference } from "@/hooks/use-sidebar-store"

interface SidebarSwitcherCardsProps {
  className?: string
}

const sidebarOptions = [
  {
    value: "expanded",
    label: "Ausgeklappt",
    icon: PanelLeft,
    description: "Immer ausgeklappt",
    subtitle: "Fest fixiert",
  },
  {
    value: "collapsed",
    label: "Eingeklappt",
    icon: ChevronRight,
    description: "Immer eingeklappt",
    subtitle: "Nur Symbole",
  },
] as const

export function SidebarSwitcherCards({ className }: SidebarSwitcherCardsProps) {
  const { preference, setPreference } = useSidebarStore()
  const { toast } = useToast()

  const handlePreferenceChange = (
    value: (typeof sidebarOptions)[number]["value"],
  ) => {
    setPreference(value)
    const selectedOption = sidebarOptions.find((opt) => opt.value === value)
    if (selectedOption) {
      toast({
        title: "Menüführung geändert",
        description: `${selectedOption.description} aktiviert.`,
        variant: "success",
      })
    }
  }

  return (
    // Maßgeblich ist die Breite der Karte: Nebeneinander passen die Optionen auf dem Handy und neben der
    // Einstellungsleiste auf dem Tablet nicht
    <div className={cn("@container", className)}>
      <div className="grid grid-cols-1 gap-2 @sm:grid-cols-2 @sm:gap-3">
        {sidebarOptions.map((option) => {
          const Icon = option.icon
          const isActive = preference === option.value

          return (
            <button
              key={option.value}
              type="button"
              onClick={() => handlePreferenceChange(option.value)}
              className={cn(
                "relative flex items-center gap-3 px-4 py-2.5 text-left @sm:flex-col @sm:justify-center @sm:p-5 @sm:text-center rounded-xl border-2 transition-all duration-200 cursor-pointer",
                "hover:scale-[1.02] active:scale-[0.98]",
                isActive
                  ? "border-primary bg-primary/5 shadow-xs"
                  : "border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900/20 hover:border-gray-300 dark:hover:border-gray-700",
              )}
              aria-label={`${option.description} auswählen`}
              aria-pressed={isActive}
            >
              {isActive && (
                <CheckCircle2
                  className="absolute right-4 top-1/2 -translate-y-1/2 @sm:right-3 @sm:top-3 @sm:translate-y-0 size-5 text-primary dark:text-foreground"
                  aria-hidden="true"
                  strokeWidth={2.5}
                />
              )}

              <Icon
                className={cn(
                  "size-5 shrink-0 @sm:size-8 transition-colors duration-200",
                  isActive ? "text-primary dark:text-foreground" : "text-muted-foreground",
                )}
                aria-hidden="true"
                strokeWidth={isActive ? 2.5 : 2}
              />

              <div className="flex min-w-0 flex-col pr-8 @sm:items-center @sm:gap-1 @sm:pr-0">
                <span
                  className={cn(
                    "text-sm font-semibold transition-colors duration-200",
                    isActive ? "text-primary dark:text-foreground" : "text-foreground",
                  )}
                >
                  {option.label}
                </span>
                <span
                  className={cn(
                    "text-xs transition-colors duration-200",
                    isActive ? "text-primary/70 dark:text-foreground/70" : "text-muted-foreground",
                  )}
                >
                  {option.subtitle}
                </span>
              </div>
            </button>
          )
        })}
      </div>
    </div>
  )
}
