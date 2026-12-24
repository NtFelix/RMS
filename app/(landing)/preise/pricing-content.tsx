'use client';

import { Suspense, useEffect } from 'react';

import PreisGeschichte from '@/app/modern/components/preis-geschichte';
import { EmailVerificationNotifier } from '@/components/auth/email-verification-notifier';
import { useSubscriptionUser } from '@/hooks/use-subscription-user';
import { useSubscriptionCheckout } from '@/hooks/use-subscription-checkout';
import { useAuthRedirects } from '@/hooks/use-auth-redirect-handler';

// useSearchParams liegt in einer eigenen Komponente hinter Suspense, damit die Preisseite selbst im statischen HTML steht
function AuthRedirects({ sessionUser, isLoadingUser }: { sessionUser: ReturnType<typeof useSubscriptionUser>['user']; isLoadingUser: boolean }) {
    useAuthRedirects(sessionUser, isLoadingUser);
    return null;
}

export default function PricingPage() {
    const { user: sessionUser, profile: userProfile, isLoading: isLoadingUser } = useSubscriptionUser();
    const { isProcessingCheckout, handleAuthFlow } = useSubscriptionCheckout();

    const handleSelectPlan = (priceId: string) =>
        handleAuthFlow(sessionUser, userProfile, priceId, window.location.pathname, `${window.location.origin}/preise`);

    // Handle price selection from URL after redirect back from login
    useEffect(() => {
        if (!sessionUser || !userProfile || isProcessingCheckout) return;
        // window.location statt useSearchParams, sonst stünde die Seite nicht im statischen HTML
        const url = new URL(window.location.href);
        const priceId = url.searchParams.get('priceId');
        if (!priceId) return;

        // Clear the priceId from URL to prevent re-triggering on refresh
        url.searchParams.delete('priceId');
        window.history.replaceState({}, '', url);
        handleAuthFlow(sessionUser, userProfile, priceId, url.pathname, `${url.origin}/preise`);
    }, [sessionUser, userProfile, isProcessingCheckout, handleAuthFlow]);

    return (
        <>
            <Suspense fallback={null}>
                <EmailVerificationNotifier />
                <AuthRedirects sessionUser={sessionUser} isLoadingUser={isLoadingUser} />
            </Suspense>
            <PreisGeschichte onSelectPlan={handleSelectPlan} userProfile={userProfile} isLoading={isProcessingCheckout} />
        </>
    );
}
