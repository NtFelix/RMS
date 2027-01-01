/**
 * @jest-environment node
 */

interface RecordedQuery {
  table: string;
  op: 'select' | 'update';
  eqs: Array<[string, unknown]>;
  isNulls: string[];
}

const recordedQueries: RecordedQuery[] = [];

function createMockSupabase() {
  return {
    rpc: jest.fn().mockResolvedValue({ data: null, error: null }),
    from: jest.fn((table: string) => {
      const entry: RecordedQuery = { table, op: 'select', eqs: [], isNulls: [] };
      recordedQueries.push(entry);

      const builder: Record<string, unknown> = {
        select: jest.fn(() => {
          entry.op = 'select';
          return builder;
        }),
        update: jest.fn(() => {
          entry.op = 'update';
          return builder;
        }),
        eq: jest.fn((col: string, val: unknown) => {
          entry.eqs.push([col, val]);
          return builder;
        }),
        is: jest.fn((col: string, val: unknown) => {
          if (val === null) entry.isNulls.push(col);
          return builder;
        }),
        order: jest.fn(() => builder),
        limit: jest.fn().mockResolvedValue({ data: [], error: null }),
        single: jest.fn().mockResolvedValue({ data: null, error: null }),
        then: (resolve: (val: unknown) => unknown) => resolve({ error: null }),
      };
      return builder;
    }),
  };
}

const mockSupabase = createMockSupabase();

jest.mock('@/lib/sandbox/runner', () => ({
  createSupabaseServiceClient: jest.fn(() => mockSupabase),
  sandboxRpc: jest.fn(),
}));

jest.mock('@/app/posthog-server.mjs', () => ({
  getPostHogServer: jest.fn(() => ({
    capture: jest.fn().mockResolvedValue(undefined),
    flush: jest.fn().mockResolvedValue(undefined),
  })),
}));

jest.mock('@ai-sdk/google', () => ({
  createGoogleGenerativeAI: jest.fn(() => jest.fn(() => 'mock-model')),
}));

jest.mock('@ai-sdk/google-vertex', () => ({
  vertex: jest.fn(() => 'mock-vertex-model'),
}));

jest.mock('ai', () => ({
  tool: jest.fn((definition) => definition),
  ToolLoopAgent: jest.fn().mockImplementation(() => ({
    generate: jest.fn().mockResolvedValue({
      text: 'ok',
      usage: { promptTokens: 1, completionTokens: 1 },
    }),
    stream: jest.fn(),
  })),
  isStepCount: jest.fn(),
}));

import { runAgent } from '@/lib/agents/mietevo-agent';

describe('runAgent service-role tenant & soft-delete scoping', () => {
  const ORG_ID = '11111111-1111-1111-1111-111111111111';
  const AGENT_ID = '22222222-2222-2222-2222-222222222222';
  const AGENT_MITGLIED_ID = '33333333-3333-3333-3333-333333333333';
  const CONVERSATION_ID = '44444444-4444-4444-4444-444444444444';
  const MESSAGE_ID = '55555555-5555-5555-5555-555555555555';

  beforeEach(() => {
    recordedQueries.length = 0;
    jest.clearAllMocks();
  });

  it('scopes KI_Agenten (by id), KI_Nachrichten history, and KI_Nachrichten updates to orgId and active rows', async () => {
    await runAgent({
      runId: 'run-1',
      authMode: 'user',
      orgId: ORG_ID,
      agentId: AGENT_ID,
      conversationId: CONVERSATION_ID,
      messageId: MESSAGE_ID,
      userMessage: 'Hallo',
    });

    const agentQuery = recordedQueries.find((q) => q.table === 'KI_Agenten');
    expect(agentQuery).toBeDefined();
    expect(agentQuery!.eqs).toContainEqual(['id', AGENT_ID]);
    expect(agentQuery!.eqs).toContainEqual(['organisation_id', ORG_ID]);
    expect(agentQuery!.isNulls).toContain('geloescht_am');

    const historyQuery = recordedQueries.find((q) => q.table === 'KI_Nachrichten' && q.op === 'select');
    expect(historyQuery).toBeDefined();
    expect(historyQuery!.eqs).toContainEqual(['konversation_id', CONVERSATION_ID]);
    expect(historyQuery!.eqs).toContainEqual(['organisation_id', ORG_ID]);
    expect(historyQuery!.isNulls).toContain('geloescht_am');

    const updateQueries = recordedQueries.filter((q) => q.table === 'KI_Nachrichten' && q.op === 'update');
    expect(updateQueries.length).toBeGreaterThanOrEqual(1);
    for (const q of updateQueries) {
      expect(q.eqs).toContainEqual(['id', MESSAGE_ID]);
      expect(q.eqs).toContainEqual(['organisation_id', ORG_ID]);
      expect(q.isNulls).toContain('geloescht_am');
    }
  });

  it('scopes KI_Agenten lookup by agentMitgliedId to orgId and active rows', async () => {
    await runAgent({
      runId: 'run-2',
      authMode: 'agent',
      orgId: ORG_ID,
      agentMitgliedId: AGENT_MITGLIED_ID,
      userMessage: 'Check',
    });

    const agentQuery = recordedQueries.find((q) => q.table === 'KI_Agenten');
    expect(agentQuery).toBeDefined();
    expect(agentQuery!.eqs).toContainEqual(['mitglied_id', AGENT_MITGLIED_ID]);
    expect(agentQuery!.eqs).toContainEqual(['organisation_id', ORG_ID]);
    expect(agentQuery!.isNulls).toContain('geloescht_am');
  });
});
