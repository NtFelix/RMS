import { Info } from "lucide-react";

/**
 * Shown where saving gives the tenant another tenancy (move, join, separate) while typed contract data is unsaved: the
 * values belong to the current tenancy and would be lost. The save button is disabled until they are saved or discarded.
 */
export function VertragsdatenOffenHinweis({ id }: { id: string }) {
  return (
    <p id={id} role="status" className="flex gap-1.5 text-xs text-muted-foreground">
      <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
      <span>Bitte speichern oder verwerfen Sie zuerst die geänderten Vertragsdaten. Sie gehören zum bisherigen Mietverhältnis.</span>
    </p>
  );
}
