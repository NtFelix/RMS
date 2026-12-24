import React from 'react'
import { render, screen } from '@testing-library/react'

const mockHandleAuthFlow = jest.fn()
const mockUseSearchParams = jest.fn()
const mockUseSubscriptionUser = jest.fn()

jest.mock('next/navigation', () => ({
    useSearchParams: () => mockUseSearchParams(),
    useRouter: () => ({ push: jest.fn(), replace: jest.fn(), prefetch: jest.fn(), refresh: jest.fn() }),
}))

jest.mock('@/app/modern/components/pricing', () => ({
    __esModule: true,
    default: () => <section data-testid="pricing-section">Preise &amp; Tarife</section>,
}))

jest.mock('@/components/auth/email-verification-notifier', () => ({
    EmailVerificationNotifier: () => null,
}))

jest.mock('@/hooks/use-subscription-user', () => ({
    useSubscriptionUser: () => mockUseSubscriptionUser(),
}))

jest.mock('@/hooks/use-subscription-checkout', () => ({
    useSubscriptionCheckout: () => ({ isProcessingCheckout: false, handleAuthFlow: mockHandleAuthFlow }),
}))

jest.mock('@/hooks/use-auth-redirect-handler', () => ({
    useAuthRedirects: jest.fn(),
}))

import { useAuthRedirects } from '@/hooks/use-auth-redirect-handler'
import PricingPage from './pricing-content'

describe('PricingPage SSR / Suspense isolation', () => {
    beforeEach(() => {
        jest.clearAllMocks()
        mockUseSubscriptionUser.mockReturnValue({ user: null, profile: null, isLoading: false })
    })

    it('renders the pricing section even when useSearchParams suspends', () => {
        mockUseSearchParams.mockImplementation(() => {
            throw new Promise(() => {})
        })

        render(<PricingPage />)

        expect(screen.getByTestId('pricing-section')).toBeInTheDocument()
    })

    it('runs the auth redirect handling once useSearchParams resolves', () => {
        mockUseSearchParams.mockReturnValue(new URLSearchParams())

        render(<PricingPage />)

        expect(screen.getByTestId('pricing-section')).toBeInTheDocument()
        expect(useAuthRedirects).toHaveBeenCalledWith(null, false)
        expect(mockHandleAuthFlow).not.toHaveBeenCalled()
    })

    it('continues the checkout for ?priceId after login and removes the parameter from the URL', () => {
        const user = { id: 'user-1' }
        const profile = { id: 'user-1' }
        mockUseSubscriptionUser.mockReturnValue({ user, profile, isLoading: false })
        mockUseSearchParams.mockReturnValue(new URLSearchParams('priceId=price_123&ref=mail'))
        const replaceState = jest.spyOn(window.history, 'replaceState').mockImplementation(() => {})

        try {
            render(<PricingPage />)

            expect(mockHandleAuthFlow).toHaveBeenCalledTimes(1)
            expect(mockHandleAuthFlow).toHaveBeenCalledWith(
                user,
                profile,
                'price_123',
                window.location.pathname,
                `${window.location.origin}/preise`
            )
            expect(replaceState).toHaveBeenCalledWith({}, '', `${window.location.pathname}?ref=mail`)
        } finally {
            replaceState.mockRestore()
        }
    })
})
