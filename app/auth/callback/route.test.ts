import { GET } from './route'
import { createSupabaseServerClient } from '@/lib/supabase-server'

jest.mock('next/server', () => ({
  NextResponse: {
    redirect: (url: string | URL) => ({
      status: 307,
      headers: {
        get: (name: string) => name.toLowerCase() === 'location' ? url.toString() : null,
      },
    }),
  },
}))

jest.mock('@/lib/supabase-server', () => ({
  createSupabaseServerClient: jest.fn(),
}))

jest.mock('@/lib/logging-middleware', () => ({
  logApiRoute: jest.fn(),
}))

jest.mock('@/lib/posthog-helpers', () => ({
  capturePostHogEvent: jest.fn(),
}))

describe('/auth/callback route', () => {
  const mockExchangeCodeForSession = jest.fn()

  beforeEach(() => {
    jest.clearAllMocks()
    ;(createSupabaseServerClient as jest.Mock).mockResolvedValue({
      auth: {
        exchangeCodeForSession: mockExchangeCodeForSession,
      },
    })
    mockExchangeCodeForSession.mockResolvedValue({
      data: {
        user: {
          id: 'user-123',
          created_at: '2026-01-01T00:00:00.000Z',
          last_sign_in_at: '2026-01-02T00:00:00.000Z',
          app_metadata: { provider: 'google' },
        },
      },
      error: null,
    })
  })

  it('redirects social auth users back to a safe requested path', async () => {
    const request = new Request(
      'https://mietevo.de/auth/callback?code=abc&origin=https%3A%2F%2Fmietevo.de&redirect=%2Foauth%2Fconsent%3Fauthorization_id%3Dauth_1234567890'
    )

    const response = await GET(request)
    const location = response.headers.get('location')

    expect(location).toBe(
      'https://mietevo.de/oauth/consent?authorization_id=auth_1234567890&login_success=true&provider=google&is_new_user=false'
    )
  })

  it('falls back to dashboard for unsafe requested redirects', async () => {
    const request = new Request(
      'https://mietevo.de/auth/callback?code=abc&origin=https%3A%2F%2Fmietevo.de&redirect=https%3A%2F%2Fevil.example%2Foauth%2Fconsent'
    )

    const response = await GET(request)
    const location = response.headers.get('location')

    expect(location).toBe(
      'https://mietevo.de/dashboard?login_success=true&provider=google&is_new_user=false'
    )
  })

  describe('email confirmation link', () => {
    const base = 'https://mietevo.de/auth/callback?origin=https%3A%2F%2Fmietevo.de'
    const confirmation = `${base}&flow=email_confirmation`
    const missingVerifier = { message: 'PKCE code verifier not found in storage.', code: 'pkce_code_verifier_not_found' }
    const locationFor = async (url: string) => (await GET(new Request(url))).headers.get('location')

    it('asks for the password when the link was opened in another browser', async () => {
      mockExchangeCodeForSession.mockResolvedValue({ data: { user: null }, error: missingVerifier })

      expect(await locationFor(`${confirmation}&code=abc`)).toBe('https://mietevo.de/auth/login?verified=true')
    })

    it('signs in directly when the link was opened in the same browser', async () => {
      expect(await locationFor(`${confirmation}&code=abc`)).toMatch(/^https:\/\/mietevo\.de\/dashboard\?login_success=true/)
    })

    it.each([
      ['Google or Microsoft sign-in', `${base}&code=abc`],
      ['unknown flow', `${base}&flow=other&code=abc`],
    ])('keeps the error for a failed %s', async (_name, url) => {
      mockExchangeCodeForSession.mockResolvedValue({ data: { user: null }, error: missingVerifier })

      expect(await locationFor(url)).toBe('https://mietevo.de/auth/login?error=auth_failed')
    })

    it('explains a used or expired confirmation link', async () => {
      expect(await locationFor(`${confirmation}&error=access_denied&error_code=otp_expired`)).toBe(
        'https://mietevo.de/auth/login?error=confirmation_link_expired'
      )
      expect(mockExchangeCodeForSession).not.toHaveBeenCalled()
    })

    it.each([
      ['another error', `${confirmation}&error=server_error&error_code=unexpected_failure`],
      ['a link without the marker', `${base}&error=access_denied&error_code=otp_expired`],
    ])('keeps the generic message for %s', async (_name, url) => {
      expect(await locationFor(url)).toBe('https://mietevo.de/auth/login?error=invalid_code')
    })
  })
})
