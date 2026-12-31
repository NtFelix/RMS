"use client"

import Link from "next/link"
import { Fragment } from "react"
import { PanelLeft } from "lucide-react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb"
import { SHELL_BAR_CLASS } from "@/components/dashboard/dashboard-layout-classes"
import { useSecondaryRail } from "./secondary-rail-context"
import { SECONDARY_RAIL_ID } from "./secondary-rail-context-value"

export interface PageBreadcrumb {
  /** Text, or e.g. a name that streams in later (Suspense with a placeholder). */
  label: React.ReactNode
  href?: string
  /** View-Transition-Typen des Links (next/link). */
  transitionTypes?: string[]
}

/** Only the current page (last crumb) has neither a link nor a plain text label. */
const breadcrumbKey = ({ href, label }: PageBreadcrumb) => href ?? (typeof label === "string" ? label : "current-page")

/**
 * Slim bar on top of the work area: breadcrumb on the left, table tools (filter, sort, search) and the primary
 * action on the right. Height and right inset follow the container radius, so the action in the corner is
 * concentric to it (see --spacing-shell-bar in globals.css).
 */
export function PageTopBar({
  breadcrumbs,
  tools,
  actions,
  className,
}: {
  breadcrumbs: PageBreadcrumb[]
  /** Toolbar controls (ToolbarFilterMenu, ToolbarSortMenu, ToolbarSearch …). */
  tools?: React.ReactNode
  actions?: React.ReactNode
  className?: string
}) {
  const { hasRail, drawerOpen, setDrawerOpen } = useSecondaryRail()
  // Below sm the tools leave no room for the breadcrumb: the toggle of the rail names the page instead
  const mobileTitle = tools ? breadcrumbs[breadcrumbs.length - 1]?.label : undefined

  return (
    <header
      className={cn(
        SHELL_BAR_CLASS,
        "group/topbar sticky top-0 z-10 bg-surface-container",
        className,
      )}
    >
      {hasRail && (
        <Button
          variant="ghost"
          size="icon"
          className={cn(
            "-ml-2 size-8 shrink-0 cursor-pointer rounded-full max-md:size-10 lg:hidden",
            mobileTitle && "max-sm:w-auto max-sm:min-w-10 max-sm:shrink max-sm:justify-start max-sm:gap-2 max-sm:px-3",
          )}
          aria-label="Navigation öffnen"
          aria-expanded={drawerOpen}
          aria-controls={SECONDARY_RAIL_ID}
          onClick={() => setDrawerOpen(!drawerOpen)}
        >
          <PanelLeft className="size-4" />
          {/* Weicht dem aufgeklappten Suchfeld */}
          {mobileTitle && (
            <span
              aria-hidden="true"
              className="min-w-0 truncate text-sm font-medium group-has-[input[type=search]]/topbar:hidden sm:hidden"
            >
              {mobileTitle}
            </span>
          )}
        </Button>
      )}

      {/* Below sm the tools take the space; the toggle next to it names the page */}
      <Breadcrumb className={cn("min-w-0", tools && "max-sm:hidden")}>
        <BreadcrumbList className="flex-nowrap gap-1.5 sm:gap-1.5">
          {breadcrumbs.map((crumb, index) => {
            const isLast = index === breadcrumbs.length - 1
            // Below sm only the page and its parent fit
            const isDistant = index < breadcrumbs.length - 2
            return (
              <Fragment key={breadcrumbKey(crumb)}>
                <BreadcrumbItem className={cn("min-w-0", isDistant && "max-sm:hidden")}>
                  {isLast ? (
                    <BreadcrumbPage className="truncate font-medium">{crumb.label}</BreadcrumbPage>
                  ) : crumb.href ? (
                    <BreadcrumbLink asChild className="truncate">
                      <Link href={crumb.href} transitionTypes={crumb.transitionTypes}>{crumb.label}</Link>
                    </BreadcrumbLink>
                  ) : (
                    <span className="truncate">{crumb.label}</span>
                  )}
                </BreadcrumbItem>
                {!isLast && <BreadcrumbSeparator className={cn(isDistant && "max-sm:hidden")} />}
              </Fragment>
            )
          })}
        </BreadcrumbList>
      </Breadcrumb>

      <div className="ml-auto flex min-w-0 items-center justify-end gap-2 max-sm:min-w-min max-sm:flex-1 max-sm:group-has-[input[type=search]]/topbar:min-w-0">
        {tools && <div className="flex min-w-0 items-center justify-end gap-0.5 max-sm:min-w-min max-sm:flex-1 max-sm:group-has-[input[type=search]]/topbar:min-w-0">{tools}</div>}
        {actions}
      </div>
    </header>
  )
}
