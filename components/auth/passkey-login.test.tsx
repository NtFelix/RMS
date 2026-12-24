import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useFeatureFlagEnabled } from 'posthog-js/react'
import AuthModal from './auth-modal'
import LoginContent from './login-content'

const mockSignIn = jest.fn()
const mockSafeRedirect = jest.fn()
jest.mock('@/utils/supabase/client', () => ({ createClient: () => ({ auth: { signInWithPasskey: mockSignIn } }) }))
jest.mock('posthog-js/react', () => ({
  useFeatureFlagEnabled: jest.fn(),
  usePostHog: () => ({ has_opted_in_capturing: () => false }),
}))
jest.mock('@/lib/posthog-support', () => ({ syncSupportIdentity: jest.fn().mockResolvedValue(null) }))
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn(), refresh: jest.fn() }),
  useSearchParams: () => new URLSearchParams('redirect=https://evil.example'),
}))
// jsdom cannot navigate, so the redirect target is checked where it is computed. '#' keeps jsdom on the page.
jest.mock('@/lib/auth-redirects', () => ({
  ...jest.requireActual('@/lib/auth-redirects'),
  getSafeAuthRedirect: (...args: unknown[]) => { mockSafeRedirect(...args); return '#angemeldet' },
}))

const passkeyButton = () => screen.queryByRole('button', { name: 'Mit Passkey anmelden' })
const cancelled = { data: null, error: { name: 'NotAllowedError', message: 'raw browser text' } }

describe('passkey login in page and modal', () => {
  const modalProps = { isOpen: true, onClose: jest.fn(), onAuthenticated: jest.fn(), initialTab: 'login' as const }

  beforeEach(() => {
    jest.clearAllMocks()
    window.location.hash = ''
    mockSignIn.mockReset().mockResolvedValue({ data: { user: { id: 'user-1' }, session: {} }, error: null })
    jest.mocked(useFeatureFlagEnabled).mockReturnValue(true)
  })

  it.each([
    ['page', () => <LoginContent />],
    ['modal', () => <AuthModal {...modalProps} />],
  ])('%s: hides the button without the flag and keeps Google and Microsoft', async (_name, element) => {
    jest.mocked(useFeatureFlagEnabled).mockReturnValue(false)
    render(element())
    expect(await screen.findByRole('button', { name: /Google/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Microsoft/ })).toBeInTheDocument()
    expect(passkeyButton()).not.toBeInTheDocument()
  })

  it.each([
    ['page', () => <LoginContent />],
    ['modal', () => <AuthModal {...modalProps} />],
  ])('%s: shows a cancelled prompt in German and stays signed out', async (_name, element) => {
    mockSignIn.mockResolvedValue(cancelled)
    render(element())
    await userEvent.click(await screen.findByRole('button', { name: 'Mit Passkey anmelden' }))
    expect(await screen.findByText(/Passkey-Vorgang wurde abgebrochen/)).toBeInTheDocument()
    expect(screen.queryByText(/raw browser text/)).not.toBeInTheDocument()
    expect(modalProps.onAuthenticated).not.toHaveBeenCalled()
    expect(mockSafeRedirect).not.toHaveBeenCalled()
  })

  it('page: sends the redirect parameter through the open-redirect check', async () => {
    render(<LoginContent />)
    await userEvent.click(await screen.findByRole('button', { name: 'Mit Passkey anmelden' }))
    await waitFor(() => expect(mockSafeRedirect).toHaveBeenCalledWith('https://evil.example', window.location.origin))
    expect(window.location.hash).toBe('#angemeldet')
  })

  it('modal: reports the login and closes', async () => {
    render(<AuthModal {...modalProps} />)
    await userEvent.click(await screen.findByRole('button', { name: 'Mit Passkey anmelden' }))
    await waitFor(() => expect(modalProps.onAuthenticated).toHaveBeenCalledTimes(1))
    expect(modalProps.onClose).toHaveBeenCalledTimes(1)
  })
})
