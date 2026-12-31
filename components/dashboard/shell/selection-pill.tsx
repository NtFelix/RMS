"use client"

import { forwardRef, useCallback, useEffect, useRef, useState } from "react"
import { X } from "lucide-react"
import { cn } from "@/lib/utils"

/**
 * Floating pill with the actions for the current table selection, centred at the bottom of the work area.
 * Render it as the last child of a `flex flex-col` page root that fills `main`: `mt-auto` keeps it at the bottom for short
 * tables, `sticky` for long ones. Geometry: 6px padding around 2rem actions plus 1px border, so the action radius
 * (16px) is concentric to the pill (outer 23px, inner 22px).
 */
export function SelectionPill({
  count,
  noun,
  onClear,
  children,
  className,
}: {
  count: number
  /** Singular and plural, e.g. ["Haus", "Häuser"]. */
  noun: [string, string]
  onClear: () => void
  children: React.ReactNode
  className?: string
}) {
  if (count === 0) return null

  return (
    <SelectionPillFrame count={count} noun={noun} onClear={onClear} className={className}>
      {children}
    </SelectionPillFrame>
  )
}

function SelectionPillFrame({
  count,
  noun,
  onClear,
  children,
  className,
}: {
  count: number
  noun: [string, string]
  onClear: () => void
  children: React.ReactNode
  className?: string
}) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const [fade, setFade] = useState({ left: false, right: false })

  // Auf schmalen Viewports scrollen die Aktionen seitlich; die Ränder blenden aus, solange es dort mehr gibt
  const updateFade = useCallback(() => {
    const el = scrollRef.current
    if (!el) return
    const left = el.scrollLeft > 1
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 1
    setFade((prev) => (prev.left === left && prev.right === right ? prev : { left, right }))
  }, [])

  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    updateFade()
    if (typeof ResizeObserver === "undefined") return
    const observer = new ResizeObserver(updateFade)
    observer.observe(el)
    return () => observer.disconnect()
  }, [updateFade])

  const mask =
    fade.left || fade.right
      ? `linear-gradient(to right, ${fade.left ? "transparent, black 16px" : "black"}, ${fade.right ? "black calc(100% - 16px), transparent" : "black"})`
      : undefined

  return (
    <div className={cn("pointer-events-none sticky bottom-0 z-20 mt-auto flex justify-center px-4 pb-4 max-md:pb-0", className)}>
      <div
        role="toolbar"
        aria-label="Aktionen für die Auswahl"
        className="pointer-events-auto flex min-w-0 max-w-full items-center gap-1 rounded-full border border-border-subtle bg-popover p-1.5 pl-4 max-sm:gap-0 max-sm:rounded-3xl text-popover-foreground shadow-lg animate-in fade-in slide-in-from-bottom-2 duration-200"
      >
        <span className="shrink-0 whitespace-nowrap text-sm font-medium tabular-nums" aria-live="polite">
          {count}
          <span className="max-sm:hidden"> {count === 1 ? noun[0] : noun[1]}</span>
          <span className="max-sm:sr-only"> ausgewählt</span>
        </span>
        <button
          type="button"
          onClick={onClear}
          aria-label="Auswahl aufheben"
          className="flex size-8 max-md:size-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <X className="size-4" />
        </button>
        <span className="mx-1 h-5 w-0 shrink-0 border-l border-border" aria-hidden="true" />
        <div
          ref={scrollRef}
          onScroll={updateFade}
          style={mask ? { maskImage: mask, WebkitMaskImage: mask } : undefined}
          className="flex min-w-0 items-center gap-1 overflow-x-auto overscroll-x-contain rounded-full max-sm:gap-0 max-sm:rounded-2xl [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {children}
        </div>
      </div>
    </div>
  )
}

type SelectionPillActionProps = {
  icon?: React.ElementType
  variant?: "default" | "destructive"
  children: React.ReactNode
} & React.ButtonHTMLAttributes<HTMLButtonElement>

/** Action inside the SelectionPill; on narrow viewports the actions scroll sideways instead of overflowing. */
export const SelectionPillAction = forwardRef<HTMLButtonElement, SelectionPillActionProps>(function SelectionPillAction(
  { icon: Icon, variant = "default", children, className, ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type="button"
      className={cn(
        "inline-flex h-8 max-md:h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-3 text-sm font-medium transition-colors",
        // Handy: Symbol über Beschriftung, damit alle Aktionen nebeneinander passen
        "max-sm:h-12 max-sm:min-w-12 max-sm:flex-col max-sm:justify-center max-sm:gap-1 max-sm:rounded-2xl max-sm:px-1.5 max-sm:text-[11px] max-sm:leading-none",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50",
        variant === "destructive" ? "text-destructive hover:bg-destructive/10" : "text-foreground hover:bg-muted",
        className,
      )}
      {...rest}
    >
      {Icon && <Icon className="size-4 shrink-0" aria-hidden="true" />}
      <span className="whitespace-nowrap">{children}</span>
    </button>
  )
})
