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
});
