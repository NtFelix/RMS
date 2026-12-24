"use client";

import { FileText, FileInput, BookDashed, PlusCircle, ChevronDown, Plus } from "lucide-react";
import { ButtonWithTooltip } from "@/components/ui/button-with-tooltip";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { ToolbarPrimaryButton } from "@/components/dashboard/shell";
import { useOnboardingStore } from "@/hooks/use-onboarding-store";

const DEFAULT_TRIGGER_ID = "create-utility-bill-btn";

interface CreateAbrechnungDropdownProps {
  onBlankClick: () => void;
  onPreviousClick: () => void;
  onTemplateClick: () => void;
  className?: string;
  buttonText?: string;
  buttonVariant?: "default" | "outline" | "ghost" | "link";
  align?: "center" | "start" | "end";
  canCreate?: boolean;
  /** Als primäre Aktion der PageTopBar: Pill-Button in Leistenhöhe, auf dem Handy nur das Icon. */
  toolbar?: boolean;
  /** id des Auslösers (Onboarding zeigt darauf); `null`, wenn die Seite den Dropdown ein zweites Mal enthält. */
  triggerId?: string | null;
}

export function CreateAbrechnungDropdown({
  onBlankClick,
  onPreviousClick,
  onTemplateClick,
  className = "",
  buttonText = "Neue Abrechnung erstellen",
  buttonVariant,
  align = "end",
  canCreate = true,
  toolbar = false,
  triggerId = DEFAULT_TRIGGER_ID,
}: CreateAbrechnungDropdownProps) {
  const id = triggerId ?? undefined;
  // On opening, not on click: Enter and the arrow keys open the menu without a click event
  const handleOpenChange = (open: boolean) => {
    if (open) useOnboardingStore.getState().completeStep('create-bill-start');
  };

  const trigger = toolbar ? (
    <ToolbarPrimaryButton
      id={id}
      icon={Plus}
      disabled={!canCreate}
      className={className}
    >
      {buttonText}
    </ToolbarPrimaryButton>
  ) : (
    <ButtonWithTooltip
      id={id}
      className={className}
      variant={buttonVariant}
      disabled={!canCreate}
      tooltip="Keine Berechtigung zum Erstellen"
      showTooltip={!canCreate}
    >
      <PlusCircle className="mr-2 h-4 w-4" />
      {buttonText}
      <ChevronDown className="ml-2 h-4 w-4 opacity-50" />
    </ButtonWithTooltip>
  );

  // Ein deaktivierter Button löst keine Pointer-Events aus: der Hinweis hängt am umgebenden span (wie bei den anderen Seiten)
  if (toolbar && !canCreate) {
    return (
      <TooltipProvider delayDuration={100}>
        <Tooltip>
          <TooltipTrigger asChild>
            <span className="inline-block cursor-not-allowed">{trigger}</span>
          </TooltipTrigger>
          <TooltipContent side="bottom" align="center" sideOffset={5}>
            Keine Berechtigung zum Erstellen
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
    );
  }

  return (
    <DropdownMenu onOpenChange={handleOpenChange}>
      <DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
      <DropdownMenuContent id="utility-bill-dropdown-content" align={align} className="w-[280px]">
        <DropdownMenuItem
          onClick={() => {
            useOnboardingStore.getState().completeStep('create-bill-select');
            onBlankClick();
          }}
          className="flex items-start py-3"
        >
          <FileText className="mr-3 h-5 w-5 mt-0.5 text-muted-foreground" />
          <div className="flex-1">
            <div className="font-medium">Leere Abrechnung</div>
            <div className="text-xs text-muted-foreground mt-0.5">Mit leeren Feldern beginnen</div>
          </div>
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => {
            useOnboardingStore.getState().completeStep('create-bill-select');
            onPreviousClick();
          }}
          className="flex items-start py-3"
        >
          <FileInput className="mr-3 h-5 w-5 mt-0.5 text-muted-foreground" />
          <div className="flex-1">
            <div className="font-medium">Aus letzter Abrechnung</div>
            <div className="text-xs text-muted-foreground mt-0.5">Kopiert Daten der letzten Abrechnung</div>
          </div>
        </DropdownMenuItem>
        <DropdownMenuItem
          id="utility-bill-template-option"
          onClick={() => {
            useOnboardingStore.getState().completeStep('create-bill-select');
            onTemplateClick();
          }}
          className="flex items-start py-3"
        >
          <BookDashed className="mr-3 h-5 w-5 mt-0.5 text-muted-foreground" />
          <div className="flex-1">
            <div className="font-medium">Standard-Vorlage</div>
            <div className="text-xs text-muted-foreground mt-0.5">Vordefinierte Standardwerte verwenden</div>
          </div>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
