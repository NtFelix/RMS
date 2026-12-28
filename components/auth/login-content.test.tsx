import { render, screen } from '@testing-library/react'
import LoginContent from './login-content'

let mockSearch = ''
jest.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(mockSearch) }))
jest.mock('@/utils/supabase/client', () => ({ createClient: () => ({ auth: {} }) }))
jest.mock('posthog-js/react', () => ({
  useFeatureFlagEnabled: () => false,
  usePostHog: () => ({ has_opted_in_capturing: () => false }),
}))
jest.mock('@/lib/posthog-support', () => ({ syncSupportIdentity: jest.fn() }))

describe('LoginContent messages from the URL', () => {
  it('asks for the password after the email was confirmed on another device', async () => {
    mockSearch = 'verified=true'
    render(<LoginContent />)

    expect(await screen.findByText(/E-Mail-Adresse bestätigt\. .*mit Ihrem Passwort an/)).toBeInTheDocument()
    expect(screen.queryByText('Anmeldung fehlgeschlagen')).not.toBeInTheDocument()
  })

  it('does not call a used confirmation link a failed sign-in', async () => {
    mockSearch = 'error=confirmation_link_expired'
    render(<LoginContent />)

    expect(await screen.findByText('Bestätigungslink nicht mehr gültig')).toBeInTheDocument()
    expect(screen.getByText(/bereits bestätigt/)).toBeInTheDocument()
    expect(screen.queryByText('Anmeldung fehlgeschlagen')).not.toBeInTheDocument()
  })

  it('keeps the error for other failed sign-ins', async () => {
    mockSearch = 'error=auth_failed'
    render(<LoginContent />)

    expect(await screen.findByText('Anmeldung fehlgeschlagen')).toBeInTheDocument()
    expect(screen.queryByText(/E-Mail-Adresse bestätigt/)).not.toBeInTheDocument()
  })
})
