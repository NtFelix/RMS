import { useEffect, useRef } from "react";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";

interface AbrechnungAbsenderHinweisProps {
  onErneutVersuchen: () => void;
  onOhneAdresse: () => void;
  disabled: boolean;
  keineBerechtigung?: boolean;
}

/** Shown instead of exporting when the landlord's address could not be read. */
export function AbrechnungAbsenderHinweis({ onErneutVersuchen, onOhneAdresse, disabled, keineBerechtigung }: AbrechnungAbsenderHinweisProps) {
  const ref = useRef<HTMLDivElement>(null);

  // It appears at the end of the scrollable dialog, where its buttons would be cut off. Keep the
  // braces: scrollIntoView returns a promise in current Chrome, which React would call on unmount.
  useEffect(() => {
    ref.current?.scrollIntoView?.({ block: "nearest" });
  }, []);

  return (
    <div
      ref={ref}
      role="alert"
      className="mt-4 flex gap-3 rounded-lg border border-amber-500/50 bg-amber-50 p-4 text-sm text-amber-900 dark:bg-amber-950/30 dark:text-amber-200"
    >
      <AlertTriangle className="h-5 w-5 shrink-0" aria-hidden="true" />
      <div className="space-y-3">
        <div className="space-y-1">
          <p className="font-medium">
            {keineBerechtigung ? "Keine Berechtigung für die Absenderadresse" : "Ihre Absenderadresse konnte nicht geladen werden"}
          </p>
          <p>Es wurde noch nichts exportiert. Ohne Adresse stehen in der Abrechnung nur Ihr Name und das Datum ohne Ort.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {!keineBerechtigung && (
            <Button type="button" size="sm" onClick={onErneutVersuchen} disabled={disabled}>Erneut versuchen</Button>
          )}
          <Button type="button" size="sm" variant="outline" onClick={onOhneAdresse} disabled={disabled}>Ohne Adresse exportieren</Button>
        </div>
      </div>
    </div>
  );
}
