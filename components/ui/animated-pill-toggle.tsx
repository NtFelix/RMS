"use client";

import { type LucideIcon } from "lucide-react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

interface AnimatedPillToggleTab<T extends string> {
  value: T;
  label: string;
  icon?: LucideIcon;
}

interface AnimatedPillToggleProps<T extends string> {
  tabs: AnimatedPillToggleTab<T>[];
  activeTab: T;
  onTabChange: (tab: T) => void;
  /** Muss je Seite eindeutig sein, sonst wandert der Indikator zwischen mehreren Pillen. */
  layoutId: string;
  className?: string;
  /** `sm` für Pillen innerhalb von Karten (z. B. Kennzahl-Umschalter). */
  size?: "default" | "sm";
  /** Macht die Pille für Screenreader als beschriftete Gruppe erkennbar. */
  ariaLabel?: string;
}

export function AnimatedPillToggle<T extends string>({
  tabs,
  activeTab,
  onTabChange,
  layoutId,
  className,
  size = "default",
  ariaLabel,
}: AnimatedPillToggleProps<T>) {
  return (
    <div
      role={ariaLabel ? "group" : undefined}
      aria-label={ariaLabel}
      className={cn(
        "flex items-center gap-1 bg-zinc-100/80 dark:bg-zinc-900/80 border border-zinc-200/30 dark:border-zinc-800/30 p-1 rounded-full relative w-full sm:w-fit max-w-full select-none z-0",
        className
      )}
    >
      {tabs.map((tab) => {
        const isActive = activeTab === tab.value;
        const Icon = tab.icon;
        return (
          <motion.button
            key={tab.value}
            layout
            type="button"
            aria-pressed={isActive}
            onClick={() => onTabChange(tab.value)}
            className={cn(
              "flex-1 sm:flex-initial flex items-center justify-center gap-2 rounded-full relative outline-none cursor-pointer font-medium transition-colors duration-300",
              size === "sm" ? "h-8 px-1 sm:px-4 text-xs" : "h-9 px-3 sm:px-6 text-sm",
              isActive
                ? "text-gray-900 dark:text-gray-100 font-semibold"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            {isActive && (
              <motion.div
                layoutId={layoutId}
                className="absolute inset-0 bg-white dark:bg-zinc-800 shadow-sm border border-zinc-200/10 dark:border-zinc-700/30 rounded-full -z-10"
                transition={{ type: "spring", stiffness: 380, damping: 30 }}
              />
            )}
            {Icon && <Icon className="size-4 shrink-0 transition-transform duration-300" />}
            <span>{tab.label}</span>
          </motion.button>
        );
      })}
    </div>
  );
}
