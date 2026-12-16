'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useFeatureFlagEnabled } from 'posthog-js/react';
import { Gift, ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { POSTHOG_FEATURE_FLAGS, ROUTES } from '@/lib/constants';
import { PREVIEW_PHASE_COPY } from '@/lib/constants/preview-phase';

interface PreviewLimitNoticeBannerProps {
    /**
     * Callback when user clicks "Get Started" and is signed in without active subscription.
     * This should trigger the free plan checkout flow.
     */
    onGetStarted?: () => void;
    /**
     * Whether the user is currently signed in.
     */
    isSignedIn?: boolean;
}

/**
 * Banner component that displays a preview phase notice.
 * Shows when the 'pricing-page-preview-limit-notice' feature flag is enabled.
 * Informs users that the free plan includes up to 25 apartments during the preview phase and
 * that paid plans can't be booked yet. While this banner is shown, `PreviewPhaseNotice`
 * hides itself, so the page never shows two containers.
 * 
 * When clicked:
 * - If user is signed in: calls onGetStarted to trigger free plan checkout
 * - If user is not signed in: redirects to register page
 */
export function PreviewLimitNoticeBanner({ onGetStarted, isSignedIn = false }: PreviewLimitNoticeBannerProps) {
    const [isMounted, setIsMounted] = useState(false);
    const showPreviewLimitNotice = useFeatureFlagEnabled(POSTHOG_FEATURE_FLAGS.PRICING_PAGE_PREVIEW_LIMIT_NOTICE);
    const router = useRouter();

    useEffect(() => {
        setIsMounted(true);
    }, []);

    // Only render after mount and when feature flag is enabled
    if (!isMounted || !showPreviewLimitNotice) {
        return null;
    }

    const handleClick = () => {
        if (isSignedIn) {
            // For signed-in users, trigger checkout if available.
            onGetStarted?.();
        } else {
            // For guests, redirect to register.
            router.push(ROUTES.REGISTER);
        }
    };

    return (
        <div className="mb-12 max-w-3xl mx-auto">
            <div className="relative overflow-hidden rounded-3xl bg-linear-to-r from-primary/10 via-primary/5 to-primary/10 border border-primary/20 p-6">
                {/* Decorative background elements */}
                <div className="absolute top-0 right-0 w-32 h-32 bg-primary/10 rounded-full blur-3xl -translate-y-1/2 translate-x-1/2" />
                <div className="absolute bottom-0 left-0 w-24 h-24 bg-primary/10 rounded-full blur-2xl translate-y-1/2 -translate-x-1/2" />

                <div className="relative flex flex-col gap-4">
                    <div className="flex items-start gap-4">
                        <div className="shrink-0">
                            <div className="rounded-full bg-primary/20 p-3 ring-1 ring-primary/30">
                                <Gift className="w-6 h-6 text-primary" aria-hidden="true" />
                            </div>
                        </div>
                        <div className="flex-1">
                            <h3 className="font-semibold text-lg mb-1">
                                {PREVIEW_PHASE_COPY.bonusBanner.title}
                            </h3>
                            <p className="text-muted-foreground">
                                {PREVIEW_PHASE_COPY.bonusBanner.intro}
                            </p>
                            <p className="text-muted-foreground text-sm mt-2">
                                {PREVIEW_PHASE_COPY.bonusBanner.details}
                            </p>
                        </div>
                    </div>
                    <div className="pt-2">
                        <Button onClick={handleClick} className="w-full rounded-2xl">
                            Jetzt starten
                            <ArrowRight className="w-4 h-4 ml-2" aria-hidden="true" />
                        </Button>
                    </div>
                </div>
            </div>
        </div>
    );
}
