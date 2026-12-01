/**
 * @jest-environment node
 */
import { NextRequest } from 'next/server';
import { GET } from './route';
import { requireApiPermission } from '@/lib/api-permissions';
import { PermissionCheckError } from '@/lib/permissions-core';

/**
 * GET /api/einstellungen/api-keys/nutzung (GH-1873): Nutzungsauswertung je API-Key.
 * Geprüft wird: Berechtigung (403/503), Organisation nur serverseitig, harte Filterung je Organisation,
 * Keys ohne Anfragen mit 0, keine IP-Adressen in der Antwort, Fehlerpfade des PostHog-Endpoints.
 * Alle Kennungen und Werte sind fiktiv.
 */

jest.mock('@/lib/api-permissions', () => ({
  requireApiPermission: jest.fn(),
}));

const mockGetUser = jest.fn();
const mockRpc = jest.fn();

jest.mock('@/lib/supabase-server', () => ({
  createSupabaseServerClient: jest.fn(() =>
    Promise.resolve({ auth: { getUser: mockGetUser }, rpc: mockRpc })
  ),
}));

const mockFetch = jest.fn();
const originalFetch = global.fetch;

const FAKE_KEYS = [
  { id: 'key-a', name: 'Buchhaltung', key_prefix: 'mie_live_aaaa', status: 'aktiv' },
  { id: 'key-b', name: 'Ohne Anfragen', key_prefix: 'mie_live_bbbb', status: 'pausiert' },
];

/** Antwort des Endpoints im Spaltenformat; `ip_address` soll nie in der Antwort der Route landen. */
const FAKE_ENDPOINT_RESULT = {
  columns: [
    'date', 'org_id', 'api_key_id', 'request_count', 'error_count', 'query_time_sum_ms', 'query_time_avg_ms',
    'rows_returned_sum', 'query_count_sum', 'response_time_avg_ms', 'ip_address',
  ],
  results: [
    ['2026-11-01', 'org-A', 'key-a', 10, 1, 500, 50, 200, 20, 120, '198.51.100.7'],
    ['2026-11-02', 'org-A', 'key-a', 30, 0, 1500, 50, 600, 60, 200, '198.51.100.8'],
    ['2026-11-01', 'org-B', 'key-a', 999, 999, 9999, 10, 9999, 9999, 10, '203.0.113.9'],
  ],
};

function createRequest(query = ''): NextRequest {
  return new NextRequest(`http://localhost/api/einstellungen/api-keys/nutzung${query}`);
}

function mockEndpointOk(result: unknown = FAKE_ENDPOINT_RESULT) {
  mockFetch.mockResolvedValueOnce({ ok: true, status: 200, json: async () => result });
}

beforeEach(() => {
  jest.clearAllMocks();
  global.fetch = mockFetch as unknown as typeof fetch;
  process.env.POSTHOG_HOST = 'https://posthog.example.test';
  process.env.POSTHOG_PROJECT_ID = '4242';
  process.env.POSTHOG_PERSONAL_API_KEY = 'unit-test-placeholder';
  delete process.env.POSTHOG_API_KEY_USAGE_ENDPOINT_ID;

  mockGetUser.mockResolvedValue({ data: { user: { id: 'user-123' } }, error: null });
  mockRpc.mockImplementation(async (name: string) => {
    if (name === 'current_organisation_id') return { data: 'org-A', error: null };
    if (name === 'api_keys_liste') return { data: FAKE_KEYS, error: null };
    return { data: null, error: null };
  });
  (requireApiPermission as jest.Mock).mockResolvedValue(undefined);
});

afterAll(() => {
  global.fetch = originalFetch;
});

describe('GET /api/einstellungen/api-keys/nutzung', () => {
  it('antwortet mit 401, wenn niemand angemeldet ist', async () => {
    mockGetUser.mockResolvedValueOnce({ data: { user: null }, error: { message: 'no session' } });

    const res = await GET(createRequest());

    expect(res.status).toBe(401);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('antwortet ohne Berechtigung mit 403 (PERMISSION_DENIED), ohne den PostHog-Endpoint aufzurufen', async () => {
    (requireApiPermission as jest.Mock).mockRejectedValueOnce(new Error('Permission denied'));

    const res = await GET(createRequest());

    expect(requireApiPermission).toHaveBeenCalledWith('api_keys', 'verwalten');
    expect(res.status).toBe(403);
    const json = await res.json();
    expect(json.code).toBe('PERMISSION_DENIED');
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('antwortet mit 503 (PERMISSION_CHECK_FAILED), wenn die Berechtigungsprüfung selbst fehlschlägt', async () => {
    (requireApiPermission as jest.Mock).mockRejectedValueOnce(new PermissionCheckError());

    const res = await GET(createRequest());

    expect(res.status).toBe(503);
    const json = await res.json();
    expect(json.code).toBe('PERMISSION_CHECK_FAILED');
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('verwendet die serverseitig ermittelte Organisation und ignoriert org_id aus der Anfrage', async () => {
    mockEndpointOk();

    await GET(createRequest('?org_id=org-B&date_from=2026-11-01&date_to=2026-11-30&granularity=day'));

    expect(mockRpc).toHaveBeenCalledWith('current_organisation_id');
    const [url, init] = mockFetch.mock.calls[0];
    expect(url).toBe('https://posthog.example.test/api/projects/4242/endpoints/api_key_usage/run');
    const body = JSON.parse((init as RequestInit).body as string);
    expect(body.variables).toEqual({
      date_from: '2026-11-01',
      date_to: '2026-11-30',
      org_id: 'org-A',
      granularity: 'day',
    });
  });

  it('fragt für Wochen Tages-Buckets ab und fasst sie je Kalenderwoche (Montag) zusammen', async () => {
    mockEndpointOk();

    const res = await GET(createRequest('?date_from=2026-10-26&date_to=2026-11-08&granularity=week'));

    expect(res.status).toBe(200);
    const body = JSON.parse((mockFetch.mock.calls[0][1] as RequestInit).body as string);
    expect(body.variables.granularity).toBe('day');

    const json = await res.json();
    expect(json.granularity).toBe('week');
    const keyA = json.keys.find((k: { id: string }) => k.id === 'key-a');
    // 2026-11-01 ist ein Sonntag und gehört zur Woche ab Montag 2026-10-26, 2026-11-02 ist ein Montag.
    expect(keyA.series.map((p: { date: string }) => p.date)).toEqual(['2026-10-26', '2026-11-02']);
    expect(keyA.totals.request_count).toBe(40);
  });

  it('übernimmt die Endpoint-ID aus der Umgebungsvariable, wenn gesetzt', async () => {
    process.env.POSTHOG_API_KEY_USAGE_ENDPOINT_ID = 'custom_usage_endpoint';
    mockEndpointOk();

    await GET(createRequest());

    expect(mockFetch.mock.calls[0][0]).toContain('/endpoints/custom_usage_endpoint/run');
  });

  it('zählt nur Zeilen der eigenen Organisation und gibt Keys ohne Anfragen mit 0 aus', async () => {
    mockEndpointOk();

    const res = await GET(createRequest('?date_from=2026-11-01&date_to=2026-11-30'));

    expect(res.status).toBe(200);
    const json = await res.json();
    const byId = Object.fromEntries(json.keys.map((k: { id: string }) => [k.id, k]));

    expect(byId['key-a'].totals.request_count).toBe(40);
    expect(byId['key-a'].totals.error_count).toBe(1);
    expect(byId['key-a'].totals.query_time_sum_ms).toBe(2000);
    expect(byId['key-a'].totals.rows_returned_sum).toBe(800);
    expect(byId['key-a'].totals.query_count_sum).toBe(80);
    expect(byId['key-a'].series).toEqual([
      { date: '2026-11-01', request_count: 10, error_count: 1, rows_returned_sum: expect.any(Number), query_count_sum: expect.any(Number) },
      { date: '2026-11-02', request_count: 30, error_count: 0, rows_returned_sum: expect.any(Number), query_count_sum: expect.any(Number) },
    ]);

    expect(byId['key-b'].totals.request_count).toBe(0);
    expect(byId['key-b'].series).toEqual([]);
    expect(byId['key-b'].name).toBe('Ohne Anfragen');
    expect(byId['key-b'].status).toBe('pausiert');
  });

  it('gibt keine IP-Adressen oder andere nicht vorgesehene Felder aus', async () => {
    mockEndpointOk();

    const res = await GET(createRequest());
    const text = await res.text();

    expect(text).not.toContain('198.51.100');
    expect(text).not.toContain('203.0.113.9');
    expect(text).not.toContain('ip_address');
    expect(text).not.toContain('org-B');
  });

  it('lehnt einen Zeitraum mit Enddatum vor Startdatum ab (400), ohne den Endpoint aufzurufen', async () => {
    const res = await GET(createRequest('?date_from=2026-11-30&date_to=2026-11-01'));

    expect(res.status).toBe(400);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('lehnt eine unbekannte Granularität ab (400)', async () => {
    const res = await GET(createRequest('?granularity=minute'));

    expect(res.status).toBe(400);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('antwortet mit 400, wenn keine aktive Organisation ermittelt werden kann', async () => {
    mockRpc.mockImplementation(async (name: string) =>
      name === 'current_organisation_id' ? { data: null, error: null } : { data: FAKE_KEYS, error: null }
    );

    const res = await GET(createRequest());

    expect(res.status).toBe(400);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('antwortet mit 502 ohne interne Details, wenn der Endpoint fehlschlägt', async () => {
    mockFetch.mockResolvedValueOnce({ ok: false, status: 500, json: async () => ({}) });

    const res = await GET(createRequest());

    expect(res.status).toBe(502);
    const json = await res.json();
    expect(json.error).toBe('Failed to fetch analytics data');
  });

  it('antwortet mit 500, wenn der Endpoint nicht konfiguriert ist', async () => {
    delete process.env.POSTHOG_PERSONAL_API_KEY;

    const res = await GET(createRequest());

    expect(res.status).toBe(500);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('antwortet mit 500 bei leerer/whitespace-only POSTHOG_PROJECT_ID und normalisiert POSTHOG_HOST', async () => {
    process.env.POSTHOG_PROJECT_ID = '   ';
    const resMissing = await GET(createRequest());
    expect(resMissing.status).toBe(500);
    expect(mockFetch).not.toHaveBeenCalled();

    process.env.POSTHOG_PROJECT_ID = ' 4242 ';
    process.env.POSTHOG_HOST = 'https://posthog.example.test///';
    mockEndpointOk();
    const resOk = await GET(createRequest());
    expect(resOk.status).toBe(200);
    expect(mockFetch).toHaveBeenCalledWith(
      'https://posthog.example.test/api/projects/4242/endpoints/api_key_usage/run',
      expect.objectContaining({ method: 'POST' })
    );
  });
});
