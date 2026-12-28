"use client"

import { ChevronsUpDown } from "lucide-react"
import { cn } from "@/lib/utils"
import { OrganisationMenuItems, useOrganisationSwitch } from "@/components/dashboard/sidebar-shared"
import { getActiveOrganisationLabel } from "@/components/dashboard/sidebar-utils"
import type { OrganisationItem } from "@/components/common/user-settings"
import { CustomDropdown } from "@/components/ui/custom-dropdown"

/**
 * Organisation switch at the top of the secondary rail: the active organisation as a button, the menu opens below.
 * The data comes from the shell (loaded once in the layout), so it does not reload with every page.
 */
export function OrganisationSwitch({
  organisations,
  currentOrgId,
  userId,
  zielPfad,
}: {
  organisations: OrganisationItem[]
  currentOrgId: string | null
  userId?: string
  zielPfad?: string
}) {
  const { switchOrganisation, isSwitching } = useOrganisationSwitch(currentOrgId, userId, zielPfad)
  const { name, subtitle } = getActiveOrganisationLabel(organisations, currentOrgId)

  return (
    <CustomDropdown
      align="start"
      className="w-60"
      trigger={
        <button
          type="button"
          aria-label="Organisation wechseln"
          title={`${name} (${subtitle}), Organisationen wechseln`}
          data-org-switcher-trigger
          className={cn(
            "flex h-8 min-w-0 max-w-full cursor-pointer items-center gap-1.5 rounded-full px-3 text-[15px] font-semibold tracking-tight outline-none transition-colors",
            "hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:bg-muted/60",
          )}
        >
          <span className="truncate">{name}</span>
          <ChevronsUpDown className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
        </button>
      }
    >
      <OrganisationMenuItems
        organisations={organisations}
        currentOrgId={currentOrgId}
        disabled={isSwitching}
        onSwitch={switchOrganisation}
      />
    </CustomDropdown>
  )
}
