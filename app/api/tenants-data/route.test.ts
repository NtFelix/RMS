/**
 * @jest-environment node
 */
import { GET } from './route';
import { createSupabaseServerClient } from '@/lib/supabase-server';
import { getAccessibleWohnungIds } from '@/lib/object-scope';
import { getTodayISOString } from '@/utils/date-calculations';

/**
 * Leak-Schließung Altfeld "Mieter.kaution" (GH-6): Der Fallback der Route (ohne RPC bzw. bei eingeschränktem
 * Objektzugriff) liest Mieter mit expliziter Spaltenliste ohne "kaution".
 */

jest.mock('@/lib/supabase-server', () => ({
  createSupabaseServerClient: jest.fn(),
}));

jest.mock('@/utils/logger', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

type Result = { data: unknown; error: { message: string } | null };

function createBuilder(result: Result) {
  const builder: Record<string, unknown> = {};
  for (const method of ['select', 'in', 'eq', 'order']) {
    builder[method] = jest.fn(() => builder);
  }
  builder.then = (resolve: (v: Result) => unknown) => Promise.resolve(result).then(resolve);
  return builder as Record<string, jest.Mock>;
}

function setupClient() {
  const mieterBuilder = createBuilder({ data: [], error: null });
  const finanzenBuilder = createBuilder({ data: [], error: null });
  const from = jest.fn((table: string) => (table === 'Mieter' ? mieterBuilder : finanzenBuilder));
  const rpc = jest.fn().mockResolvedValue({ data: null, error: { message: 'RPC nicht verfügbar' } });
  const auth = { getUser: jest.fn().mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null }) };
  (createSupabaseServerClient as jest.Mock).mockResolvedValue({ from, rpc, auth });
  return { from, rpc, mieterBuilder };
}

describe('GET /api/tenants-data (Fallback)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('liest Mieter im Fallback mit expliziter Spaltenliste ohne "kaution" und ohne Wildcard', async () => {
    const { rpc, mieterBuilder } = setupClient();

    const res = await GET(new Request('http://localhost/api/tenants-data'));

    expect(res.status).toBe(200);
    expect(rpc).toHaveBeenCalledWith('fetch_tenant_payment_dashboard_data');

    const selectArg: string = mieterBuilder.select.mock.calls[0][0];
    expect(selectArg).not.toMatch(/\*|kaution/i);
    expect(selectArg).toContain('Wohnungen');
    expect(selectArg).toContain('person:Personen!fk_mieter_person(');
  });

  it('verwendet bei eingeschränktem Objektzugriff ebenfalls die explizite Spaltenliste (ohne RPC)', async () => {
    (getAccessibleWohnungIds as jest.Mock).mockResolvedValueOnce(['wohnung-1']);
    const { rpc, mieterBuilder } = setupClient();

    const res = await GET(new Request('http://localhost/api/tenants-data'));

    expect(res.status).toBe(200);
    expect(rpc).not.toHaveBeenCalled();
    expect(mieterBuilder.in).toHaveBeenCalledWith('wohnung_id', ['wohnung-1']);
    expect(mieterBuilder.select.mock.calls[0][0]).not.toMatch(/\*|kaution/i);
  });
});

describe('GET /api/tenants-data mit Vertragsmiete', () => {
  // Synthetic data: t1 and t2 share contract mv-1 (rent 800), t3 has the own contract mv-2 (rent 300), t4 has none.
  const mieter = (id: string, name: string) => ({
    id,
    name,
    einzug: '2020-01-01',
    auszug: null,
    wohnung_id: 'w1',
    nebenkosten: [],
    Wohnungen: { id: 'w1', name: 'Wohnung 1', miete: 1000 },
  });
  const heute = getTodayISOString();

  function setup() {
    const tabellen: Record<string, unknown[]> = {
      Mieter: [
        { id: 't1', mietverhaeltnis_id: 'mv-1' },
        { id: 't2', mietverhaeltnis_id: 'mv-1' },
        { id: 't3', mietverhaeltnis_id: 'mv-2' },
        { id: 't4', mietverhaeltnis_id: null },
      ],
      Mieter_Mietverhaeltnisse_Mieten: [
        { mietverhaeltnis_id: 'mv-1', gueltig_ab: '2020-01-01', betrag: '800.00' },
        { mietverhaeltnis_id: 'mv-2', gueltig_ab: '2020-01-01', betrag: '300.00' },
      ],
    };
    const from = jest.fn((table: string) => {
      const builder = createBuilder({ data: tabellen[table] ?? [], error: null });
      builder.is = jest.fn(() => builder) as unknown as jest.Mock;
      return builder;
    });
    const rpc = jest.fn().mockResolvedValue({
      data: {
        tenants: [mieter('t1', 'Erika Beispiel'), mieter('t2', 'Max Muster'), mieter('t3', 'Kim Probe'), mieter('t4', 'Alex Test')],
        finances: [{ id: 'f1', wohnung_id: 'w1', name: 'Mietzahlung Wohnung 1', datum: heute, betrag: 800, ist_einnahmen: true, notiz: 'Mietzahlung von Erika Beispiel' }],
      },
      error: null,
    });
    const auth = { getUser: jest.fn().mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null }) };
    (createSupabaseServerClient as jest.Mock).mockResolvedValue({ from, rpc, auth });
  }

  const lade = async (query: string) => {
    setup();
    const res = await GET(new Request(`http://localhost/api/tenants-data${query}`));
    const { tenants } = await res.json();
    return tenants.map((t: Record<string, unknown>) => [t.id, t.sollMiete, t.mietverhaeltnisId, t.actualRent, t.paid]);
  };

  it('nimmt die Miete des Vertrags; eine Zahlung gilt für alle Mieter dieses Vertrags, nicht für andere Verträge', async () => {
    await expect(lade('?miethistorie=1')).resolves.toEqual([
      ['t1', 800, 'mv-1', 800, true],
      ['t2', 800, 'mv-1', 800, true],
      ['t3', 300, 'mv-2', 0, false],
      ['t4', 1000, null, 800, true], // without a contract as before: every payment of the apartment counts
    ]);
  });

  it('rechnet ohne den Schalter wie bisher mit der Wohnungsmiete', async () => {
    await expect(lade('')).resolves.toEqual(['t1', 't2', 't3', 't4'].map((id) => [id, 1000, null, 800, true]));
  });
});
