"use client";

import { AlertTriangle } from "lucide-react";
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogAction, AlertDialogCancel } from "@/components/ui/alert-dialog";

// Bestätigungsdialog der Organisationsseite (Einladung widerrufen, Rolle/Status ändern, Mitglied entfernen). Eigene Datei:
// die Seite lädt ihn erst, wenn zum ersten Mal etwas zu bestätigen ist (next/dynamic + LazyOnFirstOpen).
export type OrganisationPendingConfirm = {
  type: 'role' | 'status' | 'delete' | 'revoke';
  memberId?: string;
  invitationId?: string;
  value?: string;
  memberName?: string;
};

export default function OrganisationConfirmDialog({
  pendingConfirm,
  isPending,
  onConfirm,
  onClose
}: {
  pendingConfirm: OrganisationPendingConfirm | null;
  isPending: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <AlertDialog open={pendingConfirm !== null} onOpenChange={(open) => !open && onClose()}>
      <AlertDialogContent className="rounded-[2rem] max-w-md border border-zinc-200/50 dark:border-zinc-800/50">
        <AlertDialogHeader className="flex flex-col gap-3">
          <div className="mx-auto bg-amber-500/10 text-amber-500 p-4 rounded-full w-fit">
            <AlertTriangle className="size-8" />
          </div>
          <AlertDialogTitle className="text-xl font-bold text-center">
            {pendingConfirm?.type === 'revoke' && "Einladung widerrufen"}
            {pendingConfirm?.type === 'role' && "Rolle ändern"}
            {pendingConfirm?.type === 'status' && "Status ändern"}
            {pendingConfirm?.type === 'delete' && "Mitglied entfernen"}
          </AlertDialogTitle>
          <AlertDialogDescription className="text-center text-sm text-muted-foreground leading-relaxed">
            {pendingConfirm?.type === 'revoke' && (
              <>Möchten Sie die Einladung für <strong className="text-foreground">{pendingConfirm.memberName}</strong> wirklich widerrufen? Die Person wird die Einladung nicht mehr annehmen können.</>
            )}
            {pendingConfirm?.type === 'role' && (
              <>Möchten Sie die Rolle von <strong className="text-foreground">{pendingConfirm.memberName}</strong> wirklich auf <strong className="text-foreground">{pendingConfirm.value === 'owner' ? 'Inhaber' : pendingConfirm.value === 'admin' ? 'Administrator' : 'Mitarbeiter'}</strong> ändern?</>
            )}
            {pendingConfirm?.type === 'status' && (
              <>Möchten Sie den Status von <strong className="text-foreground">{pendingConfirm.memberName}</strong> wirklich auf <strong className="text-foreground">{pendingConfirm.value === 'aktiv' ? 'Aktiv' : 'Deaktiviert'}</strong> ändern?</>
            )}
            {pendingConfirm?.type === 'delete' && (
              <>Möchten Sie <strong className="text-foreground">{pendingConfirm.memberName}</strong> wirklich aus der Organisation entfernen? Der Zugriff auf alle Daten dieser Organisation geht sofort verloren.</>
            )}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="flex flex-col-reverse sm:flex-row gap-2 mt-4">
          <AlertDialogCancel className="rounded-xl flex-1 border border-zinc-200 dark:border-zinc-800" disabled={isPending}>
            Abbrechen
          </AlertDialogCancel>
          <AlertDialogAction
            className="rounded-xl flex-1 bg-amber-500 hover:bg-amber-600 text-white font-medium"
            onClick={(e) => {
              e.preventDefault();
              onConfirm();
            }}
            disabled={isPending}
          >
            {isPending ? "Bitte warten..." : "Bestätigen"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
