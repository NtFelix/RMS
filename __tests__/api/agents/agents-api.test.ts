/**
 * @jest-environment node
 */
import { NextRequest } from 'next/server';

let GET_AGENTS: any;
let POST_AGENTS: any;
let GET_AGENT_ID: any;
let PATCH_AGENT_ID: any;
let DELETE_AGENT_ID: any;
let POST_RUN: any;
let GET_RUNS: any;
let GET_RUN_ID: any;
let GET_ACCESS: any;
let POST_ACCESS: any;
let DELETE_ACCESS_MEMBER: any;

const mockRpc = jest.fn();
const mockAuthGetUser = jest.fn();
const mockFrom = jest.fn();

const mockSupabaseClient = {
  auth: { getUser: mockAuthGetUser },
  rpc: mockRpc,
  from: mockFrom,
};

jest.mock('@/lib/supabase-server', () => ({
  createSupabaseServerClient: jest.fn(() => Promise.resolve(mockSupabaseClient)),
}));

beforeAll(async () => {
  const routeAgents = await import('@/app/api/agents/route');
  const routeAgentId = await import('@/app/api/agents/[id]/route');
  const routeRun = await import('@/app/api/agents/[id]/run/route');
  const routeRuns = await import('@/app/api/agents/runs/route');
  const routeRunId = await import('@/app/api/agents/runs/[id]/route');
  const routeAccess = await import('@/app/api/agents/[id]/access/route');
  const routeAccessMember = await import('@/app/api/agents/[id]/access/[mitgliedId]/route');

  GET_AGENTS = routeAgents.GET;
  POST_AGENTS = routeAgents.POST;
  GET_AGENT_ID = routeAgentId.GET;
  PATCH_AGENT_ID = routeAgentId.PATCH;
  DELETE_AGENT_ID = routeAgentId.DELETE;
  POST_RUN = routeRun.POST;
  GET_RUNS = routeRuns.GET;
  GET_RUN_ID = routeRunId.GET;
  GET_ACCESS = routeAccess.GET;
  POST_ACCESS = routeAccess.POST;
  DELETE_ACCESS_MEMBER = routeAccessMember.DELETE;
});

beforeEach(() => {
  jest.clearAllMocks();
  mockAuthGetUser.mockResolvedValue({ data: { user: { id: 'user-123' } }, error: null });
});

function createMockRequest(url: string, options: { method?: string; body?: any; headers?: Record<string, string> } = {}) {
  const { method = 'GET', body, headers = {} } = options;
  const req = new NextRequest(url, {
    method,
    headers: { 'content-type': 'application/json', ...headers },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (body) {
    req.json = async () => body;
  }
  return req;
}

describe('Agents API Endpoints', () => {
  describe('GET /api/agents', () => {
    it('returns 401 if unauthenticated', async () => {
      mockAuthGetUser.mockResolvedValueOnce({ data: { user: null }, error: new Error('Unauthorized') });
      const req = createMockRequest('http://localhost/api/agents');
      const res = await GET_AGENTS(req);
      expect(res.status).toBe(401);
    });

    it('returns list of agents', async () => {
      const sampleAgents = [{ id: 'agent-1', name: 'Test Agent' }];
      mockRpc.mockResolvedValueOnce({ data: sampleAgents, error: null });
      const req = createMockRequest('http://localhost/api/agents');
      const res = await GET_AGENTS(req);
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json).toEqual(sampleAgents);
    });
  });

  describe('POST /api/agents', () => {
    it('validates request payload and creates agent', async () => {
      mockRpc.mockResolvedValueOnce({ data: 'agent-123', error: null });
      const payload = {
        name: 'New Agent',
        anweisungen: 'Perform audit',
        trigger: { type: 'manual' },
      };
      const req = createMockRequest('http://localhost/api/agents', { method: 'POST', body: payload });
      const res = await POST_AGENTS(req);
      expect(res.status).toBe(201);
      const json = await res.json();
      expect(json).toEqual({ id: 'agent-123' });
    });

    it('returns 400 on invalid payload', async () => {
      const req = createMockRequest('http://localhost/api/agents', { method: 'POST', body: { name: '' } });
      const res = await POST_AGENTS(req);
      expect(res.status).toBe(400);
    });
  });

  describe('GET & PATCH & DELETE /api/agents/[id]', () => {
    const params = Promise.resolve({ id: 'agent-123' });

    it('GET returns agent details', async () => {
      mockRpc.mockResolvedValueOnce({ data: { id: 'agent-123', name: 'Agent 123' }, error: null });
      const req = createMockRequest('http://localhost/api/agents/agent-123');
      const res = await GET_AGENT_ID(req, { params });
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.name).toBe('Agent 123');
    });

    it('PATCH updates agent details', async () => {
      mockRpc.mockResolvedValueOnce({ data: null, error: null });
      const req = createMockRequest('http://localhost/api/agents/agent-123', {
        method: 'PATCH',
        body: { name: 'Updated Agent Name' },
      });
      const res = await PATCH_AGENT_ID(req, { params });
      expect(res.status).toBe(200);
    });

    it('DELETE soft-deletes agent', async () => {
      mockRpc.mockResolvedValueOnce({ data: null, error: null });
      const req = createMockRequest('http://localhost/api/agents/agent-123', { method: 'DELETE' });
      const res = await DELETE_AGENT_ID(req, { params });
      expect(res.status).toBe(200);
    });
  });

  describe('POST /api/agents/[id]/run (proxied to AI service)', () => {
    it('proxies run request to AI service', async () => {
      const agentId = '550e8400-e29b-41d4-a716-446655440002';
      const params = Promise.resolve({ id: agentId });
      const { proxyToAiService } = require('@/lib/ai-service-proxy');
      proxyToAiService.mockResolvedValue(new Response(JSON.stringify({ runId: 'run-999' }), { status: 202 }));

      const req = createMockRequest(`http://localhost/api/agents/${agentId}/run`, { method: 'POST' });
      const res = await POST_RUN(req, { params });
      expect(res.status).toBe(202);
      const json = await res.json();
      expect(json.runId).toBe('run-999');
    });
  });

  describe('GET /api/agents/runs and /api/agents/runs/[id] (proxied to AI service)', () => {
    it('GET /api/agents/runs returns list of runs', async () => {
      const { proxyToAiService } = require('@/lib/ai-service-proxy');
      proxyToAiService.mockResolvedValue(new Response(JSON.stringify([{ id: 'run-1' }]), { status: 200 }));

      const req = createMockRequest('http://localhost/api/agents/runs');
      const res = await GET_RUNS(req);
      expect(res.status).toBe(200);
    });

    it('GET /api/agents/runs/[id] returns run details', async () => {
      const runId = '550e8400-e29b-41d4-a716-446655440003';
      const params = Promise.resolve({ id: runId });
      const { proxyToAiService } = require('@/lib/ai-service-proxy');
      proxyToAiService.mockResolvedValue(new Response(JSON.stringify({ id: runId, nachrichten: [] }), { status: 200 }));

      const req = createMockRequest(`http://localhost/api/agents/runs/${runId}`);
      const res = await GET_RUN_ID(req, { params });
      expect(res.status).toBe(200);
    });
  });

  describe('Access Rights Endpoints /api/agents/[id]/access', () => {
    const params = Promise.resolve({ id: 'agent-123' });

    it('GET returns list of access rights', async () => {
      mockRpc.mockResolvedValueOnce({ data: [{ id: 'acc-1', mitglied_id: 'm-1', zugriffs_level: 'view' }], error: null });
      const req = createMockRequest('http://localhost/api/agents/agent-123/access');
      const res = await GET_ACCESS(req, { params });
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json).toHaveLength(1);
    });

    it('POST creates or updates access right', async () => {
      mockRpc.mockResolvedValueOnce({ data: 'acc-123', error: null });
      const payload = { mitgliedId: '550e8400-e29b-41d4-a716-446655440000', zugriffsLevel: 'manage' };
      const req = createMockRequest('http://localhost/api/agents/agent-123/access', { method: 'POST', body: payload });
      const res = await POST_ACCESS(req, { params });
      expect(res.status).toBe(201);
      const json = await res.json();
      expect(json.id).toBe('acc-123');
    });

    it('DELETE /api/agents/[id]/access/[mitgliedId] deletes access right', async () => {
      const memberParams = Promise.resolve({ id: 'agent-123', mitgliedId: 'acc-123' });
      mockRpc.mockResolvedValueOnce({ data: null, error: null });
      const req = createMockRequest('http://localhost/api/agents/agent-123/access/acc-123', { method: 'DELETE' });
      const res = await DELETE_ACCESS_MEMBER(req, { params: memberParams });
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.success).toBe(true);
    });
  });

  describe('Sperre für das Modul "kautionen" (R2)', () => {
    const params = Promise.resolve({ id: 'agent-123' });
    const basePayload = {
      name: 'New Agent',
      anweisungen: 'Perform audit',
      trigger: { type: 'manual' },
    };

    it('POST lehnt Berechtigungen mit dem Modul "kautionen" ab (400) und legt keinen Agenten an', async () => {
      const req = createMockRequest('http://localhost/api/agents', {
        method: 'POST',
        body: { ...basePayload, berechtigungen: { module: { mieter: ['ansehen'], kautionen: ['ansehen'] } } },
      });
      const res = await POST_AGENTS(req);

      expect(res.status).toBe(400);
      const json = await res.json();
      expect(json.error).toContain('Kautionen');
      expect(mockRpc).not.toHaveBeenCalled();
    });

    it('POST lehnt auch abweichend geschriebene Schlüssel ab (Groß-/Kleinschreibung, Leerraum)', async () => {
      const req = createMockRequest('http://localhost/api/agents', {
        method: 'POST',
        body: { ...basePayload, berechtigungen: { module: { ' Kautionen ': ['ansehen'] } } },
      });
      const res = await POST_AGENTS(req);

      expect(res.status).toBe(400);
      expect(mockRpc).not.toHaveBeenCalled();
    });

    it('POST akzeptiert weiterhin Berechtigungen ohne "kautionen" und reicht sie unverändert durch', async () => {
      mockRpc.mockResolvedValueOnce({ data: 'agent-123', error: null });
      mockRpc.mockResolvedValueOnce({ data: null, error: null });
      const berechtigungen = { module: { mieter: ['ansehen'] }, objekte: { haeuser: null } };
      const req = createMockRequest('http://localhost/api/agents', {
        method: 'POST',
        body: { ...basePayload, berechtigungen },
      });
      const res = await POST_AGENTS(req);

      expect(res.status).toBe(201);
      expect(mockRpc).toHaveBeenCalledWith('set_agent_overrides', {
        p_agent_id: 'agent-123',
        p_berechtigungen: berechtigungen,
      });
    });

    it('PATCH lehnt Berechtigungen mit dem Modul "kautionen" ab (400) und ändert nichts', async () => {
      const req = createMockRequest('http://localhost/api/agents/agent-123', {
        method: 'PATCH',
        body: { name: 'Updated Agent Name', berechtigungen: { module: { kautionen: ['ansehen', 'erstellen'] } } },
      });
      const res = await PATCH_AGENT_ID(req, { params });

      expect(res.status).toBe(400);
      const json = await res.json();
      expect(json.error).toContain('Kautionen');
      expect(mockRpc).not.toHaveBeenCalled();
    });

    it('PATCH akzeptiert weiterhin Berechtigungen ohne "kautionen"', async () => {
      mockRpc.mockResolvedValue({ data: null, error: null });
      const req = createMockRequest('http://localhost/api/agents/agent-123', {
        method: 'PATCH',
        body: { berechtigungen: { module: { haeuser: ['ansehen'] } } },
      });
      const res = await PATCH_AGENT_ID(req, { params });

      expect(res.status).toBe(200);
      expect(mockRpc).toHaveBeenCalledWith('set_agent_overrides', expect.objectContaining({ p_agent_id: 'agent-123' }));
    });
  });
});
