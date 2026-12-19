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
 * GET /api/auth/outlook: Hinter dem Proxy lautet `request.url` `https://0.0.0.0:8080/...` (interne Bind-Adresse).
 * Redirects und die redirect_uri zu Microsoft muessen trotzdem auf der konfigurierten oeffentlichen Basis-URL liegen.
 */

const mockGetUser = jest.fn();

jest.mock('@/lib/supabase-server', () => ({
  createSupabaseServerClient: jest.fn(() => Promise.resolve({ auth: { getUser: mockGetUser } })),
}));

const BASIS_URL = 'https://mietevo.example';
const INTERNE_URL = 'https://0.0.0.0:8080/api/auth/outlook';

const env = process.env as Record<string, string | undefined>;
const urspruenglich = {
  base: env.NEXT_PUBLIC_BASE_URL,
  clientId: env.OUTLOOK_CLIENT_ID,
  tenantId: env.OUTLOOK_TENANT_ID,
};

function restore(name: string, value: string | undefined) {
  if (value === undefined) delete env[name];
  else env[name] = value;
}

beforeEach(() => {
  jest.clearAllMocks();
  env.NEXT_PUBLIC_BASE_URL = BASIS_URL;
  env.OUTLOOK_CLIENT_ID = 'test-client-id';
  env.OUTLOOK_TENANT_ID = 'test-tenant-id';
  mockGetUser.mockResolvedValue({ data: { user: { id: 'user-123' } }, error: null });
});

afterAll(() => {
  restore('NEXT_PUBLIC_BASE_URL', urspruenglich.base);
  restore('OUTLOOK_CLIENT_ID', urspruenglich.clientId);
  restore('OUTLOOK_TENANT_ID', urspruenglich.tenantId);
});

describe('GET /api/auth/outlook', () => {
  it('leitet ohne Anmeldung auf die Login-Seite der Basis-URL um (nie auf 0.0.0.0)', async () => {
    mockGetUser.mockResolvedValue({ data: { user: null }, error: null });

    const response = await GET(anfrage(INTERNE_URL));

    expect(response.status).toBe(307);
    const location = response.headers.get('location') ?? '';
    expect(location).toBe(`${BASIS_URL}/auth/login`);
    expect(location).not.toContain('0.0.0.0');
  });

  it('bildet die redirect_uri fuer Microsoft aus der Basis-URL', async () => {
    const response = await GET(anfrage(INTERNE_URL));

    expect(response.status).toBe(307);
    const location = new URL(response.headers.get('location') ?? '');
    expect(location.origin).toBe('https://login.microsoftonline.com');
    expect(location.searchParams.get('redirect_uri')).toBe(`${BASIS_URL}/api/auth/outlook/callback`);
    expect(location.searchParams.get('client_id')).toBe('test-client-id');
    expect(location.toString()).not.toContain('0.0.0.0');
  });
});
