"use client"

import { useCallback, useRef, useState } from "react"
import { Upload } from "lucide-react"
import { cn } from "@/lib/utils"
import { useToast } from "@/hooks/use-toast"

interface CloudStorageDropZoneProps {
  onFiles: (files: File[]) => void
  /** Hochladen gesperrt (Speicher voll oder nicht im Tarif): Ablegen zeigt nur die Begründung */
  disabled?: boolean
  disabledMessage?: string
  className?: string
  children: React.ReactNode
}

function hasFiles(e: React.DragEvent) {
  return Array.from(e.dataTransfer?.types ?? []).includes("Files")
}

/**
 * Der ganze Arbeitsbereich nimmt Dateien per Drag & Drop an (früher nur die Upload-Karte über der Liste). Zeigt beim
 * Ziehen einen Rahmen; die Dateien gehen an `onFiles`, das den Upload-Dialog öffnet.
 */
export function CloudStorageDropZone({
  onFiles,
  disabled = false,
  disabledMessage,
  className,
  children,
}: CloudStorageDropZoneProps) {
  const { toast } = useToast()
  const [isDragging, setIsDragging] = useState(false)
  // Enter/Leave feuern auch für Kindelemente: der Zähler hält den Rahmen, solange die Maus im Bereich ist
  const dragCounter = useRef(0)

  const handleDragEnter = useCallback(
    (e: React.DragEvent) => {
      if (!hasFiles(e)) return
      e.preventDefault()
      dragCounter.current++
      if (!disabled) setIsDragging(true)
    },
    [disabled],
  )

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    if (!hasFiles(e)) return
    e.preventDefault()
    dragCounter.current = Math.max(0, dragCounter.current - 1)
    if (dragCounter.current === 0) setIsDragging(false)
  }, [])

  const handleDragOver = useCallback((e: React.DragEvent) => {
    if (!hasFiles(e)) return
    // Ohne preventDefault öffnet der Browser die abgelegte Datei
    e.preventDefault()
  }, [])

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      if (!hasFiles(e)) return
      e.preventDefault()
      dragCounter.current = 0
      setIsDragging(false)

      if (disabled) {
        toast({ variant: "destructive", description: disabledMessage })
        return
      }

      const files = Array.from(e.dataTransfer.files)
      if (files.length > 0) {
        onFiles(files)
        toast({ description: `${files.length} Datei${files.length > 1 ? "en" : ""} wird hochgeladen...` })
      }
    },
    [disabled, disabledMessage, onFiles, toast],
  )

  return (
    <div
      className={cn("relative flex min-h-full flex-col", className)}
      onDragEnter={handleDragEnter}
      onDragLeave={handleDragLeave}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
    >
      {children}
      {isDragging && (
        <div
          className="pointer-events-none absolute inset-3 z-30 flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-primary/50 bg-primary/5 text-primary backdrop-blur-[1px]"
          role="status"
        >
          <Upload className="size-8" aria-hidden="true" />
          <p className="text-sm font-medium">Dateien hier ablegen</p>
        </div>
      )}
    </div>
  )
}
