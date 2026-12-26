'use client';

import { Suspense, useEffect } from 'react';
import { useSearchParams } from 'next/navigation';

import Pricing from '@/app/modern/components/pricing';
import { EmailVerificationNotifier } from '@/components/auth/email-verification-notifier';
import { useSubscriptionUser } from '@/hooks/use-subscription-user';
import { useSubscriptionCheckout } from '@/hooks/use-subscription-checkout';
import { useAuthRedirects } from '@/hooks/use-auth-redirect-handler';

// Isoliert useSearchParams(), damit <Pricing /> außerhalb der Suspense-Boundary im SSR-/Prerender-HTML
// steht (vgl. LandingRedirectsHandler). Überschrift und FAQ sind damit sofort enthalten; die Tarife selbst
// lädt <Pricing /> weiterhin erst im Browser über /api/stripe/plans.
function PricingRedirectsHandler({
    sessionUser,
    userProfile,
    isLoadingUser,
    isProcessingCheckout,
    handleAuthFlow,
}: {
    sessionUser: ReturnType<typeof useSubscriptionUser>['user'];
    userProfile: ReturnType<typeof useSubscriptionUser>['profile'];
    isLoadingUser: boolean;
    isProcessingCheckout: boolean;
    handleAuthFlow: ReturnType<typeof useSubscriptionCheckout>['handleAuthFlow'];
}) {
    const searchParams = useSearchParams();

    // Handle redirects and errors
    useAuthRedirects(sessionUser, isLoadingUser);

    // Handle price selection from URL after redirect back from login
    useEffect(() => {
        const priceId = searchParams.get('priceId');
        if (priceId && sessionUser && userProfile && !isProcessingCheckout) {
            // Clear the priceId from URL to prevent re-triggering on refresh
            const newParams = new URLSearchParams(searchParams.toString());
            newParams.delete('priceId');
            const searchStr = newParams.toString();
            const newUrl = `${window.location.pathname}${searchStr ? '?' + searchStr : ''}`;
            window.history.replaceState({}, '', newUrl);

            handleAuthFlow(
                sessionUser,
                userProfile,
                priceId,
                window.location.pathname,
                `${window.location.origin}/preise`
            );
        }
    }, [searchParams, sessionUser, userProfile, isProcessingCheckout, handleAuthFlow]);

    return null;
}

export default function PricingPage() {
    // Use custom hooks
    const { user: sessionUser, profile: userProfile, isLoading: isLoadingUser } = useSubscriptionUser();
    const { isProcessingCheckout, handleAuthFlow } = useSubscriptionCheckout();

    const handleSelectPlan = async (priceId: string) => {
        await handleAuthFlow(
            sessionUser,
            userProfile,
            priceId,
            window.location.pathname,
            `${window.location.origin}/preise`
        );
    };

    return (
        <>
            <Suspense fallback={null}>
                <EmailVerificationNotifier />
            </Suspense>
            <Suspense fallback={null}>
                <PricingRedirectsHandler
                    sessionUser={sessionUser}
                    userProfile={userProfile}
                    isLoadingUser={isLoadingUser}
                    isProcessingCheckout={isProcessingCheckout}
                    handleAuthFlow={handleAuthFlow}
                />
            </Suspense>
            <div className="min-h-screen overflow-x-hidden pt-20">
                <div id="pricing">
                    <Pricing
                        onSelectPlan={handleSelectPlan}
                        userProfile={userProfile}
                        isLoading={isProcessingCheckout}
                    />
                </div>
            </div>
        </>
    );
}
