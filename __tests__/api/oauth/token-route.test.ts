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

    const json = await res.json();
    expect(json.error).toBe('invalid_grant');
    expect(json.error_description).not.toContain(FAKE_ERROR_DETAIL);
  });

  it('never logs redirect_uri query secrets or raw grant_type', async () => {
    const redirectSentinel = 'https://app.example.com/callback?state=sentinel-state-xyz';
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => JSON.stringify({ access_token: FAKE_ACCESS_TOKEN, expires_in: 3600 }),
    } as unknown as Response);

    const res = await POST(makeRequest({ ...validBody, redirect_uri: redirectSentinel }));
    expect(res.status).toBe(200);

    const allLogs = collectAllLogs();
    expect(allLogs).not.toContain('sentinel-state-xyz');
    expect(allLogs).not.toContain(redirectSentinel);
    expect(allLogs).not.toContain('authorization_code');
  });

  it('returns 400 on malformed JSON or non-object request bodies', async () => {
    const badJsonReq = {
      json: async () => {
        throw new SyntaxError('Unexpected token sentinel-bad-json');
      },
    } as unknown as NextRequest;

    const res1 = await POST(badJsonReq);
    expect(res1.status).toBe(400);
    const json1 = await res1.json();
    expect(json1.error).toBe('invalid_request');
    expect(JSON.stringify(json1)).not.toContain('sentinel-bad-json');

    const res2 = await POST({ json: async () => null } as unknown as NextRequest);
    expect(res2.status).toBe(400);

    const res3 = await POST({ json: async () => ['array'] } as unknown as NextRequest);
    expect(res3.status).toBe(400);
  });

  it('returns 400 when required fields are non-strings, whitespace, or code_verifier is missing', async () => {
    const missingVerifier = { ...validBody, code_verifier: '   ' };
    expect((await POST(makeRequest(missingVerifier))).status).toBe(400);

    const nonStringClient = { ...validBody, client_id: 12345 };
    expect((await POST(makeRequest(nonStringClient))).status).toBe(400);

    const blankCode = { ...validBody, code: '   ' };
    expect((await POST(makeRequest(blankCode))).status).toBe(400);
  });

  it('rejects prototype property names as client_id and wrong client_secret values', async () => {
    expect((await POST(makeRequest({ ...validBody, client_id: 'hasOwnProperty' }))).status).toBe(401);
    expect((await POST(makeRequest({ ...validBody, client_id: 'constructor' }))).status).toBe(401);
    expect((await POST(makeRequest({ ...validBody, client_secret: 'wrong-secret' }))).status).toBe(401);
    expect((await POST(makeRequest({ ...validBody, client_secret: 'test-client-secreX' }))).status).toBe(401);
    expect((await POST(makeRequest({ ...validBody, client_secret: 123 }))).status).toBe(401);
  });

  it('rejects whitespace-only OAUTH_CLIENT_ID and missing Supabase config', async () => {
    process.env.OAUTH_CLIENT_ID = '   ';
    expect((await POST(makeRequest(validBody))).status).toBe(500);

    process.env.OAUTH_CLIENT_ID = 'test-client';
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    expect((await POST(makeRequest(validBody))).status).toBe(500);
  });

  it('sanitizes unexpected upstream error codes before logging or returning', async () => {
    const badCode = `leak:${FAKE_ERROR_DETAIL}\nforged-log-line`;
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 400,
      text: async () => JSON.stringify({ error: badCode, message: FAKE_ERROR_DETAIL }),
    } as unknown as Response);

    const res = await POST(makeRequest(validBody));
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error).toBe('token_exchange_failed');
    expect(json.error_description).not.toContain(FAKE_ERROR_DETAIL);

    const allLogs = collectAllLogs();
    expect(allLogs).not.toContain(FAKE_ERROR_DETAIL);
    expect(allLogs).not.toContain('forged-log-line');
  });

  it('returns 502 without leaking response body when upstream 200 is invalid JSON', async () => {
    const invalidJson = `{broken ${FAKE_ACCESS_TOKEN}`;
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => invalidJson,
    } as unknown as Response);

    const res = await POST(makeRequest(validBody));
    expect(res.status).toBe(502);
    const json = await res.json();
    expect(json.error).toBe('server_error');
    expect(JSON.stringify(json)).not.toContain(FAKE_ACCESS_TOKEN);

    const allLogs = collectAllLogs();
    expect(allLogs).not.toContain(FAKE_ACCESS_TOKEN);
    expect(allLogs).not.toContain(invalidJson);
  });

  it('does not leak internal exception messages to callers or logs on fetch failure', async () => {
    global.fetch = jest.fn().mockRejectedValue(new Error(`network boom ${FAKE_ERROR_DETAIL}`));

    const res = await POST(makeRequest(validBody));
    expect(res.status).toBe(500);
    const json = await res.json();
    expect(json.error).toBe('server_error');
    expect(json.error_description).toBe('Internal server error');
    expect(JSON.stringify(json)).not.toContain(FAKE_ERROR_DETAIL);

    const allLogs = collectAllLogs();
    expect(allLogs).not.toContain(FAKE_ERROR_DETAIL);
  });
});
