"use client";

import { Plus } from "lucide-react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { ToolbarPrimaryButton } from "@/components/dashboard/shell";

export function AddTaskButton({ onAdd, canCreate }: { onAdd: () => void; canCreate: boolean }) {
  const button = (
    <ToolbarPrimaryButton
      id="create-task-btn"
      icon={Plus}
      aria-label="Aufgabe hinzufügen"
      disabled={!canCreate}
      onClick={onAdd}
    >
      Neue Aufgabe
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
