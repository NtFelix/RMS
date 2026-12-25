import { act, renderHook } from '@testing-library/react'
import posthog from 'posthog-js'
import { useFeatureFlagEnabled } from 'posthog-js/react'
import { trackPasskeyLoginFailed, trackPasskeyLoginSuccess } from '@/lib/posthog-auth-events'
import { syncSupportIdentity } from '@/lib/posthog-support'
import { usePasskeySignIn } from './use-passkey-sign-in'

const mockSignIn = jest.fn()
jest.mock('@/utils/supabase/client', () => ({ createClient: () => ({ auth: { signInWithPasskey: mockSignIn } }) }))
jest.mock('posthog-js', () => ({ __esModule: true, default: { has_opted_in_capturing: jest.fn(), identify: jest.fn() } }))
jest.mock('posthog-js/react', () => ({ useFeatureFlagEnabled: jest.fn() }))
jest.mock('@/lib/posthog-support', () => ({ syncSupportIdentity: jest.fn().mockResolvedValue(null) }))
jest.mock('@/lib/posthog-auth-events', () => ({
  trackPasskeyLoginStarted: jest.fn(),
  trackPasskeyLoginSuccess: jest.fn(),
  trackPasskeyLoginFailed: jest.fn(),
}))

const user = { id: 'user-1', email: 'test@example.com', user_metadata: {}, last_sign_in_at: '2026-01-01T00:00:00Z' }

function setup() {
  const callbacks = { onStart: jest.fn(), onSuccess: jest.fn(), onError: jest.fn() }
  return { ...callbacks, ...renderHook(() => usePasskeySignIn(callbacks)) }
}

describe('usePasskeySignIn', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockSignIn.mockReset().mockResolvedValue({ data: { user, session: {} }, error: null })
    jest.mocked(useFeatureFlagEnabled).mockReturnValue(true)
    jest.mocked(posthog.has_opted_in_capturing).mockReturnValue(false)
  })

  it.each([[undefined, false], [false, false], [true, true]])('flag %s means enabled=%s', (flag, enabled) => {
    jest.mocked(useFeatureFlagEnabled).mockReturnValue(flag as boolean)
    expect(setup().result.current.enabled).toBe(enabled)
  })

  it('syncs the support identity before it reports success', async () => {
    const order: string[] = []
    jest.mocked(syncSupportIdentity).mockImplementationOnce(async () => { order.push('support'); return null })
    const { result, onSuccess, onError } = setup()
    onSuccess.mockImplementation(() => order.push('success'))

    await act(() => result.current.signIn())

    expect(order).toEqual(['support', 'success'])
    expect(syncSupportIdentity).toHaveBeenCalledWith(posthog, 'user-1')
    expect(trackPasskeyLoginSuccess).toHaveBeenCalledTimes(1)
    expect(onError).not.toHaveBeenCalled()
    expect(result.current.pending).toBe(false)
  })

  it('identifies the user in PostHog only with consent', async () => {
    const { result } = setup()
    await act(() => result.current.signIn())
    expect(posthog.identify).not.toHaveBeenCalled()

    jest.mocked(posthog.has_opted_in_capturing).mockReturnValue(true)
    await act(() => result.current.signIn())
    expect(posthog.identify).toHaveBeenCalledWith('user-1', expect.objectContaining({ email: 'test@example.com' }))
  })

  it('reports a cancelled prompt without signing in', async () => {
    mockSignIn.mockResolvedValue({ data: null, error: { name: 'NotAllowedError', message: 'cancelled' } })
    const { result, onSuccess, onError } = setup()

    await act(() => result.current.signIn())

    expect(onSuccess).not.toHaveBeenCalled()
    expect(onError).toHaveBeenCalledWith(expect.stringContaining('abgebrochen'))
    expect(trackPasskeyLoginFailed).toHaveBeenCalledWith('passkey_cancelled')
  })

  it('recovers when the SDK throws instead of returning an error', async () => {
    mockSignIn.mockRejectedValue(new TypeError('unexpected'))
    const { result, onSuccess, onError } = setup()

    await act(() => result.current.signIn())

    expect(onSuccess).not.toHaveBeenCalled()
    expect(onError).toHaveBeenCalledTimes(1)
    expect(result.current.pending).toBe(false)
  })

  it('starts only one ceremony on a double click', async () => {
    let finish!: (value: unknown) => void
    mockSignIn.mockReturnValue(new Promise((resolve) => { finish = resolve }))
    const { result, onSuccess } = setup()

    act(() => { void result.current.signIn(); void result.current.signIn() })
    expect(mockSignIn).toHaveBeenCalledTimes(1)
    expect(result.current.pending).toBe(true)

    await act(async () => finish({ data: { user, session: {} }, error: null }))
    expect(onSuccess).toHaveBeenCalledTimes(1)
  })
})
