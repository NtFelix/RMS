/**
 * @jest-environment node
 */

jest.mock('ai', () => ({
  tool: jest.fn((definition) => definition),
  ToolLoopAgent: jest.fn(),
  isStepCount: jest.fn(),
}));

jest.mock('@ai-sdk/google', () => ({
  createGoogleGenerativeAI: jest.fn(() => jest.fn(() => 'mock-model')),
}));

jest.mock('@ai-sdk/google-vertex', () => ({
  vertex: jest.fn(() => 'mock-vertex-model'),
}));

jest.mock('@/lib/sandbox/runner', () => ({
  sandboxRpc: jest.fn(),
  createSupabaseServiceClient: jest.fn(),
}));

jest.mock('@/app/posthog-server.mjs', () => ({
  getPostHogServer: jest.fn(() => ({
    capture: jest.fn(),
    flush: jest.fn(),
  })),
}));

import { createAufgabe } from '@/lib/agents/tools/mietevo/create_aufgabe';
import { fetchFinanzen } from '@/lib/agents/tools/mietevo/fetch_finanzen';
import { fetchMieter } from '@/lib/agents/tools/mietevo/fetch_mieter';
import { getHaeuser } from '@/lib/agents/tools/mietevo/get_haeuser';
import { agentRuntimeLocalStorage } from '@/lib/agents/mietevo-agent';
import { sandboxRpc } from '@/lib/sandbox/runner';

const mockedSandboxRpc = sandboxRpc as jest.MockedFunction<typeof sandboxRpc>;

describe('Mietevo agent tools AI SDK v7 inputSchema', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  const tools = [
    { name: 'createAufgabe', tool: createAufgabe, requiredKeys: ['titel'], optionalKeys: ['beschreibung', 'hausId'] },
    { name: 'fetchFinanzen', tool: fetchFinanzen, requiredKeys: [], optionalKeys: ['hausId', 'limit'] },
    { name: 'fetchMieter', tool: fetchMieter, requiredKeys: [], optionalKeys: ['hausId', 'search', 'limit'] },
    { name: 'getHaeuser', tool: getHaeuser, requiredKeys: [], optionalKeys: ['limit'] },
  ];

  it.each(tools)('$name exposes inputSchema (not legacy parameters)', ({ tool }) => {
    const toolObj = tool as unknown as Record<string, unknown>;
    expect(toolObj.inputSchema).toBeDefined();
    expect(toolObj.parameters).toBeUndefined();
    expect(typeof toolObj.execute).toBe('function');
  });

  it.each(tools)('$name inputSchema validates expected fields with Zod', ({ tool, requiredKeys, optionalKeys }) => {
    const schema = (tool as unknown as { inputSchema: { shape: Record<string, unknown> } }).inputSchema;
    expect(schema.shape).toBeDefined();
    for (const key of [...requiredKeys, ...optionalKeys]) {
      expect(schema.shape).toHaveProperty(key);
    }
  });

  it('createAufgabe inputSchema rejects missing titel and forwards args on execute', async () => {
    const schema = (createAufgabe as unknown as { inputSchema: { safeParse: (v: unknown) => { success: boolean } } }).inputSchema;
    expect(schema.safeParse({}).success).toBe(false);
    expect(schema.safeParse({ titel: 'Heizung prüfen' }).success).toBe(true);

    mockedSandboxRpc.mockResolvedValue({ id: 'a1' });
    await agentRuntimeLocalStorage.run(
      { orgId: 'org-1', agentMitgliedId: 'member-1', userJwt: 'jwt-1' },
      () => createAufgabe.execute!({ titel: 'Heizung prüfen', beschreibung: 'OG 2' }, { toolCallId: 'tc1', messages: [] } as never),
    );
    expect(mockedSandboxRpc).toHaveBeenCalledWith(
      'create_aufgabe',
      {
        p_titel: 'Heizung prüfen',
        p_beschreibung: 'OG 2',
        p_haus_id: undefined,
        p_org_id: 'org-1',
        p_mitglied_id: 'member-1',
      },
      'jwt-1',
    );
  });

  it('createAufgabe rejects empty/oversized fields, invalid UUID, and extra keys', () => {
    const schema = (createAufgabe as unknown as { inputSchema: { safeParse: (v: unknown) => { success: boolean } } }).inputSchema;
    expect(schema.safeParse({ titel: '   ' }).success).toBe(false);
    expect(schema.safeParse({ titel: 'x'.repeat(201) }).success).toBe(false);
    expect(schema.safeParse({ titel: 'OK', beschreibung: 'x'.repeat(4001) }).success).toBe(false);
    expect(schema.safeParse({ titel: 'OK', hausId: 'not-a-uuid' }).success).toBe(false);
    expect(schema.safeParse({ titel: 'OK', extra: 'injected' }).success).toBe(false);
  });

  it.each([
    { name: 'fetchFinanzen', tool: fetchFinanzen },
    { name: 'fetchMieter', tool: fetchMieter },
    { name: 'getHaeuser', tool: getHaeuser },
  ])('$name rejects out-of-range/non-integer limit and unexpected extra keys', ({ tool }) => {
    const schema = (tool as unknown as { inputSchema: { safeParse: (v: unknown) => { success: boolean } } }).inputSchema;
    expect(schema.safeParse({ limit: 0 }).success).toBe(false);
    expect(schema.safeParse({ limit: -5 }).success).toBe(false);
    expect(schema.safeParse({ limit: 101 }).success).toBe(false);
    expect(schema.safeParse({ limit: 1.5 }).success).toBe(false);
    expect(schema.safeParse({ limit: Number.NaN }).success).toBe(false);
    expect(schema.safeParse({ limit: Number.POSITIVE_INFINITY }).success).toBe(false);
    expect(schema.safeParse({ unexpected: true }).success).toBe(false);
    expect(schema.safeParse({ limit: 1 }).success).toBe(true);
    expect(schema.safeParse({ limit: 100 }).success).toBe(true);
  });

  it('fetchMieter rejects oversized search and PostgREST filter injection chars', () => {
    const schema = (fetchMieter as unknown as { inputSchema: { safeParse: (v: unknown) => { success: boolean } } }).inputSchema;
    expect(schema.safeParse({ search: '   ' }).success).toBe(false);
    expect(schema.safeParse({ search: 'a'.repeat(101) }).success).toBe(false);
    expect(schema.safeParse({ search: 'foo,id.neq.0' }).success).toBe(false);
    expect(schema.safeParse({ search: 'foo(bar)' }).success).toBe(false);
    expect(schema.safeParse({ search: 'foo\\bar' }).success).toBe(false);
    expect(schema.safeParse({ search: 'Max Müller' }).success).toBe(true);
    expect(schema.safeParse({ search: 'max@example.de' }).success).toBe(true);
    expect(schema.safeParse({ search: "O'Brien" }).success).toBe(true);
  });

  it.each([
    { name: 'createAufgabe', fn: () => createAufgabe.execute!({ titel: 'Test' }, { toolCallId: 'tc1', messages: [] } as never) },
    { name: 'fetchFinanzen', fn: () => fetchFinanzen.execute!({ limit: 10 }, { toolCallId: 'tc2', messages: [] } as never) },
    { name: 'fetchMieter', fn: () => fetchMieter.execute!({ limit: 10 }, { toolCallId: 'tc3', messages: [] } as never) },
    { name: 'getHaeuser', fn: () => getHaeuser.execute!({ limit: 10 }, { toolCallId: 'tc4', messages: [] } as never) },
  ])('$name fails closed when orgId context is missing or blank', async ({ fn }) => {
    await expect(fn()).rejects.toThrow();
    await expect(
      agentRuntimeLocalStorage.run({ orgId: '   ' }, fn),
    ).rejects.toThrow();
    expect(mockedSandboxRpc).not.toHaveBeenCalled();
  });
});
