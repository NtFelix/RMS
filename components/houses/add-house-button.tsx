"use client";

import { Plus } from "lucide-react";
import { ToolbarPrimaryButton } from "@/components/dashboard/shell";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useOnboardingStore } from "@/hooks/use-onboarding-store";

export function AddHouseButton({ onAdd, canCreate }: { onAdd: () => void; canCreate: boolean }) {
  const button = (
    <ToolbarPrimaryButton
      id="create-object-btn"
      icon={Plus}
      aria-label="Haus hinzufügen"
      disabled={!canCreate}
      onClick={() => {
        useOnboardingStore.getState().completeStep('create-house-start');
        onAdd();
      }}
    >
      Neues Haus
    </ToolbarPrimaryButton>
  );

  if (canCreate) return button;

  // Disabled Buttons feuern keine Pointer-Events: Tooltip hängt am umgebenden span
  return (
    <TooltipProvider delayDuration={100}>
      <Tooltip>
        <TooltipTrigger asChild>
          <span className="inline-block cursor-not-allowed">{button}</span>
        </TooltipTrigger>
        <TooltipContent side="bottom" align="center" sideOffset={5}>
          Keine Berechtigung zum Erstellen
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
