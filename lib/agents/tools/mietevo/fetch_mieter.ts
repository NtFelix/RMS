import { tool } from 'ai';
import { z } from 'zod';
import { sandboxRpc } from '@/lib/sandbox/runner';
import { agentRuntimeLocalStorage } from '../../mietevo-agent';

const SAFE_SEARCH_PATTERN = /^[^,()\\\u0000-\u001f\u007f]+$/;

export const fetchMieter = tool({
  description: 'Ruft eine Liste von Mietern ab. Erfordert Berechtigung: mieter.ansehen.',
  inputSchema: z.object({
    hausId: z.uuid().optional().describe('Optionale Haus-ID zum Filtern'),
    search: z
      .string()
      .trim()
      .min(1)
      .max(100)
      .regex(SAFE_SEARCH_PATTERN, 'Suchbegriff enthält nicht unterstützte Steuerzeichen')
      .optional()
      .describe('Optionaler Suchbegriff für Name/Email'),
    limit: z.number().int().min(1).max(100).optional().default(50).describe('Maximale Anzahl der zurückzugebenden Mieter'),
  }).strict(),
  execute: async ({ hausId, search, limit }) => {
    const context = agentRuntimeLocalStorage.getStore();
    if (!context?.orgId?.trim()) {
      throw new Error('Missing organisation context for fetchMieter');
    }
    return sandboxRpc('fetch_mieter_list', {
      p_haus_id: hausId,
      p_search: search,
      p_limit: limit,
      p_org_id: context.orgId,
      p_mitglied_id: context.agentMitgliedId,
    }, context.userJwt);
  },
});
