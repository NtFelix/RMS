"use client";

import { Input } from "@/components/ui/input";

export const MIN_CODE_LAENGE = 6;
const FEHLER_ID = "einmalcode-fehler";

/** Eingabe des Codes, den `auth.reauthenticate()` per E-Mail schickt. Geprüft wird er in der Datenbank (`einmalcode_einloesen`). */
export function EinmalcodeFeld({ code, codeAbgelehnt, isPending, onCodeChange, onConfirm }: {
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
        aria-describedby={codeAbgelehnt ? FEHLER_ID : undefined}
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
        <p id={FEHLER_ID} role="alert" className="text-center text-sm text-destructive">
          Der Code ist falsch oder abgelaufen. Nach fünf Fehlversuchen brauchen Sie einen neuen Code.
        </p>
      )}
    </div>
  );
}
