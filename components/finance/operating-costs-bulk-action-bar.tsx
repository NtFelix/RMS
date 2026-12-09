"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Download, Loader2, Trash2 } from "lucide-react"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { SelectionPill, SelectionPillAction } from "@/components/dashboard/shell"
import { bulkDeleteNebenkosten } from "@/app/betriebskosten-actions"
import { toast } from "@/hooks/use-toast"
import { isoToGermanDate } from "@/utils/date-calculations"
import { isRechenbasis360 } from "@/utils/rechentage"
import { sumAllZaehlerValues } from "@/lib/zaehler-utils"
import type { OptimizedNebenkosten } from "@/types/optimized-betriebskosten"

const CURRENCY_FORMATTER = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" })

function formatCurrency(value: number | null | undefined) {
  if (value == null) return "-"
  return CURRENCY_FORMATTER.format(value)
}

// Helper function to properly escape CSV values
function escapeCsvValue(value: string | null | undefined): string {
  if (!value) return ""
  const stringValue = String(value)
  if (stringValue.includes(",") || stringValue.includes('"') || stringValue.includes("\n") || stringValue.includes("\r")) {
    return `"${stringValue.replace(/"/g, '""')}"`
  }
  return stringValue
}

interface OperatingCostsBulkActionBarProps {
  selectedItems: Set<string>
  nebenkosten: OptimizedNebenkosten[]
  onClearSelection: () => void
  canDelete?: boolean
}

/**
 * Aktionen für die ausgewählten Betriebskostenabrechnungen (Export als CSV, Löschen) als SelectionPill.
 * Letztes Kind der Seite: die Pille klebt am unteren Rand des Arbeitsbereichs, der Dialog ist ein Portal.
 */
export function OperatingCostsBulkActionBar({
  selectedItems,
  nebenkosten,
  onClearSelection,
  canDelete = true,
}: OperatingCostsBulkActionBarProps) {
  const router = useRouter()
  const [showConfirm, setShowConfirm] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)

  const handleBulkDelete = async () => {
    if (!selectedItems.size) {
      toast({
        title: "Aktion nicht möglich",
        description: "Keine Betriebskostenabrechnungen zum Löschen ausgewählt.",
        variant: "destructive",
      })
      return
    }

    setIsDeleting(true)
    const selectedIds = Array.from(selectedItems)

    try {
      const result = await bulkDeleteNebenkosten(selectedIds)

      if (result.success) {
        toast({
          title: "Erfolg",
          description: `Erfolgreich ${selectedItems.size} Betriebskostenabrechnung${selectedItems.size > 1 ? "en" : ""} gelöscht.`,
          variant: "success",
        })
        onClearSelection()
        router.refresh()
      } else {
        toast({
          title: "Fehler",
          description: result.message || "Fehler beim Löschen der Betriebskostenabrechnungen",
          variant: "destructive",
        })
      }
    } catch (error) {
      console.error("Error during bulk delete:", error)
      toast({
        title: "Fehler",
        description: "Ein unerwarteter Fehler ist aufgetreten.",
        variant: "destructive",
      })
    } finally {
      setIsDeleting(false)
      setShowConfirm(false)
    }
  }

  const handleBulkExport = () => {
    const selectedItemsData = nebenkosten.filter((item) => selectedItems.has(item.id))

    // Create CSV header
    const headers = ["Zeitraum", "Haus", "Kostenarten", "Beträge", "Berechnungsarten", "Zählerkosten", "Rechenbasis"]
    const csvHeader = headers.map((h) => escapeCsvValue(h)).join(",")

    // Create CSV rows with proper escaping
    const csvRows = selectedItemsData.map((item) => {
      const zeitraum =
        item.startdatum && item.enddatum
          ? `${isoToGermanDate(item.startdatum)} bis ${isoToGermanDate(item.enddatum)}`
          : ""
      const kostenarten = item.nebenkostenart?.join("; ") || ""
      const betraege = item.betrag?.map((b) => (typeof b === "number" ? formatCurrency(b) : "")).join("; ") || ""
      const berechnungsarten = item.berechnungsart?.join("; ") || ""

      const row = [
        zeitraum,
        item.haus_name || "",
        kostenarten,
        betraege,
        berechnungsarten,
        // Sum zaehlerkosten JSONB values
        formatCurrency(sumAllZaehlerValues(item.zaehlerkosten) || null),
        isRechenbasis360(item) ? "360 Tage" : "Kalendertage",
      ]
      return row.map((value) => escapeCsvValue(value)).join(",")
    })

    const csvContent = [csvHeader, ...csvRows].join("\n")

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" })
    const link = document.createElement("a")
    const downloadUrl = URL.createObjectURL(blob)
    link.href = downloadUrl
    link.download = `betriebskosten_export_${new Date().toISOString().split("T")[0]}.csv`
    link.click()
    URL.revokeObjectURL(downloadUrl)

    toast({
      title: "Export erfolgreich",
      description: `${selectedItems.size} Betriebskostenabrechnungen exportiert.`,
      variant: "success",
    })
  }

  if (selectedItems.size === 0) return null

  return (
    <>
      <AlertDialog open={showConfirm} onOpenChange={setShowConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Mehrere Abrechnungen löschen?</AlertDialogTitle>
            <AlertDialogDescription>
              Möchten Sie wirklich {selectedItems.size} Betriebskostenabrechnungen löschen? Diese Aktion kann nicht rückgängig gemacht werden.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Abbrechen</AlertDialogCancel>
            <AlertDialogAction onClick={handleBulkDelete} disabled={isDeleting} className="bg-red-600 hover:bg-red-700">
              {isDeleting ? "Lösche..." : `${selectedItems.size} Abrechnungen löschen`}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <SelectionPill count={selectedItems.size} noun={["Abrechnung", "Abrechnungen"]} onClear={onClearSelection}>
        <SelectionPillAction icon={Download} onClick={handleBulkExport}>
          Exportieren
        </SelectionPillAction>
        <SelectionPillAction
          icon={isDeleting ? Loader2 : Trash2}
          variant="destructive"
          onClick={() => setShowConfirm(true)}
          disabled={isDeleting || !canDelete}
          aria-label={`Löschen (${selectedItems.size})`}
          className={isDeleting ? "[&_svg]:animate-spin" : undefined}
        >
          {isDeleting ? "Löschen…" : "Löschen"}
        </SelectionPillAction>
      </SelectionPill>
    </>
  )
}
