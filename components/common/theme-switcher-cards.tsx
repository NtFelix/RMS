"use client"

import { useTheme } from "next-themes"
import { Sun, Moon, Monitor, CheckCircle2 } from "lucide-react"
import { cn } from "@/lib/utils"
import { useToast } from "@/hooks/use-toast"

interface ThemeSwitcherCardsProps {
  className?: string
}

const themeOptions = [
  {
    value: "light",
    label: "Hell",
    icon: Sun,
    description: "Heller Modus",
    subtitle: "Immer hell",
  },
  {
    value: "dark",
    label: "Dunkel",
    icon: Moon,
    description: "Dunkler Modus",
    subtitle: "Immer dunkel",
  },
  {
    value: "system",
    label: "Auto",
    icon: Monitor,
    description: "System-Modus",
    subtitle: "Folgt System",
  },
] as const

export function ThemeSwitcherCards({ className }: ThemeSwitcherCardsProps) {
  const { theme, setTheme } = useTheme()
  const { toast } = useToast()

  const handleThemeChange = (value: (typeof themeOptions)[number]["value"]) => {
    setTheme(value)
    const selectedTheme = themeOptions.find((opt) => opt.value === value)
    if (selectedTheme) {
      toast({
        title: "Design geändert",
        description: `${selectedTheme.description} aktiviert.`,
        variant: "success",
      })
    }
  }

  return (
    // Maßgeblich ist die Breite der Karte: Nebeneinander passen die Optionen auf dem Handy und neben der
    // Einstellungsleiste auf dem Tablet nicht
    <div className={cn("@container", className)}>
      <div className="grid grid-cols-1 gap-2 @sm:grid-cols-3 @sm:gap-3">
        {themeOptions.map((option) => {
          const Icon = option.icon
          const isActive = theme === option.value

          return (
            <button
              key={option.value}
              type="button"
              onClick={() => handleThemeChange(option.value)}
              className={cn(
                "relative flex items-center gap-3 px-4 py-2.5 text-left @sm:flex-col @sm:justify-center @sm:p-5 @sm:text-center rounded-xl border-2 transition-all duration-200",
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
                  className="absolute right-4 top-1/2 -translate-y-1/2 @sm:right-3 @sm:top-3 @sm:translate-y-0 h-5 w-5 text-primary dark:text-foreground"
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
