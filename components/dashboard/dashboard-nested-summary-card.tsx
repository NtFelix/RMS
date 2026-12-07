import React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";

export interface DashboardNestedSummaryCardProps {
  href: string;
  title: string;
  value: React.ReactNode;
  description: string;
  icon: React.ReactNode;
  badge?: React.ReactNode;
  className?: string;
  innerClassName?: string;
  id?: string;
  arrowLabel?: string;
}

// Horizontal content inset measured from the inner card's outer edge:
// 1px border + 14px padding. The header uses the same inset so that the icon/title
// start exactly where the inner card's text starts, and the arrow ends where the inner content ends.
const CONTENT_INSET = "px-[15px]";

/**
 * Nested Summary Card for the Dashboard
 *
 * Architecture:
 * - Outer container: rounded frame (r=26px) with a tight 5px inset
 * - Header (above the inner card): icon + title on the left, bordered animated arrow on the right.
 *   Left/right padding matches the inner card's content inset, so everything lines up.
 * - Inner card (concentric radius 21px): value, optional badge and description
 * - Micro-interaction: on hover the arrow moves to the right (translate-x-0.5)
 */
export function DashboardNestedSummaryCard({
  href,
  title,
  value,
  description,
  icon,
  badge,
  className,
  innerClassName,
  id,
  arrowLabel,
}: DashboardNestedSummaryCardProps) {
  const cardId = id || `dashboard-summary-${title.replace(/\s+/g, "-").toLowerCase()}`;

  return (
    <Link
      href={href}
      id={cardId}
      aria-label={`${title}: ${value} - ${description}`}
      className={cn(
        "group relative flex flex-col h-full overflow-hidden select-none",
        "rounded-[1.625rem] p-[5px]",
        "bg-gray-100/80 dark:bg-[#1a1f26]",
        "border border-gray-200/90 dark:border-[#3C4251]/80",
        "shadow-2xs hover:shadow-md hover:border-gray-300 dark:hover:border-zinc-600",
        "transition-all duration-200 ease-out cursor-pointer",
        "focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
        className
      )}
    >
      {/* Header: icon + title (left), bordered arrow (right) */}
      <div className={cn("flex items-center justify-between gap-2 py-1.5 shrink-0", CONTENT_INSET)}>
        <div className="flex items-center gap-2 min-w-0 text-muted-foreground dark:text-zinc-400 group-hover:text-foreground dark:group-hover:text-zinc-200 transition-colors duration-200">
          <span className="shrink-0 [&_svg]:size-4" aria-hidden="true">
            {icon}
          </span>
          <span className="text-xs sm:text-[13px] font-medium leading-none truncate">{title}</span>
        </div>
        <div
          className="size-6 shrink-0 rounded-md border border-gray-200 dark:border-[#3C4251] bg-white/70 dark:bg-[#22272e]/70 flex items-center justify-center text-muted-foreground/70 dark:text-zinc-400 group-hover:text-foreground dark:group-hover:text-white group-hover:border-gray-300 dark:group-hover:border-zinc-500 transition-colors duration-200"
          aria-hidden="true"
          title={arrowLabel || `Zu ${title} navigieren`}
        >
          <ArrowRight className="size-3.5 transition-transform duration-200 ease-out group-hover:translate-x-0.5" />
        </div>
      </div>

      {/* Inner nested card (concentric radius: 26px - 5px = 21px) */}
      <div
        className={cn(
          "flex-1 flex flex-col justify-between p-3.5 rounded-[1.3125rem] min-h-0",
          "bg-white dark:bg-[#22272e]",
          "border border-gray-200/90 dark:border-[#3C4251]",
          "shadow-2xs group-hover:border-primary/20 group-hover:shadow-xs",
          "transition-all duration-200 ease-out",
          innerClassName
        )}
      >
        <div className="flex flex-wrap items-baseline gap-2 min-w-0">
          <span className="text-xl sm:text-2xl font-bold leading-none tracking-tight text-foreground dark:text-zinc-100 tabular-nums truncate">
            {value}
          </span>
          {badge && (
            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-muted dark:bg-zinc-800 text-muted-foreground dark:text-zinc-300 shrink-0">
              {badge}
            </span>
          )}
        </div>
        <p className="text-xs text-muted-foreground dark:text-zinc-400 line-clamp-1 font-medium">
          {description}
        </p>
      </div>
    </Link>
  );
}

/**
 * Skeleton loading state for DashboardNestedSummaryCard
 */
export function DashboardNestedSummaryCardSkeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "relative flex flex-col h-full overflow-hidden",
        "rounded-[1.625rem] p-[5px]",
        "bg-gray-100/60 dark:bg-[#1a1f26]/60",
        "border border-gray-200/60 dark:border-[#3C4251]/40",
        className
      )}
    >
      <div className={cn("flex items-center justify-between py-1.5 shrink-0", CONTENT_INSET)}>
        <Skeleton className="h-4 w-24" />
        <Skeleton className="size-6 rounded-md" />
      </div>
      <div className="flex-1 flex flex-col justify-between p-3.5 rounded-[1.3125rem] bg-white/70 dark:bg-[#22272e]/70 border border-gray-200/60 dark:border-[#3C4251]/40">
        <Skeleton className="h-7 w-20" />
        <Skeleton className="h-3 w-28" />
      </div>
    </div>
  );
}
