'use client';

import { Suspense, useEffect } from 'react';
import { useSearchParams } from 'next/navigation';

import PreisGeschichte from '@/app/modern/components/preis-geschichte';
import { EmailVerificationNotifier } from '@/components/auth/email-verification-notifier';
import { useSubscriptionUser } from '@/hooks/use-subscription-user';
import { useSubscriptionCheckout } from '@/hooks/use-subscription-checkout';
import { useAuthRedirects } from '@/hooks/use-auth-redirect-handler';

interface CheckoutAusUrlProps {
    sessionUser: ReturnType<typeof useSubscriptionUser>['user'];
    isLoadingUser: boolean;
    /** Fehlt, solange Profil oder Checkout noch nicht bereit sind */
    onPriceId?: (priceId: string) => void;
}

// useSearchParams liegt in einer eigenen Komponente hinter Suspense, damit die Preisseite selbst im statischen HTML steht
function CheckoutAusUrl({ sessionUser, isLoadingUser, onPriceId }: CheckoutAusUrlProps) {
    const searchParams = useSearchParams();

    // Handle redirects and errors
    useAuthRedirects(sessionUser, isLoadingUser);

    // Handle price selection from URL after redirect back from login
    useEffect(() => {
        const priceId = searchParams.get('priceId');
        if (priceId && onPriceId) {
            // Clear the priceId from URL to prevent re-triggering on refresh
            const newParams = new URLSearchParams(searchParams.toString());
            newParams.delete('priceId');
            const searchStr = newParams.toString();
            const newUrl = `${window.location.pathname}${searchStr ? '?' + searchStr : ''}`;
            window.history.replaceState({}, '', newUrl);

            onPriceId(priceId);
        }
    }, [searchParams, onPriceId]);

    return null;
}

export default function PricingPage() {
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
                <CheckoutAusUrl
                    sessionUser={sessionUser}
                    isLoadingUser={isLoadingUser}
                    onPriceId={sessionUser && userProfile && !isProcessingCheckout ? handleSelectPlan : undefined}
                />
            </Suspense>
            <PreisGeschichte onSelectPlan={handleSelectPlan} userProfile={userProfile} isLoading={isProcessingCheckout} />
        </>
    );
}
