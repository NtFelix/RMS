/**
 * @jest-environment node
 */
import type { NextRequest } from 'next/server';
import { GET } from './route';
import { submitDecisionAction } from '@/app/oauth/consent/actions';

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
 * GET /api/oauth/approve: Die Fehler-Redirects der MCP-OAuth-Freigabe muessen auf der oeffentlichen Basis-URL
 * liegen, auch wenn `request.url` hinter dem Proxy `https://0.0.0.0:8080/...` lautet.
 */

jest.mock('@/app/oauth/consent/actions', () => ({
  submitDecisionAction: jest.fn(),
}));

const BASIS_URL = 'https://mietevo.example';
const INTERNE_URL = 'https://0.0.0.0:8080/api/oauth/approve?authorization_id=auth-123';

const env = process.env as Record<string, string | undefined>;
const urspruenglich = env.NEXT_PUBLIC_BASE_URL;

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, 'error').mockImplementation(() => {});
  env.NEXT_PUBLIC_BASE_URL = BASIS_URL;
});

afterEach(() => {
  jest.restoreAllMocks();
});

afterAll(() => {
  if (urspruenglich === undefined) delete env.NEXT_PUBLIC_BASE_URL;
  else env.NEXT_PUBLIC_BASE_URL = urspruenglich;
});

describe('GET /api/oauth/approve', () => {
  it('antwortet ohne authorization_id mit 400', async () => {
    const response = await GET(anfrage('https://0.0.0.0:8080/api/oauth/approve'));
    expect(response.status).toBe(400);
  });

  it('leitet bei abgelehnter Freigabe auf die Consent-Seite der Basis-URL um (nie auf 0.0.0.0)', async () => {
    (submitDecisionAction as jest.Mock).mockResolvedValue({ success: false, error: 'Abgelaufen' });

    const response = await GET(anfrage(INTERNE_URL));

    expect(response.status).toBe(307);
    const location = new URL(response.headers.get('location') ?? '');
    expect(location.origin).toBe(BASIS_URL);
    expect(location.pathname).toBe('/oauth/consent');
    expect(location.searchParams.get('error')).toBe('approval_failed');
    expect(location.searchParams.get('message')).toBe('Abgelaufen');
  });

  it('leitet bei einer Ausnahme auf die Consent-Seite der Basis-URL um', async () => {
    (submitDecisionAction as jest.Mock).mockRejectedValue(new Error('Boom'));

    const response = await GET(anfrage(INTERNE_URL));

    const location = new URL(response.headers.get('location') ?? '');
    expect(location.origin).toBe(BASIS_URL);
    expect(location.searchParams.get('error')).toBe('server_error');
  });

  it('folgt bei Erfolg dem redirect_to des Autorisierungsservers unveraendert', async () => {
    (submitDecisionAction as jest.Mock).mockResolvedValue({
      success: true,
      redirect_to: 'https://client.example/cb?code=fiktiv',
    });

    const response = await GET(anfrage(INTERNE_URL));

    expect(response.headers.get('location')).toBe('https://client.example/cb?code=fiktiv');
  });
});
