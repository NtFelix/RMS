/**
 * @jest-environment node
 */
import type { NextRequest } from 'next/server';
import { GET } from './route';

jest.mock('next/server', () => ({
  NextResponse: {
    redirect: (url: string | URL) => ({
      status: 307,
      headers: { get: (name: string) => (name.toLowerCase() === 'location' ? url.toString() : null) },
    }),
    json: (body: unknown, init?: { status?: number }) => ({ status: init?.status ?? 200, json: async () => body }),
  },
}));

/** Minimale Anfrage: die Routen lesen nur `url`, `nextUrl` und `searchParams`. */
function anfrage(url: string) {
  return { url, nextUrl: new URL(url) } as unknown as NextRequest;
}

/**
 * GET /api/auth/outlook/callback: Hinter dem Proxy lautet `request.url` `https://0.0.0.0:8080/...` (interne
 * Bind-Adresse). Alle Redirects und die redirect_uri beim Token-Tausch muessen auf der konfigurierten Basis-URL
 * liegen. `outlook_error` darf nur bekannte Werte tragen und keine weiteren Query-Parameter einschleusen.
 * Alle Kennungen und Tokens sind fiktiv.
 */

const mockGetUser = jest.fn();
const mockFrom = jest.fn();

jest.mock('@/lib/supabase-server', () => ({
  createSupabaseServerClient: jest.fn(() => Promise.resolve({ auth: { getUser: mockGetUser }, from: mockFrom })),
}));

jest.mock('@/lib/encryption', () => ({
  encryptToken: jest.fn(async (token: string) => `enc:${token}`),
}));

const BASIS_URL = 'https://mietevo.example';
const INTERNE_URL = 'https://0.0.0.0:8080/api/auth/outlook/callback';

const env = process.env as Record<string, string | undefined>;
const urspruenglich = {
  base: env.NEXT_PUBLIC_BASE_URL,
  clientId: env.OUTLOOK_CLIENT_ID,
  clientSecret: env.OUTLOOK_CLIENT_SECRET,
  fetch: global.fetch,
};

function restore(name: string, value: string | undefined) {
  if (value === undefined) delete env[name];
  else env[name] = value;
}

function callback(query: string): NextRequest {
  return anfrage(`${INTERNE_URL}${query}`);
}

function locationOf(response: Response): URL {
  const location = response.headers.get('location') ?? '';
  expect(location).not.toContain('0.0.0.0');
  return new URL(location);
}

function stateFor(userId: string): string {
  return Buffer.from(JSON.stringify({ userId })).toString('base64');
}

function jsonAntwort(body: unknown) {
  return { ok: true, json: async () => body, text: async () => JSON.stringify(body) };
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, 'error').mockImplementation(() => {});
  jest.spyOn(console, 'log').mockImplementation(() => {});
  env.NEXT_PUBLIC_BASE_URL = BASIS_URL;
  env.OUTLOOK_CLIENT_ID = 'test-client-id';
  env.OUTLOOK_CLIENT_SECRET = 'test-client-secret';
  mockGetUser.mockResolvedValue({ data: { user: { id: 'user-123' } }, error: null });
});

afterEach(() => {
  jest.restoreAllMocks();
  global.fetch = urspruenglich.fetch;
});

afterAll(() => {
  restore('NEXT_PUBLIC_BASE_URL', urspruenglich.base);
  restore('OUTLOOK_CLIENT_ID', urspruenglich.clientId);
  restore('OUTLOOK_CLIENT_SECRET', urspruenglich.clientSecret);
});

describe('GET /api/auth/outlook/callback', () => {
  it('leitet bei fehlenden Parametern auf die Basis-URL um (nie auf 0.0.0.0)', async () => {
    const response = await GET(callback(''));

    expect(response.status).toBe(307);
    const location = locationOf(response);
    expect(location.origin).toBe(BASIS_URL);
    expect(location.pathname).toBe('/');
    expect(location.searchParams.get('outlook_error')).toBe('missing_params');
  });

  it('leitet bei fehlender Serverkonfiguration auf die Basis-URL um', async () => {
    delete env.OUTLOOK_CLIENT_SECRET;

    const location = locationOf(await GET(callback('?code=abc&state=xyz')));

    expect(location.origin).toBe(BASIS_URL);
    expect(location.searchParams.get('outlook_error')).toBe('server_config_error');
  });

  it('leitet ohne Anmeldung auf die Login-Seite der Basis-URL um', async () => {
    mockGetUser.mockResolvedValue({ data: { user: null }, error: null });

    const location = locationOf(await GET(callback(`?code=abc&state=${stateFor('user-123')}`)));

    expect(location.origin).toBe(BASIS_URL);
    expect(location.pathname).toBe('/auth/login');
    expect(location.searchParams.get('error')).toBe('session_expired');
  });

  it('meldet einen abweichenden State als state_mismatch auf der Basis-URL', async () => {
    const location = locationOf(await GET(callback(`?code=abc&state=${stateFor('anderer-nutzer')}`)));

    expect(location.origin).toBe(BASIS_URL);
    expect(location.searchParams.get('outlook_error')).toBe('state_mismatch');
  });

  describe('outlook_error aus dem error-Parameter', () => {
    it('reicht bekannte Fehlercodes weiter', async () => {
      const location = locationOf(await GET(callback('?error=access_denied')));

      expect(location.origin).toBe(BASIS_URL);
      expect(location.searchParams.get('outlook_error')).toBe('access_denied');
    });

    it('schleust keinen zweiten Parameter ein (error=x&outlook_success=true)', async () => {
      const location = locationOf(await GET(callback('?error=x%26outlook_success%3Dtrue')));

      expect(location.searchParams.get('outlook_error')).toBe('unknown');
      expect(location.searchParams.has('outlook_success')).toBe(false);
      expect([...location.searchParams.keys()]).toEqual(['outlook_error']);
    });

    it('ersetzt auch Werte mit rohem & oder # durch unknown', async () => {
      const response = await GET(callback('?error=x&outlook_success=true'));

      const location = locationOf(response);
      expect(location.searchParams.get('outlook_error')).toBe('unknown');
      expect(location.searchParams.has('outlook_success')).toBe(false);
    });

    it.each(['https://evil.example', '//evil.example', '@evil.example', '..%2F..%2Fx'])(
      'ersetzt %j durch unknown und bleibt auf der Basis-URL',
      async (wert) => {
        const location = locationOf(await GET(callback(`?error=${wert}`)));

        expect(location.origin).toBe(BASIS_URL);
        expect(location.searchParams.get('outlook_error')).toBe('unknown');
      }
    );
  });

  it('nutzt beim Token-Tausch die redirect_uri der Basis-URL und leitet bei Erfolg auf die Basis-URL um', async () => {
    const fetchMock = jest
      .fn()
      .mockResolvedValueOnce(
        jsonAntwort({
          access_token: 'kopf.eyJ0aWQiOiJ0ZXN0LXRlbmFudCJ9.sig',
          refresh_token: 'refresh-fiktiv',
          expires_in: 3600,
        })
      )
      .mockResolvedValueOnce(jsonAntwort({ id: 'profil-1', mail: 'test@example.invalid' }));
    global.fetch = fetchMock as unknown as typeof fetch;

    const selectBuilder: Record<string, unknown> = {};
    selectBuilder.select = jest.fn(() => selectBuilder);
    selectBuilder.eq = jest.fn(() => selectBuilder);
    selectBuilder.single = jest.fn().mockResolvedValue({ data: null });
    mockFrom.mockReturnValue({ ...selectBuilder, insert: jest.fn().mockResolvedValue({ error: null }) });

    const response = await GET(callback(`?code=abc&state=${stateFor('user-123')}`));

    const tokenAufruf = fetchMock.mock.calls[0];
    expect(tokenAufruf[0]).toBe('https://login.microsoftonline.com/common/oauth2/v2.0/token');
    const body = tokenAufruf[1].body as URLSearchParams;
    expect(body.get('redirect_uri')).toBe(`${BASIS_URL}/api/auth/outlook/callback`);

    const location = locationOf(response);
    expect(location.origin).toBe(BASIS_URL);
    expect(location.searchParams.get('outlook_success')).toBe('true');
    expect(location.searchParams.has('outlook_error')).toBe(false);
  });

  it('leitet bei fehlgeschlagenem Token-Tausch auf die Basis-URL um', async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValue({ ok: false, text: async () => 'fehler' }) as unknown as typeof fetch;

    const location = locationOf(await GET(callback(`?code=abc&state=${stateFor('user-123')}`)));

    expect(location.origin).toBe(BASIS_URL);
    expect(location.searchParams.get('outlook_error')).toBe('token_exchange_failed');
  });
});
