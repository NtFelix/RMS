import { useFeatureFlagEnabled } from "posthog-js/react"
import { POSTHOG_FEATURE_FLAGS } from "@/lib/constants"
import { MIETHISTORIE_PARAM } from "@/lib/mietverhaeltnis-historie-param"

/**
 * Query for the payment routes: `"?miethistorie=1"` if the feature flag is on, otherwise `""`. While the flag is still loading it is
 * `""`; once it arrives the value changes, so effects and callbacks that depend on it load again with the rents of the contracts.
 */
export function useMietHistorieQuery(): string {
  return useFeatureFlagEnabled(POSTHOG_FEATURE_FLAGS.MIETVERHAELTNIS_MIETHISTORIE) === true ? `?${MIETHISTORIE_PARAM}=1` : ""
}
