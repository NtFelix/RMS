/**
 * @jest-environment node
 */

import { NextRequest } from 'next/server';
import { POST } from '@/app/api/oauth/token/route';

describe('POST /api/oauth/token logging safety', () => {
  const originalFetch = global.fetch;
  const originalEnv = process.env;

  const FAKE_ACCESS_TOKEN = 'sentinel-access-token-do-not-log-12345';
  const FAKE_REFRESH_TOKEN = 'sentinel-refresh-token-do-not-log-67890';
  const FAKE_ERROR_DETAIL = 'sentinel-upstream-secret-detail-abcdef';

  let consoleLogSpy: jest.SpyInstance;
  let consoleWarnSpy: jest.SpyInstance;
  let consoleErrorSpy: jest.SpyInstance;
  let consoleInfoSpy: jest.SpyInstance;

  beforeEach(() => {
    process.env = {
      ...originalEnv,
      OAUTH_CLIENT_ID: 'test-client',
      OAUTH_CLIENT_SECRET: 'test-client-secret',
      NEXT_PUBLIC_SUPABASE_URL: 'https://example.supabase.co',
      NEXT_PUBLIC_SUPABASE_ANON_KEY: 'test-anon-key',
    };
    consoleLogSpy = jest.spyOn(console, 'log').mockImplementation(() => {});
    consoleWarnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
    consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    consoleInfoSpy = jest.spyOn(console, 'info').mockImplementation(() => {});
  });

  afterEach(() => {
    global.fetch = originalFetch;
    process.env = originalEnv;
    jest.restoreAllMocks();
  });

  function collectAllLogs(): string {
    return [
      ...consoleLogSpy.mock.calls,
      ...consoleWarnSpy.mock.calls,
      ...consoleErrorSpy.mock.calls,
      ...consoleInfoSpy.mock.calls,
    ]
      .flat()
      .map((arg) => (typeof arg === 'string' ? arg : JSON.stringify(arg)))
      .join('\n');
  }

  function makeRequest(body: Record<string, unknown>): NextRequest {
    return {
      json: async () => body,
    } as unknown as NextRequest;
  }

  const validBody = {
    grant_type: 'authorization_code',
    code: 'auth-code-123',
    client_id: 'test-client',
    client_secret: 'test-client-secret',
    redirect_uri: 'https://app.example.com/callback',
    code_verifier: 'verifier-123',
  };

  it('never logs access_token, refresh_token, or raw response body on success', async () => {
    const rawResponse = JSON.stringify({
      access_token: FAKE_ACCESS_TOKEN,
      refresh_token: FAKE_REFRESH_TOKEN,
      token_type: 'Bearer',
      expires_in: 3600,
      scope: 'email',
    });

    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => rawResponse,
    } as unknown as Response);

    const res = await POST(makeRequest(validBody));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.access_token).toBe(FAKE_ACCESS_TOKEN);
    expect(json.refresh_token).toBe(FAKE_REFRESH_TOKEN);

    const allLogs = collectAllLogs();
    expect(allLogs).not.toContain(FAKE_ACCESS_TOKEN);
    expect(allLogs).not.toContain(FAKE_REFRESH_TOKEN);
    expect(allLogs).not.toContain(rawResponse);
    expect(allLogs).toContain('200');
  });

  it('logs only status and non-secret error code on upstream error', async () => {
    const rawError = JSON.stringify({
      error: 'invalid_grant',
      error_description: FAKE_ERROR_DETAIL,
    });

    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 400,
      text: async () => rawError,
    } as unknown as Response);

    const res = await POST(makeRequest(validBody));
    expect(res.status).toBe(400);

    const allLogs = collectAllLogs();
    expect(allLogs).not.toContain(FAKE_ERROR_DETAIL);
    expect(allLogs).not.toContain(rawError);
    expect(allLogs).toContain('400');
    expect(allLogs).toContain('invalid_grant');
  });
});
