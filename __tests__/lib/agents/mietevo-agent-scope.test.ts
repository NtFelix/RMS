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

let mockSingleResult: { data: unknown; error: unknown } = { data: { anweisungen: 'Custom instructions' }, error: null };
let mockLimitResult: { data: unknown; error: unknown } = { data: [], error: null };
let mockRpcResult: { data: unknown; error: unknown } = { data: null, error: null };
let mockToolLoopGenerateImpl: () => Promise<unknown> = async () => ({
  text: 'ok',
  usage: { promptTokens: 1, completionTokens: 1 },
});

function createMockSupabase() {
  return {
    rpc: jest.fn(() => Promise.resolve(mockRpcResult)),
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
        limit: jest.fn(() => Promise.resolve(mockLimitResult)),
        single: jest.fn(() => Promise.resolve(mockSingleResult)),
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
    generate: jest.fn(() => mockToolLoopGenerateImpl()),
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
    mockSingleResult = { data: { anweisungen: 'Custom instructions' }, error: null };
    mockLimitResult = { data: [], error: null };
    mockRpcResult = { data: null, error: null };
    mockToolLoopGenerateImpl = async () => ({
      text: 'ok',
      usage: { promptTokens: 1, completionTokens: 1 },
    });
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

  it('fails closed when orgId is empty or whitespace', async () => {
    await expect(
      runAgent({ runId: 'run-3', authMode: 'user', orgId: '   ', agentId: AGENT_ID }),
    ).rejects.toThrow();
    expect(recordedQueries).toHaveLength(0);
  });

  it('fails closed when set_agent_context RPC returns an error in agent mode', async () => {
    mockRpcResult = { data: null, error: { message: 'rpc failed' } };

    await expect(
      runAgent({ runId: 'run-4', authMode: 'agent', orgId: ORG_ID, agentMitgliedId: AGENT_MITGLIED_ID }),
    ).rejects.toThrow();
    expect(recordedQueries).toHaveLength(0);
  });

  it('fails closed when explicit agentId is missing/foreign-org/soft-deleted or lookup errors', async () => {
    mockSingleResult = { data: null, error: null };
    await expect(
      runAgent({ runId: 'run-5', authMode: 'user', orgId: ORG_ID, agentId: AGENT_ID }),
    ).rejects.toThrow();

    mockSingleResult = { data: null, error: { message: 'db error' } };
    await expect(
      runAgent({ runId: 'run-6', authMode: 'user', orgId: ORG_ID, agentId: AGENT_ID }),
    ).rejects.toThrow();
  });

  it('fails closed when KI_Agenten lookup by agentMitgliedId returns a DB error', async () => {
    mockSingleResult = { data: null, error: { message: 'db error' } };
    await expect(
      runAgent({ runId: 'run-7', authMode: 'agent', orgId: ORG_ID, agentMitgliedId: AGENT_MITGLIED_ID }),
    ).rejects.toThrow();
  });

  it('fails closed when KI_Nachrichten history query returns a DB error', async () => {
    mockLimitResult = { data: null, error: { message: 'history error' } };
    await expect(
      runAgent({ runId: 'run-8', authMode: 'user', orgId: ORG_ID, conversationId: CONVERSATION_ID }),
    ).rejects.toThrow();
  });

  it('truncates oversized fehler_meldung on KI_Nachrichten error update', async () => {
    const longMsg = 'E'.repeat(2000);
    mockToolLoopGenerateImpl = async () => {
      throw new Error(longMsg);
    };

    const capturedUpdates: Array<Record<string, unknown>> = [];
    const origFrom = mockSupabase.from;
    mockSupabase.from = jest.fn((table: string) => {
      const builder = origFrom(table);
      const origUpdate = builder.update as jest.Mock;
      builder.update = jest.fn((payload: Record<string, unknown>) => {
        capturedUpdates.push(payload);
        return origUpdate(payload);
      });
      return builder;
    });

    try {
      await expect(
        runAgent({ runId: 'run-9', authMode: 'user', orgId: ORG_ID, messageId: MESSAGE_ID, userMessage: 'Hi' }),
      ).rejects.toThrow(longMsg);
    } finally {
      mockSupabase.from = origFrom;
    }

    const errorUpdate = capturedUpdates.find((u) => u.status === 'fehler');
    expect(errorUpdate).toBeDefined();
    expect(String(errorUpdate!.fehler_meldung).length).toBeLessThanOrEqual(500);
  });
});
