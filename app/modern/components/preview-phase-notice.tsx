'use client';

import { useFeatureFlagEnabled } from 'posthog-js/react';
import { Info } from 'lucide-react';
import { POSTHOG_FEATURE_FLAGS } from '@/lib/constants';
import { IS_PREVIEW_PHASE, PREVIEW_PHASE_COPY } from '@/lib/constants/preview-phase';

/**
 * Sachlicher Hinweis oben auf der Preisseite, solange nur der kostenlose Tarif nutzbar ist.
 * Rendert nichts, sobald `IS_PREVIEW_PHASE` auf false steht.
 *
 * Ist das PostHog-Flag für den Geschenk-Container (`PreviewLimitNoticeBanner`) an, übernimmt
 * dieser den Hinweis mit mehr Text. Dann bleibt dieser Hinweis weg, es gibt nie zwei Container.
 */
export function PreviewPhaseNotice() {
  const bonusBannerEnabled = useFeatureFlagEnabled(POSTHOG_FEATURE_FLAGS.PRICING_PAGE_PREVIEW_LIMIT_NOTICE);

  if (!IS_PREVIEW_PHASE || bonusBannerEnabled) return null;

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
