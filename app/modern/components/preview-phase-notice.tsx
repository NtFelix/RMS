import { Info } from 'lucide-react';
import { IS_PREVIEW_PHASE, PREVIEW_PHASE_COPY } from '@/lib/constants/preview-phase';

/**
 * Sachlicher Hinweis oben auf der Preisseite, solange nur der kostenlose Tarif nutzbar ist.
 * Rendert nichts, sobald `IS_PREVIEW_PHASE` auf false steht.
 */
export function PreviewPhaseNotice() {
  if (!IS_PREVIEW_PHASE) return null;

  return (
    <div
      role="note"
      className="mb-8 max-w-3xl mx-auto flex items-start gap-3 rounded-2xl border border-border bg-muted/50 px-5 py-4 text-sm text-muted-foreground"
    >
      <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <p>{PREVIEW_PHASE_COPY.banner}</p>
    </div>
  );
}
