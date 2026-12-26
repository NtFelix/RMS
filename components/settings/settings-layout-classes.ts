// Class strings shared by the real settings layout (SettingsLayoutClient, SettingsSidebar) and its
// Suspense fallback (SettingsLayoutSkeleton), so the skeleton keeps the geometry of the loaded layout.
// Below `md` there is no room for a column next to the content: the sidebar becomes a menu bar above it.

export const SETTINGS_LAYOUT_CLASS = "flex h-full flex-col gap-3 p-2 max-md:-mb-(--mobile-bottom-space) max-md:h-[calc(100%+var(--mobile-bottom-space))] max-md:pb-0 md:flex-row md:p-4"

export const SETTINGS_SIDEBAR_CLASS =
  "flex flex-col bg-white dark:bg-[#181818] relative border border-border/50 rounded-2xl shadow-xs max-md:max-h-full max-md:shrink-0 md:w-56"

// Below `md` the content scrolls under the floating navigation; the padding keeps the last buttons above it
// and above the AI button (`--mobile-bottom-space`, dashboard-layout-classes.ts).
export const SETTINGS_CONTENT_CLASS = "flex-1 overflow-y-auto min-h-0 min-w-0 p-2 max-md:pb-(--mobile-bottom-space) md:p-4"

/** Menu button of the sidebar below `md`. */
export const SETTINGS_MENU_BUTTON_CLASS = "flex h-11 w-full shrink-0 items-center gap-2.5 px-3.5 md:hidden"
