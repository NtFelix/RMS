import { AlertTriangle } from "lucide-react";
import type { AbrechnungLadefehler } from "@/types/optimized-betriebskosten";
import { ladefehlerHinweise } from "@/utils/vertragsflaeche-hinweise";

/** Warning that tenancy data is missing in the shown Abrechnung, so the amounts can be wrong. Renders nothing without errors. */
export function AbrechnungLadefehlerHinweis({ ladefehler }: { ladefehler?: readonly AbrechnungLadefehler[] }) {
  const hinweise = ladefehlerHinweise(ladefehler);
  if (hinweise.length === 0) return null;
  return (
    <div
      role="alert"
      className="mt-4 flex gap-3 rounded-lg border border-amber-500/50 bg-amber-50 p-4 text-sm text-amber-900 dark:bg-amber-950/30 dark:text-amber-200"
    >
      <AlertTriangle className="h-5 w-5 shrink-0" aria-hidden="true" />
      <div className="space-y-1">
        <p className="font-medium">Diese Abrechnung ist möglicherweise falsch verteilt</p>
        {hinweise.map(text => <p key={text}>{text}</p>)}
        <p>Bitte schließen und erneut öffnen. Die Abrechnung nicht weitergeben, solange dieser Hinweis erscheint.</p>
      </div>
    </div>
  );
}
