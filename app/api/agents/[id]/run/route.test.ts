/**
 * @jest-environment node
 */
import { NextRequest, NextResponse } from 'next/server';
import { POST } from './route';
import { resolveUserAndOrg } from '@/lib/auth-utils';
import { proxyToAiService } from '@/lib/ai-service-proxy';

jest.mock('@/lib/auth-utils', () => ({
  resolveUserAndOrg: jest.fn(),
}));

jest.mock('@/lib/ai-service-proxy', () => ({
  proxyToAiService: jest.fn(),
}));

describe('/api/agents/[id]/run', () => {
  const validId = '11111111-1111-4111-8111-111111111111';
  const mockAuth = {
    user: { id: '22222222-2222-4222-8222-222222222222' },
    orgId: '33333333-3333-4333-8333-333333333333',
    userJwt: 'jwt-token',
    errorResponse: null,
  };

  beforeEach(() => {
    jest.clearAllMocks();
    (resolveUserAndOrg as jest.Mock).mockResolvedValue(mockAuth);
    (proxyToAiService as jest.Mock).mockResolvedValue(
      NextResponse.json({ ok: true }, { status: 200 })
    );
  });

  it('proxies valid UUID with encoded segment', async () => {
    const req = new NextRequest(`http://localhost/api/agents/${validId}/run`, { method: 'POST' });

    const res = await POST(req, { params: Promise.resolve({ id: validId }) });

    expect(res.status).toBe(200);
    expect(proxyToAiService).toHaveBeenCalledWith(
      `/api/agents/${encodeURIComponent(validId)}/run`,
      req,
      mockAuth.user.id,
      mockAuth.orgId,
      mockAuth.userJwt
    );
  });

  it.each([
    'a/b',
    'a%2Fb',
    'marker-id?extra=1',
    'marker-id%3Fextra%3D1',
    '../cron/cleanup-runs',
    'not-a-uuid',
  ])('rejects malformed ID %s with HTTP 400 before calling proxyToAiService', async (badId) => {
    const req = new NextRequest('http://localhost/api/agents/invalid/run', { method: 'POST' });

    const res = await POST(req, { params: Promise.resolve({ id: badId }) });

    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'Invalid ID format' });
    expect(proxyToAiService).not.toHaveBeenCalled();
  });

  it('returns auth error before validating ID when unauthenticated', async () => {
    (resolveUserAndOrg as jest.Mock).mockResolvedValue({
      user: null,
      orgId: '',
      errorResponse: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }),
    });
    const req = new NextRequest('http://localhost/api/agents/invalid/run', { method: 'POST' });

    const res = await POST(req, { params: Promise.resolve({ id: 'a/b' }) });

    expect(res.status).toBe(401);
    expect(proxyToAiService).not.toHaveBeenCalled();
  });
});
