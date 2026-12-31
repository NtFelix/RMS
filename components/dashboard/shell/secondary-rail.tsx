"use client"

import Link from "next/link"
import { useLayoutEffect } from "react"
import { createPortal } from "react-dom"
import { cn } from "@/lib/utils"
import { RAIL_STAT_STACKED_CLASS } from "@/components/dashboard/dashboard-layout-classes"
import { useSecondaryRailActions, useSecondaryRailHost } from "./secondary-rail-context"

/**
 * Content of the contextual secondary rail of a page. Portals into the host of the shell and registers itself
 * while mounted, so the shell shows the column. Without a shell the children render inline.
 */
export function SecondaryRail({
  title,
  action,
  children,
  className,
}: {
  /** Name of the page: heading for screen readers (the head of the rail shows the organisation switch). */
  title?: string
  action?: React.ReactNode
  children: React.ReactNode
  className?: string
}) {
  // Narrow contexts: the rail content does not re-render when the drawer opens or closes
  const shell = useSecondaryRailHost()
  const registerRail = useSecondaryRailActions()?.registerRail

  // Layout effect: the column appears in the same frame as the page, not one frame later.
  useLayoutEffect(() => registerRail?.(), [registerRail])

  // Kopf: Organisations-Wechsler statt Titel; der Seitenname bleibt als Überschrift für Screenreader
  const header = (
    <>
      {title && <h2 className="sr-only">{title}</h2>}
      {(shell?.orgSwitch || action) && (
        <div className="flex h-shell-bar shrink-0 items-center justify-between gap-2 pl-shell-bar-inset pr-shell-bar-inset">
          {shell?.orgSwitch}
          {action}
        </div>
      )}
    </>
  )

  if (!shell) return <>{header}{children}</>
  if (!shell.hostNode) return null

  return createPortal(
    <>
      {header}
      <div className={cn("flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-3", className)}>{children}</div>
    </>,
    shell.hostNode,
  )
}

export function RailSection({
  label,
  action,
  children,
  className,
}: {
  label?: string
  action?: React.ReactNode
  children: React.ReactNode
  className?: string
}) {
  return (
    <section className={cn("flex flex-col gap-1", className)}>
      {(label || action) && (
        <div className="flex h-6 items-center justify-between gap-2 px-2">
          <h3 className="truncate text-xs font-medium text-muted-foreground">{label}</h3>
          {action}
        </div>
      )}
      {children}
    </section>
  )
}

type RailNavItemProps = {
  icon?: React.ElementType
  label: string
  active?: boolean
  count?: number | string
  onClick?: () => void
  href?: string
  /** View-Transition-Typen des Links (nur mit href). */
  transitionTypes?: string[]
  className?: string
} & Omit<React.HTMLAttributes<HTMLElement>, "onClick" | "className" | "children">

export function RailNavItem({ icon: Icon, label, active, count, onClick, href, transitionTypes, className, ...rest }: RailNavItemProps) {
  const shell = useSecondaryRailActions()
  // In the drawer (< lg) a choice closes it again, so the result is visible right away.
  const handleClick = () => {
    onClick?.()
    shell?.setDrawerOpen(false)
  }
  const classes = cn(
    "flex h-8 max-md:h-11 w-full cursor-pointer items-center gap-2 rounded-md px-2 text-left text-sm transition-colors",
    active ? "bg-muted font-medium text-foreground" : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
    className,
  )
  const content = (
    <>
      {Icon && <Icon className="size-4 shrink-0" aria-hidden="true" />}
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {count !== undefined && <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{count}</span>}
    </>
  )

  if (href) {
    return (
      <Link href={href} transitionTypes={transitionTypes} onClick={handleClick} className={classes} aria-current={active ? "page" : undefined} {...rest}>
        {content}
      </Link>
    )
  }

  return (
    <button type="button" onClick={handleClick} className={classes} aria-pressed={active} {...rest}>
      {content}
    </button>
  )
}

/**
 * One KPI row. `inline` (default): label and value on one line, optional hint below.
 * `stacked`: icon and title on the first line (full width, no competition with the value), value with its
 * unit (e.g. "/ Jahr") on the second. Heights are fixed (16 + 4 + 24 px plus padding) so a skeleton can match them.
 */
export function RailStat({
  label,
  value,
  icon,
  hint,
  unit,
  layout = "inline",
}: {
  label: string
  value: React.ReactNode
  icon?: React.ReactNode
  hint?: React.ReactNode
  /** Only for layout="stacked": period or unit after the value, e.g. "/ Jahr". */
  unit?: React.ReactNode
  layout?: "inline" | "stacked"
}) {
  if (layout === "stacked") {
    return (
      <div className={RAIL_STAT_STACKED_CLASS}>
        <div className="flex h-4 items-center gap-2">
          {icon && <span className="flex shrink-0 text-muted-foreground [&_svg]:size-3.5">{icon}</span>}
          <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{label}</span>
        </div>
        <div className="flex h-6 items-baseline gap-1">
          <span className="text-base font-semibold tabular-nums">{value}</span>
          {unit && <span className="text-xs text-muted-foreground">{unit}</span>}
        </div>
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-0.5 px-3 py-2.5">
      <div className="flex items-center gap-2">
        {icon && <span className="flex shrink-0 text-muted-foreground [&_svg]:size-3.5">{icon}</span>}
        <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{label}</span>
        <span className="shrink-0 text-sm font-semibold tabular-nums">{value}</span>
      </div>
      {hint && <div className="text-xs text-muted-foreground">{hint}</div>}
    </div>
  )
}

/**
 * One measure as a thin bar (e.g. occupancy): label and value on one line, the share below. Sits right under the
 * rail title, above the sections, as its own card or as the last row of RailStats. Height is fixed (see RailMeterSkeleton in the page skeleton).
 */
export function RailMeter({
  label,
  value,
  valueLabel,
  embedded = false,
  className,
}: {
  label: string
  /** Share between 0 and 1. */
  value: number
  /** Text on the right, defaults to the rounded percentage. */
  valueLabel?: string
  /** As a row inside RailStats (no card of its own). */
  embedded?: boolean
  className?: string
}) {
  const share = Math.min(1, Math.max(0, value))
  const percent = Math.round(share * 100)
  return (
    <div
      // Die ganze Karte (Label, Wert, Balken) ist der Meter; ein natives <meter> hat keine Kinder und lässt sich nicht
      // browserübergreifend gleich gestalten.
      // react-doctor-disable-next-line react-doctor/prefer-tag-over-role
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      aria-valuetext={valueLabel ?? `${percent} %`}
      className={cn(
        "flex flex-col gap-1.5 px-3 py-2",
        !embedded && "mx-1 rounded-lg border border-border-subtle bg-surface-container",
        className,
      )}
    >
      <div className="flex items-baseline justify-between gap-2 text-xs">
        <span className="truncate text-muted-foreground">{label}</span>
        <span className="shrink-0 font-semibold tabular-nums">{valueLabel ?? `${percent} %`}</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden="true">
        <div
          className="h-full rounded-full bg-primary transition-[width] duration-500 ease-smooth motion-reduce:transition-none"
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  )
}

/** Compact KPI block: one card, one row per RailStat. */
export function RailStats({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-1 divide-y divide-border-subtle overflow-hidden rounded-lg border border-border-subtle bg-surface-container">
      {children}
    </div>
  )
}

/**
 * Placed in a generic loading state (e.g. the route group's loading.tsx): keeps the rail column as it was while the
 * real page (with or without a rail) loads, so the column changes in one step together with the page.
 */
export function SecondaryRailHold() {
  const registerHold = useSecondaryRailActions()?.registerHold
  useLayoutEffect(() => registerHold?.(), [registerHold])
  return null
}
