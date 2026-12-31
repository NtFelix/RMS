/**
 * @jest-environment node
 */
jest.unmock('@/lib/ai-service-proxy');

import { proxyToAiService } from './ai-service-proxy';

describe('proxyToAiService', () => {
  const originalEnv = process.env;
  const originalFetch = global.fetch;
  let mockFetch: jest.Mock;
  let consoleLogSpy: jest.SpyInstance;
  let consoleErrorSpy: jest.SpyInstance;

  const validUserId = '11111111-1111-4111-8111-111111111111';
  const validOrgId = '22222222-2222-4222-8222-222222222222';
  const validResourceId = '33333333-3333-4333-8333-333333333333';

  beforeEach(() => {
    jest.clearAllMocks();
    process.env = {
      ...originalEnv,
      NODE_ENV: 'production',
      DEV: 'false',
      NEXT_PUBLIC_DEV: 'false',
      AI_SERVICE_URL: 'https://ai.mietevo.de',
      AI_SERVICE_AUTH_SECRET: 'test-ai-secret',
    };
    mockFetch = jest.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    );
    global.fetch = mockFetch as unknown as typeof fetch;
    consoleLogSpy = jest.spyOn(console, 'log').mockImplementation(() => {});
    consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    process.env = originalEnv;
    global.fetch = originalFetch;
    consoleLogSpy.mockRestore();
    consoleErrorSpy.mockRestore();
  });

  describe('valid upstream paths', () => {
    it.each([
      '/api/conversations',
      `/api/conversations/${validResourceId}`,
      '/api/agents/runs',
      `/api/agents/runs/${validResourceId}`,
      `/api/agents/${validResourceId}/run`,
      '/api/chat',
    ])('proxies allowed user path %s using resolved URL', async (path) => {
      const req = new Request(`https://app.mietevo.de${path}`, { method: 'GET' });

      const res = await proxyToAiService(path, req, validUserId, validOrgId, 'user-jwt');

      expect(res.status).toBe(200);
      expect(mockFetch).toHaveBeenCalledTimes(1);
      const [calledUrl, init] = mockFetch.mock.calls[0];
      expect(calledUrl).toBe(`https://ai.mietevo.de${path}`);
      const headers = init.headers as Headers;
      expect(headers.get('X-AI-Service-Auth')).toBe('test-ai-secret');
      expect(headers.get('X-User-Id')).toBe(validUserId);
      expect(headers.get('X-Org-Id')).toBe(validOrgId);
      expect(headers.get('X-User-Jwt')).toBe('user-jwt');
    });

    it('resolves cleanly when AI_SERVICE_URL has a trailing slash', async () => {
      process.env.AI_SERVICE_URL = 'https://ai.mietevo.de/';
      const req = new Request('https://app.mietevo.de/api/chat', { method: 'POST', body: '{}' });
      (req as { text: () => Promise<string> }).text = async () => '{}';

      const res = await proxyToAiService('/api/chat', req, validUserId, validOrgId, 'user-jwt');

      expect(res.status).toBe(200);
      expect(mockFetch).toHaveBeenCalledTimes(1);
      expect(mockFetch.mock.calls[0][0]).toBe('https://ai.mietevo.de/api/chat');
    });

    it('allows internal system callers to proxy /api/cron/cleanup-runs', async () => {
      const req = new Request('https://app.mietevo.de/api/cron/cleanup-runs', { method: 'POST' });
      (req as { text: () => Promise<string> }).text = async () => '';

      const res = await proxyToAiService('/api/cron/cleanup-runs', req, 'system', 'system');

      expect(res.status).toBe(200);
      expect(mockFetch).toHaveBeenCalledTimes(1);
      expect(mockFetch.mock.calls[0][0]).toBe('https://ai.mietevo.de/api/cron/cleanup-runs');
    });
  });

  describe('malformed paths, traversal, and encoded separators', () => {
    it.each([
      ['missing leading slash', 'api/conversations/123'],
      ['absolute external URL', 'https://evil.example/api/chat'],
      ['protocol-relative URL', '//evil.example/api/chat'],
      ['parent traversal', '/api/conversations/../cron/cleanup-runs'],
      ['nested parent traversal', '/api/agents/runs/../../api/cron/cleanup-runs'],
      ['backslash separator', '/api/conversations/a\\b'],
      ['query string delimiter', '/api/conversations/123?extra=1'],
      ['fragment delimiter', '/api/conversations/123#section'],
      ['encoded slash lowercase', '/api/conversations/a%2fb'],
      ['encoded slash uppercase', '/api/conversations/a%2Fb'],
      ['encoded backslash', '/api/conversations/a%5cb'],
      ['encoded question mark', '/api/conversations/marker-id%3Fextra%3D1'],
      ['encoded hash', '/api/conversations/id%23frag'],
      ['encoded dot', '/api/conversations/%2e%2e/cron/cleanup-runs'],
      ['control character', '/api/conversations/id\r\nX-Injected: 1'],
      ['disallowed prefix', '/api/internal/admin'],
      ['prefix boundary bypass', '/api/conversations-evil/123'],
      ['chat prefix boundary bypass', '/api/chat-admin'],
      ['disallowed cron subpath for system caller', '/api/cron/other-job'],
    ])('rejects %s (%s) with 400 and never calls fetch', async (_label, badPath) => {
      const req = new Request('https://app.mietevo.de/api/conversations', { method: 'GET' });

      const res = await proxyToAiService(badPath, req, 'system', 'system');

      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ error: 'Invalid proxy path' });
      expect(mockFetch).not.toHaveBeenCalled();
    });
  });

  describe('cron path access control', () => {
    it('rejects non-system user calling /api/cron/cleanup-runs with 403 and zero fetch calls', async () => {
      const req = new Request('https://app.mietevo.de/api/cron/cleanup-runs', { method: 'POST' });

      const res = await proxyToAiService(
        '/api/cron/cleanup-runs',
        req,
        validUserId,
        validOrgId,
        'user-jwt'
      );

      expect(res.status).toBe(403);
      expect(await res.json()).toEqual({ error: 'Forbidden proxy path' });
      expect(mockFetch).not.toHaveBeenCalled();
    });

    it('rejects caller with userJwt even if userId/orgId are system', async () => {
      const req = new Request('https://app.mietevo.de/api/cron/cleanup-runs', { method: 'POST' });

      const res = await proxyToAiService(
        '/api/cron/cleanup-runs',
        req,
        'system',
        'system',
        'unexpected-jwt'
      );

      expect(res.status).toBe(403);
      expect(await res.json()).toEqual({ error: 'Forbidden proxy path' });
      expect(mockFetch).not.toHaveBeenCalled();
    });
  });
});
