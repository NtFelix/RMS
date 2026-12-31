"use client";

import { BulkDeleteConfirmDialog } from "@/components/ui/bulk-delete-confirm-dialog";

/** Rückfrage vor dem Löschen mehrerer Häuser (ohne gebuchte Kaution, siehe starteLoeschenMitKautionen). */
export function HouseBulkDeleteDialog({
  open,
  onOpenChange,
  count,
  isDeleting,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  count: number;
  isDeleting: boolean;
  onConfirm: () => void;
}) {
  return (
    <BulkDeleteConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Mehrere Häuser löschen?"
      description={
        <>
          Möchten Sie wirklich {count} Häuser löschen? Diese Aktion kann nicht rückgängig gemacht werden.
        </>
      }
      confirmLabel={`${count} Häuser löschen`}
      isDeleting={isDeleting}
      onConfirm={onConfirm}
    />
  );
}
