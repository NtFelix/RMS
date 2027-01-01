import { act, renderHook } from '@testing-library/react'
import { useTenantPayments } from './use-tenant-payments'
import { createClient } from '@/utils/supabase/client'
import type { TenantBentoItem } from '@/types/tenant-payment'

/**
 * /api/tenants-data needs mieter:ansehen and finanzen:ansehen: 403 PERMISSION_DENIED is "no access" (no error), a
 * failed permission check (503) and every other failure stay an error. Synthetic data.
 */

jest.mock('@/utils/supabase/client', () => ({ createClient: jest.fn() }))
jest.mock('@/hooks/use-toast', () => ({ toast: jest.fn() }))

const TENANTS = [
  {
    id: 't1',
    name: 'Erika Beispiel',
    einzug: '2024-01-01',
    auszug: null,
    nebenkosten: [],
    Wohnungen: { id: 'a1', name: 'Wohnung 1', miete: 500 },
  },
]

type Answer = { status: number; body?: unknown }

function mockFetch(answer: Answer) {
  global.fetch = jest.fn(async () => ({
    ok: answer.status >= 200 && answer.status < 300,
    status: answer.status,
    json: async () => answer.body,
  })) as unknown as typeof fetch
}

async function load() {
  const hook = renderHook(() => useTenantPayments())
  await act(async () => {
    await hook.result.current.fetchData()
  })
  return hook
}

describe('useTenantPayments: Zugriff auf /api/tenants-data', () => {
  beforeEach(() => {
    jest.spyOn(console, 'error').mockImplementation()
  })

  afterEach(() => {
    jest.restoreAllMocks()
  })

  it('laedt mit beiden Rechten die Mieter wie bisher', async () => {
    mockFetch({ status: 200, body: { tenants: TENANTS } })

    const { result } = await load()

    expect(result.current.noAccess).toBe(false)
    expect(result.current.error).toBeNull()
    expect(result.current.loading).toBe(false)
    expect(result.current.data).toEqual([expect.objectContaining({ id: 't1', tenant: 'Erika Beispiel', mieteRaw: 500 })])
  })

  it('behandelt 403 PERMISSION_DENIED als "kein Zugriff", nicht als Fehler', async () => {
    mockFetch({ status: 403, body: { error: 'Permission denied', code: 'PERMISSION_DENIED' } })

    const { result } = await load()

    expect(result.current.noAccess).toBe(true)
    expect(result.current.error).toBeNull()
    expect(result.current.loading).toBe(false)
    expect(result.current.data).toEqual([])
    expect(console.error).not.toHaveBeenCalled()
  })

  it('behandelt 503 PERMISSION_CHECK_FAILED als Fehler, nicht als "kein Zugriff"', async () => {
    mockFetch({ status: 503, body: { error: 'Permission check failed', code: 'PERMISSION_CHECK_FAILED' } })

    const { result } = await load()

    expect(result.current.noAccess).toBe(false)
    expect(result.current.error).toMatch(/Berechtigungen konnten nicht geprüft werden/)
    expect(result.current.data).toEqual([])
  })

  it('behandelt ein 403 ohne Code (z. B. von einem Proxy) als Fehler', async () => {
    mockFetch({ status: 403, body: { error: 'Forbidden' } })

    const { result } = await load()

    expect(result.current.noAccess).toBe(false)
    expect(result.current.error).toBe('Mietzahlungen konnten nicht geladen werden.')
  })

  it('behandelt 500 als Fehler', async () => {
    mockFetch({ status: 500, body: { error: 'Internal server error' } })

    const { result } = await load()

    expect(result.current.noAccess).toBe(false)
    expect(result.current.error).toBe('Mietzahlungen konnten nicht geladen werden.')
  })

  it('setzt "kein Zugriff" bei einem erneuten erfolgreichen Laden zurueck', async () => {
    mockFetch({ status: 403, body: { error: 'Permission denied', code: 'PERMISSION_DENIED' } })
    const { result } = await load()
    expect(result.current.noAccess).toBe(true)

    mockFetch({ status: 200, body: { tenants: TENANTS } })
    await act(async () => {
      await result.current.fetchData()
    })

    expect(result.current.noAccess).toBe(false)
    expect(result.current.data).toHaveLength(1)
  })
})

describe('useTenantPayments: Bezahlt/Unbezahlt umschalten', () => {
  const tenant = {
    id: 't1', tenant: 'Erika Beispiel', apartment: 'Wohnung 1', apartmentId: 'a1', mieteRaw: 500, nebenkostenRaw: 100,
    actualRent: 0, actualNebenkosten: 0, missedPayments: { rentMonths: 0, nebenkostenMonths: 0, totalAmount: 0 }, paid: false,
  } as unknown as TenantBentoItem

  it('legt Miete und Nebenkosten mit den Tags an, an denen sie erkannt werden', async () => {
    mockFetch({ status: 200, body: {} })
    const { result } = renderHook(() => useTenantPayments())

    await act(async () => {
      await result.current.toggleRentPayment(tenant)
    })

    const { entries } = JSON.parse((global.fetch as jest.Mock).mock.calls[0][1].body)
    expect(entries.map((entry: { tags: string[] }) => entry.tags)).toEqual([['Miete'], ['Nebenkosten', 'Vorauszahlung']])
  })

  it('entfernt nur Miete und Vorauszahlung dieses Mieters', async () => {
    const rows = [
      { id: 'miete', tags: ['Miete'], notiz: 'Mietzahlung von Erika Beispiel' },
      { id: 'nk', tags: ['Nebenkosten', 'Vorauszahlung'], notiz: 'Nebenkosten-Vorauszahlung von Erika Beispiel' },
      { id: 'mitbewohner', tags: ['Miete'], notiz: 'Mietzahlung von Max Muster' },
      { id: 'nachzahlung', tags: ['Nebenkosten', 'Nachzahlung'], notiz: null },
      { id: 'kaution', tags: ['Kaution'], notiz: null },
      { id: 'ohne-tags', tags: null, notiz: null },
    ]
    const query: Record<string, jest.Mock> = {}
    for (const method of ['select', 'eq', 'gte']) query[method] = jest.fn(() => query)
    query.lte = jest.fn(async () => ({ data: rows, error: null }))
    const rpc = jest.fn(async () => ({ error: null }))
    ;(createClient as jest.Mock).mockReturnValue({ from: () => query, rpc })
    const { result } = renderHook(() => useTenantPayments())

    await act(async () => {
      await result.current.toggleRentPayment({ ...tenant, paid: true })
    })

    expect((rpc.mock.calls as unknown as [string, { p_record_id: string }][]).map(([, args]) => args.p_record_id)).toEqual(['miete', 'nk'])
  })
})
