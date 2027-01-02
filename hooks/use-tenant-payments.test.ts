import { act, renderHook } from '@testing-library/react'
import { useTenantPayments } from './use-tenant-payments'
import { createClient } from '@/utils/supabase/client'

/**
 * /api/tenants-data needs mieter:ansehen and finanzen:ansehen: 403 PERMISSION_DENIED is "no access" (no error), a
 * failed permission check (503) and every other failure stay an error. Synthetic data.
 */

jest.mock('@/utils/supabase/client', () => ({ createClient: jest.fn() }))
jest.mock('@/hooks/use-toast', () => ({ toast: jest.fn() }))
const mockFlag = jest.fn<boolean | undefined, []>()
jest.mock('posthog-js/react', () => ({ useFeatureFlagEnabled: () => mockFlag() }))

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

describe('useTenantPayments: Miete aus dem Vertrag', () => {
  // t1 and t2 share a contract, t3 has its own contract in the same apartment
  const mieter = (id: string, name: string, mietverhaeltnisId: string | null, sollMiete: number, vertragMieter: string[], nk = 0) => ({
    ...TENANTS[0],
    id,
    name,
    mietverhaeltnisId,
    sollMiete,
    vertragMieter,
    nebenkosten: nk ? [{ amount: nk, date: '2024-01-01' }] : [],
  })
  const ZU_ZWEIT = ['Erika Beispiel', 'Max Muster']
  const VERTRAEGE = [
    mieter('t1', 'Erika Beispiel', 'mv-1', 800, ZU_ZWEIT, 50),
    mieter('t2', 'Max Muster', 'mv-1', 800, ZU_ZWEIT, 60),
    mieter('t3', 'Kim Probe', 'mv-2', 300, ['Kim Probe'], 30),
  ]

  beforeEach(() => mockFlag.mockReturnValue(true))
  afterEach(() => mockFlag.mockReset())

  it('bucht die Vertragsmiete einmal und die Nebenkosten je Mieter des Vertrags', async () => {
    mockFetch({ status: 200, body: { tenants: VERTRAEGE } })
    const { result } = await load()

    await act(async () => {
      await result.current.toggleRentPayment(result.current.data[0])
    })

    const [url, init] = (global.fetch as jest.Mock).mock.calls.at(-1)
    expect(url).toBe('/api/finance-entries')
    expect(JSON.parse(init.body).entries.map((e: { betrag: number; notiz: string }) => [e.betrag, e.notiz])).toEqual([
      [800, 'Mietzahlung von Erika Beispiel'],
      [50, 'Nebenkosten-Vorauszahlung von Erika Beispiel'],
      [60, 'Nebenkosten-Vorauszahlung von Max Muster'],
    ])
    expect(result.current.data.map((t) => t.paid)).toEqual([true, true, false])
  })

  it('entfernt nur Zahlungen dieses Vertrags, nicht die eines anderen Vertrags in der Wohnung', async () => {
    const rpc = jest.fn().mockResolvedValue({ error: null })
    const zeilen = [
      { id: 'f1', notiz: 'Mietzahlung von Erika Beispiel' },
      { id: 'f2', notiz: 'Nebenkosten-Vorauszahlung von Max Muster' },
      { id: 'f3', notiz: 'Mietzahlung von Kim Probe' },
    ]
    const query: Record<string, unknown> = {}
    for (const methode of ['select', 'eq', 'gte', 'lte']) query[methode] = () => query
    query.or = async () => ({ data: zeilen, error: null })
    ;(createClient as jest.Mock).mockReturnValue({ from: () => query, rpc })
    mockFetch({ status: 200, body: { tenants: VERTRAEGE.map((t) => ({ ...t, paid: true })) } })
    const { result } = await load()

    await act(async () => {
      await result.current.toggleRentPayment(result.current.data[0])
    })

    expect(rpc.mock.calls.map(([, args]) => args.p_record_id)).toEqual(['f1', 'f2'])
    expect(result.current.data.map((t) => t.paid)).toEqual([false, false, true])
  })

  it('lädt nach dem Laden des Schalters neu; eine verspätete alte Antwort überschreibt die neue nicht', async () => {
    mockFlag.mockReturnValue(undefined)
    const offen: Record<string, (antwort: unknown) => void> = {}
    global.fetch = jest.fn((url: string) => new Promise((resolve) => { offen[url] = resolve })) as unknown as typeof fetch
    const antwort = (sollMiete: number) => ({ ok: true, status: 200, json: async () => ({ tenants: [{ ...VERTRAEGE[0], sollMiete }] }) })
    const { result, rerender } = renderHook(() => useTenantPayments())

    const alteFunktion = result.current.fetchData
    await act(async () => { void alteFunktion() })
    mockFlag.mockReturnValue(true)
    rerender()
    expect(result.current.fetchData).not.toBe(alteFunktion) // effects that depend on it run again
    await act(async () => { void result.current.fetchData() })
    await act(async () => offen['/api/tenants-data?miethistorie=1'](antwort(800)))
    await act(async () => offen['/api/tenants-data'](antwort(1000)))

    expect(result.current.data[0].mieteRaw).toBe(800)
    expect(result.current.loading).toBe(false)
  })
})
