/**
 * @jest-environment node
 */
import { NextRequest, NextResponse } from 'next/server'
import { GET } from './route'
import { requireAuthenticatedUserForApi } from '@/lib/server/route-access'
import { evaluatePermission } from '@/lib/permissions-core'

jest.mock('@/lib/server/route-access', () => ({
  requireAuthenticatedUserForApi: jest.fn(),
}))

jest.mock('@/lib/permissions-core', () => ({
  evaluatePermission: jest.fn(),
}))

const originalEnv = process.env
const originalFetch = global.fetch

function makeRequest(query = '') {
  return new NextRequest(`http://localhost/api/ai-analytics${query ? `?${query}` : ''}`)
}

function mockAuth(orgId: string | null = 'org-1', orgError: unknown = null) {
  const rpc = jest.fn().mockResolvedValue({ data: orgId, error: orgError })
  ;(requireAuthenticatedUserForApi as jest.Mock).mockResolvedValue({
    user: { id: 'user-1' },
    supabase: { rpc },
  })
  return { rpc }
}

describe('GET /api/ai-analytics', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    process.env = {
      ...originalEnv,
      POSTHOG_HOST: 'https://eu.posthog.com',
      POSTHOG_PROJECT_ID: '12345',
      POSTHOG_PERSONAL_API_KEY: 'phx_test_key',
    }
    global.fetch = jest.fn()
  })

  afterAll(() => {
    process.env = originalEnv
    global.fetch = originalFetch
  })

  it('returns auth response when unauthenticated', async () => {
    ;(requireAuthenticatedUserForApi as jest.Mock).mockResolvedValue(
      NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    )

    const res = await GET(makeRequest())
    expect(res.status).toBe(401)
  })

  it('returns 400 when date format or granularity is invalid', async () => {
    mockAuth('org-1')

    const badDateRes = await GET(makeRequest('date_from=invalid'))
    expect(badDateRes.status).toBe(400)

    const badGranularityRes = await GET(makeRequest('granularity=year'))
    expect(badGranularityRes.status).toBe(400)
  })

  it('returns 400 when no active organization is found', async () => {
    mockAuth(null)

    const res = await GET(makeRequest())
    expect(res.status).toBe(400)
  })

  it('returns 500 without calling PostHog when POSTHOG_PROJECT_ID is missing', async () => {
    delete process.env.POSTHOG_PROJECT_ID
    mockAuth('org-1')
    ;(evaluatePermission as jest.Mock).mockResolvedValue(true)

    const res = await GET(makeRequest())
    expect(res.status).toBe(500)
    expect(global.fetch).not.toHaveBeenCalled()
  })

  it('returns 500 when POSTHOG_PERSONAL_API_KEY is missing', async () => {
    delete process.env.POSTHOG_PERSONAL_API_KEY
    mockAuth('org-1')
    ;(evaluatePermission as jest.Mock).mockResolvedValue(true)

    const res = await GET(makeRequest())
    expect(res.status).toBe(500)
    expect(global.fetch).not.toHaveBeenCalled()
  })

  it('uses runtime POSTHOG_PROJECT_ID and scopes rows for admin vs member', async () => {
    mockAuth('org-1')
    ;(evaluatePermission as jest.Mock).mockResolvedValue(false)
    ;(global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      json: async () => ({
        columns: ['date', 'org_id', 'user_id', 'total_tokens'],
        results: [
          ['2026-12-01', 'org-1', 'user-1', 100],
          ['2026-12-01', 'org-1', 'user-2', 200],
          ['2026-12-01', 'org-other', 'user-1', 300],
        ],
      }),
    })

    const res = await GET(makeRequest('date_from=2026-11-01&date_to=2026-12-01&granularity=8h'))
    expect(res.status).toBe(200)
    expect(global.fetch).toHaveBeenCalledWith(
      'https://eu.posthog.com/api/projects/12345/endpoints/org_ai_analytics/run',
      expect.objectContaining({ method: 'POST' })
    )

    const body = await res.json()
    expect(body.role).toBe('member')
    expect(body.active_users).toBeUndefined()
    expect(body.rows).toEqual([
      { date: '2026-12-01', org_id: 'org-1', user_id: 'user-1', total_tokens: 100 },
    ])
  })

  it('returns 502 without leaking upstream details on PostHog failure', async () => {
    mockAuth('org-1')
    ;(evaluatePermission as jest.Mock).mockResolvedValue(true)
    ;(global.fetch as jest.Mock).mockResolvedValue({
      ok: false,
      status: 403,
      text: async () => 'secret-upstream-error',
    })

    const res = await GET(makeRequest())
    expect(res.status).toBe(502)
    const body = await res.json()
    expect(body).toEqual({ error: 'Failed to fetch analytics data' })
  })
})
