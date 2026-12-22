"use client"

import { FileText, FolderPlus, Lock, Plus, Upload } from "lucide-react"
import { useFeatureFlagEnabled } from "posthog-js/react"
import { ToolbarPrimaryButton } from "@/components/dashboard/shell"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"

interface CloudStorageAddButtonProps {
  onUpload: () => void
  onCreateFolder: () => void
  onCreateFile: () => void
  /** Speicher voll, nicht im Tarif oder Ordner nicht lesbar: statt des Menüs ein gesperrter Button mit Begründung */
  disabled?: boolean
  disabledMessage?: string
}

/** Primäre Aktion der Top-Bar: Dateien hochladen, Ordner oder Datei erstellen. */
export function CloudStorageAddButton({
  onUpload,
  onCreateFolder,
  onCreateFile,
  disabled = false,
  disabledMessage = "Speicherlimit erreicht oder nicht in Ihrem Tarif enthalten",
}: CloudStorageAddButtonProps) {
  const createFileEnabled = useFeatureFlagEnabled("create-file-option")

  if (disabled) {
    return (
      <TooltipProvider>
        <Tooltip delayDuration={0}>
          <TooltipTrigger asChild>
            <ToolbarPrimaryButton
              icon={Lock}
              aria-label="Hinzufügen"
              aria-disabled="true"
              className="cursor-not-allowed opacity-60"
            >
              Hinzufügen
            </ToolbarPrimaryButton>
          </TooltipTrigger>
          <TooltipContent side="bottom" className="max-w-[250px]">
            <p className="text-sm">{disabledMessage}</p>
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
    )
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <ToolbarPrimaryButton icon={Plus} aria-label="Hinzufügen">
          Hinzufügen
        </ToolbarPrimaryButton>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={onUpload}>
          <Upload className="mr-2 size-4" />
          Dateien hochladen
        </DropdownMenuItem>
        <DropdownMenuItem onClick={onCreateFolder}>
          <FolderPlus className="mr-2 size-4" />
          Ordner erstellen
        </DropdownMenuItem>
        {createFileEnabled && (
          <DropdownMenuItem onClick={onCreateFile}>
            <FileText className="mr-2 size-4" />
            Datei erstellen
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
