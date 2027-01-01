import { tool } from 'ai';
import { z } from 'zod';
import { sandboxRpc } from '@/lib/sandbox/runner';
import { agentRuntimeLocalStorage } from '../../mietevo-agent';

export const createAufgabe = tool({
  description: 'Erstellt eine neue Aufgabe (Todo) in einem Haus oder global. Erfordert Berechtigung: aufgaben.erstellen.',
  inputSchema: z.object({
    titel: z.string().trim().min(1).max(200).describe('Titel der Aufgabe'),
    beschreibung: z.string().max(4000).optional().describe('Optionale Beschreibung/Details der Aufgabe'),
    hausId: z.uuid().optional().describe('Optionale Haus-ID, der die Aufgabe zugeordnet wird'),
  }).strict(),
  execute: async ({ titel, beschreibung, hausId }) => {
    const context = agentRuntimeLocalStorage.getStore();
    if (!context?.orgId?.trim()) {
      throw new Error('Missing organisation context for createAufgabe');
    }
    return sandboxRpc('create_aufgabe', {
      p_titel: titel,
      p_beschreibung: beschreibung,
      p_haus_id: hausId,
      p_org_id: context.orgId,
      p_mitglied_id: context.agentMitgliedId,
    }, context.userJwt);
  },
});
