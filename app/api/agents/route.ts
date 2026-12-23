import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { z } from 'zod';
import { findBlockedModules } from '@/lib/blocked-modules';

const createAgentSchema = z.object({
  name: z.string().min(1),
  beschreibung: z.string().optional().default(''),
  icon: z.string().optional().nullable(),
  anweisungen: z.string().min(1),
  trigger: z.object({
    type: z.enum(['manual', 'cron', 'webhook', 'db_event']),
    config: z.record(z.string(), z.any()).optional().default({}),
  }),
  aktionen: z.array(z.object({ type: z.string(), config: z.record(z.string(), z.any()).optional().default({}) })).optional().default([]),
  benachrichtigungs_kanaele: z.array(z.object({ type: z.string(), config: z.record(z.string(), z.any()).optional().default({}) })).optional().default([]),
  berechtigungen: z.object({
    module: z.record(z.string(), z.array(z.string())).optional().default({}),
    objekte: z.object({ haeuser: z.array(z.string()).nullable().optional() }).optional().default({ haeuser: null }),
  }).optional(),
});

export async function GET(req: NextRequest) {
  try {
    const supabase = await createSupabaseServerClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { data, error } = await supabase.rpc('get_ki_agenten');
    if (error) {
      console.error('[GET /api/agents] RPC error:', error);
      return NextResponse.json({ error: 'Failed to fetch agents' }, { status: 500 });
    }

    return NextResponse.json(data || []);
  } catch (err: any) {
    console.error('[GET /api/agents] Internal error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const supabase = await createSupabaseServerClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const parsed = createAgentSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json({ error: 'Validation error', details: z.treeifyError(parsed.error) }, { status: 400 });
    }

    const { name, beschreibung, icon, anweisungen, trigger, aktionen, benachrichtigungs_kanaele, berechtigungen } = parsed.data;

    // Das Modul "kautionen" darf Agenten nie zugewiesen werden (R2). Vor dem Anlegen prüfen,
    // damit bei abgelehnter Anfrage kein Agent entsteht.
    const blockedModules = findBlockedModules(berechtigungen);
    if (blockedModules.length > 0) {
      return NextResponse.json(
        { error: 'Das Modul "Kautionen" kann Agenten nicht zugewiesen werden.' },
        { status: 400 }
      );
    }

    const { data: agentId, error: createError } = await supabase.rpc('create_ki_agent', {
      p_name: name,
      p_beschreibung: beschreibung,
      p_icon: icon || null,
      p_anweisungen: anweisungen,
      p_trigger: trigger,
      p_aktionen: aktionen,
      p_benachrichtigungs_kanaele: benachrichtigungs_kanaele,
    });

    if (createError) {
      console.error('[POST /api/agents] RPC error:', createError);
      return NextResponse.json({ error: 'Failed to create agent' }, { status: 500 });
    }

    if (berechtigungen) {
      const { error: overrideError } = await supabase.rpc('set_agent_overrides', {
        p_agent_id: agentId,
        p_berechtigungen: berechtigungen,
      });

      if (overrideError) {
        console.error('[POST /api/agents] Failed to set agent overrides:', overrideError);
        return NextResponse.json({ error: 'Agent created but permissions setup failed' }, { status: 500 });
      }
    }

    return NextResponse.json({ id: agentId }, { status: 201 });
  } catch (err: any) {
    console.error('[POST /api/agents] Internal error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
