import { NextRequest, NextResponse } from 'next/server';
import { timingSafeEqual } from 'node:crypto';
import { waitUntil } from '@vercel/functions';
import { createSupabaseUserClient } from '@/lib/sandbox/runner';
import { runAgent } from '@/lib/agents/mietevo-agent';

function timingSafeCompare(a: string | null, b: string | undefined): boolean {
  if (!a || !b) {
    return false;
  }
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);

  if (bufA.byteLength !== bufB.byteLength) {
    timingSafeEqual(bufB, bufB);
    return false;
  }
  return timingSafeEqual(bufA, bufB);
}

export async function POST(req: NextRequest) {
  try {
    const expectedSecret = process.env.AI_SERVICE_AUTH_SECRET;
    const authSecret = req.headers.get('X-AI-Service-Auth') || req.headers.get('x-ai-service-auth');
    
    if (!expectedSecret || !authSecret || !timingSafeCompare(authSecret, expectedSecret)) {
      return NextResponse.json({ error: 'Unauthorized: Invalid service secret' }, { status: 401 });
    }

    const userId = req.headers.get('X-User-Id') || req.headers.get('x-user-id');
    const orgId = req.headers.get('X-Org-Id') || req.headers.get('x-org-id');
    const idempotencyKey = req.headers.get('X-Idempotency-Key') || req.headers.get('x-idempotency-key');

    const body = await req.json().catch(() => ({}));
    const { message, conversationId, agentMitgliedId, agentId, model, userJwt: bodyUserJwt } = body || {};
    const userJwt = req.headers.get('X-User-Jwt') || req.headers.get('x-user-jwt') || bodyUserJwt;

    if (!userId || !orgId || !userJwt) {
      return NextResponse.json({ error: 'Missing required auth fields (userId, orgId, userJwt)' }, { status: 400 });
    }

    // 1. Validate X-User-Id and X-Org-Id against the provided JWT
    const userJwtSupabase = createSupabaseUserClient(userJwt, orgId);
    const { data: { user: jwtUser }, error: jwtError } = await userJwtSupabase.auth.getUser();
    if (jwtError || !jwtUser) {
      return NextResponse.json({ error: 'Invalid JWT' }, { status: 401 });
    }
    if (jwtUser.id !== userId) {
      return NextResponse.json({ error: 'X-User-Id does not match JWT' }, { status: 403 });
    }
    // X-Org-Id is validated implicitly: createSupabaseUserClient(userJwt, orgId) sets
    // current_organisation_id in the Cookie header; if the JWT user is not a member of this org,
    // subsequent RLS-checked queries will return zero rows

    // Validate conversation scoping
    if (conversationId) {
      const { data: conversation, error: convError } = await userJwtSupabase
        .from('KI_Konversationen')
        .select('id')
        .eq('id', conversationId)
        .eq('organisation_id', orgId)
        .is('geloescht_am', null)
        .single();

      if (convError || !conversation) {
        return NextResponse.json({ error: 'Forbidden: Conversation does not belong to this organization or does not exist' }, { status: 403 });
      }
    }

    // Validate agent scoping before inserting messages or invoking service-role runAgent
    if (agentId) {
      const { data: agent, error: agentError } = await userJwtSupabase
        .from('KI_Agenten')
        .select('id')
        .eq('id', agentId)
        .eq('organisation_id', orgId)
        .is('geloescht_am', null)
        .maybeSingle();

      if (agentError || !agent) {
        return NextResponse.json({ error: 'Forbidden: Agent does not belong to this organization or does not exist' }, { status: 403 });
      }
    }

    if (agentMitgliedId) {
      const { data: memberAgent, error: memberAgentError } = await userJwtSupabase
        .from('KI_Agenten')
        .select('id')
        .eq('mitglied_id', agentMitgliedId)
        .eq('organisation_id', orgId)
        .is('geloescht_am', null)
        .maybeSingle();

      if (memberAgentError || !memberAgent) {
        return NextResponse.json({ error: 'Forbidden: Agent member does not belong to this organization or does not exist' }, { status: 403 });
      }
    }

    // 2. Idempotency Check — uses same user RLS client as the insert for consistency
    if (idempotencyKey) {
      const { data: existingMsg } = await userJwtSupabase
        .from('KI_Nachrichten')
        .select('inhalt, status, konversation_id')
        .eq('client_nachricht_id', idempotencyKey)
        .eq('organisation_id', orgId)
        .is('geloescht_am', null)
        .maybeSingle();

      if (existingMsg) {
        if (existingMsg.status === 'abgeschlossen') {
          return NextResponse.json({
            text: existingMsg.inhalt,
            status: existingMsg.status,
            cached: true
          });
        }
        
        if (existingMsg.status === 'gesendet' || existingMsg.status === 'generiert') {
          return NextResponse.json({
            error: 'Generation already in progress',
            conversationId: existingMsg.konversation_id,
            status: existingMsg.status
          }, { status: 409 });
        }
      }
    }

    // 3. Persist user message (using RLS user client)
    const { data: userMsg, error: userMsgError } = await userJwtSupabase
      .from('KI_Nachrichten')
      .insert({
        konversation_id: conversationId,
        organisation_id: orgId,
        agent_id: agentId,
        rolle: 'user',
        inhalt: message,
        status: 'gesendet',
        client_nachricht_id: idempotencyKey || null,
        erstellt_von: userId
      })
      .select('id')
      .single();

    if (userMsgError) {
      // If the idempotency key was already used (unique constraint), return 409
      if (userMsgError.message?.includes('duplicate key') || userMsgError.code === '23505') {
        const existingId = idempotencyKey || '';
        return NextResponse.json({
          error: 'Message with this idempotency key already exists',
          idempotencyKey: existingId,
          status: 'conflict'
        }, { status: 409 });
      }
      console.error('[POST /api/chat/engine] User message creation failed:', userMsgError.code || 'db_error');
      return NextResponse.json({ error: 'User message creation failed' }, { status: 500 });
    }

    // 4. Create Assistant placeholder message (using RLS user client)
    const { data: assistantMsg, error: assistantMsgError } = await userJwtSupabase
      .from('KI_Nachrichten')
      .insert({
        konversation_id: conversationId,
        organisation_id: orgId,
        agent_id: agentId,
        rolle: 'assistant',
        inhalt: '',
        status: 'generiert',
        erstellt_von: userId
      })
      .select('id')
      .single();

    if (assistantMsgError) {
      console.error('[POST /api/chat/engine] Assistant message placeholder creation failed:', assistantMsgError.code || 'db_error');
      return NextResponse.json({ error: 'Assistant message placeholder creation failed' }, { status: 500 });
    }

    // 5. Create Run tracking entry (using RLS user client)
    const { data: run, error: runError } = await userJwtSupabase
      .from('KI_Runs')
      .insert({
        konversation_id: conversationId,
        organisation_id: orgId,
        agent_id: agentId,
        nachricht_id: assistantMsg.id,
        auth_mode: 'user',
        status: 'in_warteschlange',
        ausfuehrungs_typ: 'waituntil',
        erstellt_von: userId
      })
      .select('id')
      .single();

    if (runError) {
      console.error('[POST /api/chat/engine] Run registration failed:', runError.code || 'db_error');
      return NextResponse.json({ error: 'Run registration failed' }, { status: 500 });
    }

    // Set run status to laufend (using RLS user client)
    await userJwtSupabase
      .from('KI_Runs')
      .update({ status: 'laufend', gestartet_am: new Date().toISOString() })
      .eq('id', run.id)
      .eq('organisation_id', orgId)
      .is('geloescht_am', null);

    // 6. Open JSON lines stream
    const encoder = new TextEncoder();
    let streamController: any = null;

    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        streamController = controller;
        try {
          controller.enqueue(encoder.encode(JSON.stringify({ type: 'step_start', stepType: 'thinking', label: 'Antwort generieren...' }) + '\n'));
          controller.enqueue(encoder.encode(JSON.stringify({ type: 'step_done' }) + '\n'));
        } catch (e) {
          if (e instanceof Error && e.message !== 'Controller is already closed') {
            console.error('[engine] Stream start error:', e);
          }
        }
      }
    });

    const backgroundPromise = (async () => {
      try {
        let fullText = '';
        const result = await runAgent({
          runId: run.id,
          conversationId,
          messageId: assistantMsg.id,
          authMode: 'user',
          userId: userId,
          orgId,
          agentMitgliedId,
          agentId,
          userMessage: message,
          userJwt,
          model,
          onToken: (token) => {
            fullText += token;
            if (streamController) {
              try {
                streamController.enqueue(encoder.encode(JSON.stringify({ type: 'content', content: token }) + '\n'));
              } catch (e) {
                if (e instanceof Error && e.message !== 'Controller is already closed') {
                  console.error('[engine] Stream enqueue token error:', e);
                }
              }
            }
          }
        });

        // Update run status to abgeschlossen
        await userJwtSupabase
          .from('KI_Runs')
          .update({
            status: 'abgeschlossen',
            beendet_am: new Date().toISOString(),
            ergebnis: result
          })
          .eq('id', run.id)
          .eq('organisation_id', orgId)
          .is('geloescht_am', null);

        if (streamController) {
          try {
            streamController.enqueue(encoder.encode(JSON.stringify({ type: 'final_reply', reply: fullText || result?.text || '' }) + '\n'));
            streamController.close();
          } catch (e) {
            if (e instanceof Error && e.message !== 'Controller is already closed') {
              console.error('[engine] Stream finalize error:', e);
            }
          }
        }
      } catch (runErr: any) {
        const errMsg = (runErr instanceof Error ? runErr.message : String(runErr)).slice(0, 500);
        console.error('[POST /api/chat/engine] Agent run failed:', runErr instanceof Error ? runErr.name : 'UnknownError');
        await userJwtSupabase
          .from('KI_Runs')
          .update({
            status: 'fehler',
            beendet_am: new Date().toISOString(),
            fehler_meldung: errMsg
          })
          .eq('id', run.id)
          .eq('organisation_id', orgId)
          .is('geloescht_am', null);

        if (streamController) {
          try {
            streamController.enqueue(encoder.encode(JSON.stringify({ type: 'error', message: 'Agent execution failed' }) + '\n'));
            streamController.close();
          } catch (e) {
            if (e instanceof Error && e.message !== 'Controller is already closed') {
              console.error('[engine] Stream error finalize error:', e);
            }
          }
        }
      }
    })();

    waitUntil(backgroundPromise);

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/plain',
        'Cache-Control': 'no-cache, no-transform',
        'Connection': 'keep-alive',
      }
    });
  } catch (err: any) {
    console.error('[POST /api/chat/engine] Internal error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
