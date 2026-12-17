"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { SelectionPill, SelectionPillAction } from "@/components/dashboard/shell"
import { Download, Trash2, Archive, Star, Eye, EyeOff, Loader2, FolderInput } from "lucide-react"
import type { LegacyMail } from "@/types/Mail"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useToast } from "@/hooks/use-toast"

interface MailBulkActionBarProps {
  selectedMails: Set<string>
  mails: LegacyMail[]
  onClearSelection: () => void
  onExport: () => void
  onMarkAsRead: () => void
  onMarkAsUnread: () => void
  onToggleFavorite: () => void
  onArchive: () => void
  onDeletePermanently: () => void
  onMoveToFolder: (folder: string) => void
}

export function MailBulkActionBar({
  selectedMails,
  mails,
  onClearSelection,
  onExport,
  onMarkAsRead,
  onMarkAsUnread,
  onToggleFavorite,
  onArchive,
  onDeletePermanently,
  onMoveToFolder,
}: MailBulkActionBarProps) {
  const { toast } = useToast()
  const [isMoveDialogOpen, setIsMoveDialogOpen] = useState(false)
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false)
  const [isReadStatusDialogOpen, setIsReadStatusDialogOpen] = useState(false)
  const [selectedFolder, setSelectedFolder] = useState<string>("inbox")
  const [selectedReadStatus, setSelectedReadStatus] = useState<"read" | "unread">("read")
  const [isProcessing, setIsProcessing] = useState(false)

  if (selectedMails.size === 0) return null

  const handleMarkReadStatus = async () => {
    setIsProcessing(true)
    try {
      if (selectedReadStatus === "read") {
        await onMarkAsRead()
      } else {
        await onMarkAsUnread()
      }
      setIsReadStatusDialogOpen(false)
      setSelectedReadStatus("read")
    } catch {
      toast({ title: "Fehler beim Aktualisieren des Lesestatus", variant: "destructive" })
    } finally {
      setIsProcessing(false)
    }
  }

  const handleMoveToFolder = async () => {
    if (!selectedFolder) {
      toast({ title: "Bitte wählen Sie einen Ordner aus", variant: "destructive" })
      return
    }

    setIsProcessing(true)
    try {
      await onMoveToFolder(selectedFolder)
      setIsMoveDialogOpen(false)
      setSelectedFolder("inbox")
      toast({ title: `${selectedMails.size} E-Mails verschoben` })
    } catch {
      toast({ title: "Fehler beim Verschieben der E-Mails", variant: "destructive" })
    } finally {
      setIsProcessing(false)
    }
  }

  const handleDeletePermanently = async () => {
    setIsProcessing(true)
    try {
      await onDeletePermanently()
      setIsDeleteDialogOpen(false)
      toast({ title: `${selectedMails.size} E-Mails endgültig gelöscht` })
    } catch {
      toast({ title: "Fehler beim Löschen der E-Mails", variant: "destructive" })
    } finally {
      setIsProcessing(false)
    }
  }

  const folders = [
    { value: "inbox", label: "Posteingang" },
    { value: "sent", label: "Gesendet" },
    { value: "drafts", label: "Entwürfe" },
    { value: "archive", label: "Archiv" },
    { value: "trash", label: "Papierkorb" },
    { value: "spam", label: "Spam" },
  ]

  return (
    <>
      <SelectionPill count={selectedMails.size} noun={["E-Mail", "E-Mails"]} onClear={onClearSelection}>
        <SelectionPillAction icon={Eye} onClick={() => setIsReadStatusDialogOpen(true)}>
          Lesestatus
        </SelectionPillAction>
        <SelectionPillAction icon={Star} onClick={onToggleFavorite}>
          Favorit
        </SelectionPillAction>
        <SelectionPillAction icon={FolderInput} onClick={() => setIsMoveDialogOpen(true)}>
          Verschieben
        </SelectionPillAction>
        <SelectionPillAction icon={Archive} onClick={onArchive}>
          Archivieren
        </SelectionPillAction>
        <SelectionPillAction icon={Download} onClick={onExport}>
          Exportieren
        </SelectionPillAction>
        <SelectionPillAction icon={Trash2} variant="destructive" onClick={() => setIsDeleteDialogOpen(true)}>
          Löschen
        </SelectionPillAction>
      </SelectionPill>

      {/* Read Status Dialog */}
      <Dialog open={isReadStatusDialogOpen} onOpenChange={setIsReadStatusDialogOpen}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>Lesestatus ändern</DialogTitle>
            <DialogDescription>
              Ändern Sie den Lesestatus von {selectedMails.size} {selectedMails.size === 1 ? 'ausgewählter E-Mail' : 'ausgewählten E-Mails'}.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid grid-cols-4 items-center gap-4">
              <Label htmlFor="readStatus" className="text-right">
                Status
              </Label>
              <Select
                value={selectedReadStatus}
                onValueChange={(value) => setSelectedReadStatus(value as "read" | "unread")}
                disabled={isProcessing}
              >
                <SelectTrigger className="col-span-3">
                  <SelectValue placeholder="Status auswählen" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="read">
                    <div className="flex items-center gap-2">
                      <Eye className="h-4 w-4" />
                      Als gelesen markieren
                    </div>
                  </SelectItem>
                  <SelectItem value="unread">
                    <div className="flex items-center gap-2">
                      <EyeOff className="h-4 w-4" />
                      Als ungelesen markieren
                    </div>
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsReadStatusDialogOpen(false)}
              disabled={isProcessing}
            >
              Abbrechen
            </Button>
            <Button
              type="button"
              onClick={handleMarkReadStatus}
              disabled={isProcessing}
            >
              {isProcessing ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Wird aktualisiert...
                </>
              ) : 'Anwenden'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Move to Folder Dialog */}
      <Dialog open={isMoveDialogOpen} onOpenChange={setIsMoveDialogOpen}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>E-Mails verschieben</DialogTitle>
            <DialogDescription>
              Verschieben Sie {selectedMails.size} {selectedMails.size === 1 ? 'ausgewählte E-Mail' : 'ausgewählte E-Mails'} in einen anderen Ordner.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid grid-cols-4 items-center gap-4">
              <Label htmlFor="folder" className="text-right">
                Ordner
              </Label>
              <Select
                value={selectedFolder}
                onValueChange={setSelectedFolder}
                disabled={isProcessing}
              >
                <SelectTrigger className="col-span-3">
                  <SelectValue placeholder="Ordner auswählen" />
                </SelectTrigger>
                <SelectContent>
                  {folders.map((folder) => (
                    <SelectItem key={folder.value} value={folder.value}>
                      {folder.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsMoveDialogOpen(false)}
              disabled={isProcessing}
            >
              Abbrechen
            </Button>
            <Button
              type="button"
              onClick={handleMoveToFolder}
              disabled={!selectedFolder || isProcessing}
            >
              {isProcessing ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Wird verschoben...
                </>
              ) : 'Verschieben'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Dialog */}
      <Dialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>E-Mails löschen?</DialogTitle>
            <DialogDescription>
              Möchten Sie wirklich {selectedMails.size} {selectedMails.size === 1 ? 'E-Mail' : 'E-Mails'} löschen?
              Diese Aktion kann nicht rückgängig gemacht werden.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setIsDeleteDialogOpen(false)}
              disabled={isProcessing}
            >
              Abbrechen
            </Button>
            <Button
              variant="destructive"
              onClick={handleDeletePermanently}
              disabled={isProcessing}
            >
              {isProcessing ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Wird gelöscht...
                </>
              ) : 'Löschen'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
