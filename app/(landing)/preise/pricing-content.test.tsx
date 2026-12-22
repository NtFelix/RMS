import React from 'react'
import { render, screen } from '@testing-library/react'

const mockHandleAuthFlow = jest.fn()
const mockUseSearchParams = jest.fn()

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
    useSubscriptionUser: () => ({ user: null, profile: null, isLoading: false }),
}))

jest.mock('@/hooks/use-subscription-checkout', () => ({
    useSubscriptionCheckout: () => ({ isProcessingCheckout: false, handleAuthFlow: mockHandleAuthFlow }),
}))

jest.mock('@/hooks/use-auth-redirect-handler', () => ({
    useAuthRedirects: jest.fn(),
}))

import PricingPage from './pricing-content'

describe('PricingPage SSR / Suspense isolation', () => {
    beforeEach(() => {
        jest.clearAllMocks()
    })

    it('renders the pricing section even when useSearchParams suspends', () => {
        mockUseSearchParams.mockImplementation(() => {
            throw new Promise(() => {})
        })

        render(<PricingPage />)

        expect(screen.getByTestId('pricing-section')).toBeInTheDocument()
    })

    it('renders the pricing section and processes redirects when useSearchParams resolves', () => {
        mockUseSearchParams.mockReturnValue(new URLSearchParams())

        render(<PricingPage />)

        expect(screen.getByTestId('pricing-section')).toBeInTheDocument()
        expect(mockUseSearchParams).toHaveBeenCalled()
    })
})
