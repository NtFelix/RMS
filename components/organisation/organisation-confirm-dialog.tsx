"use client";

import { AlertTriangle } from "lucide-react";
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogAction, AlertDialogCancel } from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";

// Bestätigungsdialog der Organisationsseite (Einladung widerrufen, Rolle/Status ändern, Mitglied entfernen). Eigene Datei:
// die Seite lädt ihn erst, wenn zum ersten Mal etwas zu bestätigen ist (next/dynamic + LazyOnFirstOpen).
export type OrganisationPendingConfirm = {
  type: 'role' | 'status' | 'delete' | 'revoke' | 'transfer';
  memberId?: string;
  invitationId?: string;
  value?: string;
  memberName?: string;
  memberEmail?: string;
  /** Nur bei `transfer`: zweiter Schritt mit dem Einmalcode aus der E-Mail. */
  codeGesendet?: boolean;
  code?: string;
  codeAbgelehnt?: boolean;
};

const MIN_CODE_LAENGE = 6;

function UebertragungFolgen({ memberName, memberEmail }: OrganisationPendingConfirm) {
  return (
    <>
      Möchten Sie <strong className="text-foreground">{memberName}</strong> ({memberEmail}) wirklich zum Inhaber dieser Organisation machen?
      <ul className="mt-3 list-disc space-y-1.5 pl-5 text-left">
        <li>Sie bleiben Administrator, verwalten das Abo aber nicht mehr.</li>
        <li>Ihre Zahlungsmethode und Rechnungsdaten werden aus dem Abo entfernt.</li>
        <li>Ein bezahltes Abo endet zum Laufzeitende, wenn der neue Inhaber es nicht selbst fortsetzt.</li>
        <li>Der neue Inhaber sieht Ihre früheren Rechnungen.</li>
        <li>Nur der neue Inhaber kann das rückgängig machen.</li>
      </ul>
    </>
  );
}

function UebertragungCode({ code, codeAbgelehnt, isPending, onCodeChange, onConfirm }: {
  code: string;
  codeAbgelehnt?: boolean;
  isPending: boolean;
  onCodeChange: (code: string) => void;
  onConfirm: () => void;
}) {
  return (
    <div className="space-y-2">
      <Input
        aria-label="Code aus der E-Mail"
        aria-invalid={codeAbgelehnt || undefined}
        aria-describedby={codeAbgelehnt ? "uebertragung-code-fehler" : undefined}
        className="h-12 text-center text-xl tracking-[0.3em]"
        inputMode="numeric"
        autoComplete="one-time-code"
        autoFocus
        maxLength={10}
        value={code}
        // Nicht disabled: das Feld erscheint, während die Aktion noch läuft, und bekäme sonst keinen Fokus
        readOnly={isPending}
        onChange={(e) => onCodeChange(e.target.value.replace(/\D/g, ""))}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !isPending && code.length >= MIN_CODE_LAENGE) onConfirm();
        }}
      />
      {codeAbgelehnt && (
        <p id="uebertragung-code-fehler" role="alert" className="text-center text-sm text-destructive">
          Der Code ist falsch oder abgelaufen. Nach fünf Fehlversuchen brauchen Sie einen neuen Code.
        </p>
      )}
    </div>
  );
}

export default function OrganisationConfirmDialog({
  pendingConfirm,
  isPending,
  onConfirm,
  onCodeChange,
  onClose
}: {
  pendingConfirm: OrganisationPendingConfirm | null;
  isPending: boolean;
  onConfirm: () => void;
  onCodeChange: (code: string) => void;
  onClose: () => void;
}) {
  const uebertragung = pendingConfirm?.type === 'transfer' ? pendingConfirm : null;
  const code = uebertragung?.code ?? "";
  const bestaetigen = !uebertragung ? "Bestätigen" : uebertragung.codeGesendet ? "Übertragen" : "Code senden";

  return (
    <AlertDialog open={pendingConfirm !== null} onOpenChange={(open) => !open && !isPending && onClose()}>
      <AlertDialogContent className="rounded-[2rem] max-h-[calc(100dvh-2rem)] max-w-md overflow-y-auto border border-zinc-200/50 dark:border-zinc-800/50">
        <AlertDialogHeader className="flex flex-col gap-3">
          <div className="mx-auto bg-amber-500/10 text-amber-500 p-4 rounded-full w-fit">
            <AlertTriangle className="size-8" />
          </div>
          <AlertDialogTitle className="text-xl font-bold text-center">
            {pendingConfirm?.type === 'revoke' && "Einladung widerrufen"}
            {pendingConfirm?.type === 'role' && "Rolle ändern"}
            {pendingConfirm?.type === 'status' && "Status ändern"}
            {pendingConfirm?.type === 'delete' && "Mitglied entfernen"}
            {uebertragung && "Inhaberschaft übertragen"}
          </AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="text-center text-sm text-muted-foreground leading-relaxed">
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
              {uebertragung && !uebertragung.codeGesendet && <UebertragungFolgen {...uebertragung} />}
              {uebertragung?.codeGesendet && (
                <>Wir haben Ihnen einen Code per E-Mail gesendet. Er gilt 15 Minuten. Mit der Eingabe machen Sie <strong className="text-foreground">{uebertragung.memberName}</strong> zum Inhaber.</>
              )}
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        {uebertragung?.codeGesendet && (
          <UebertragungCode code={code} codeAbgelehnt={uebertragung.codeAbgelehnt} isPending={isPending} onCodeChange={onCodeChange} onConfirm={onConfirm} />
        )}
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
            disabled={isPending || (uebertragung?.codeGesendet && code.length < MIN_CODE_LAENGE)}
          >
            {isPending ? "Bitte warten..." : bestaetigen}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
