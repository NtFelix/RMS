'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useFeatureFlagEnabled, usePostHog } from 'posthog-js/react';

/**
 * Hook to redirect to a specified path if a feature flag is disabled.
 * Useful for hiding pages that are controlled by PostHog feature flags.
 * 
 * @param featureFlagKey - The PostHog feature flag key to check
 * @param redirectPath - The path to redirect to if the flag is disabled (default: '/')
 * @returns Object with isLoading and isAllowed states
 */
export function useFeatureFlagRedirect(
    featureFlagKey: string,
    redirectPath: string = '/'
): { isLoading: boolean; isAllowed: boolean } {
    const router = useRouter();
    const isEnabled = useFeatureFlagEnabled(featureFlagKey);

    const posthog = usePostHog();
    const [flagsLoaded, setFlagsLoaded] = useState(false);

    useEffect(() => posthog?.onFeatureFlags(() => setFlagsLoaded(true)), [posthog]);

    // PostHog leaves disabled and unknown flags out of its response, so they stay undefined even after loading
    const isDisabled = isEnabled === false || (flagsLoaded && isEnabled === undefined);

    useEffect(() => {
        if (isDisabled) {
            router.replace(redirectPath);
        }
    }, [isDisabled, router, redirectPath]);

    return {
        isLoading: isEnabled === undefined && !flagsLoaded,
        isAllowed: isEnabled === true,
    };
}
