import { NextRequest, NextResponse } from 'next/server';
import { resolveUserAndOrg } from '@/lib/auth-utils';
import { proxyToAiService } from '@/lib/ai-service-proxy';
import { UUID_REGEX } from '@/lib/supabase-env';

async function handleRequest(
  req: NextRequest,
  params: Promise<{ id: string }>
): Promise<Response> {
  const { user, orgId, userJwt, errorResponse } = await resolveUserAndOrg(req);
  if (errorResponse) return errorResponse;

  const { id } = await params;
  if (!UUID_REGEX.test(id)) {
    return NextResponse.json({ error: 'Invalid ID format' }, { status: 400 });
  }

  return proxyToAiService(`/api/conversations/${encodeURIComponent(id)}`, req, user.id, orgId, userJwt);
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
): Promise<Response> {
  try {
    return await handleRequest(req, params);
  } catch (err: any) {
    console.error('[GET /api/conversations/[id]] Internal error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
): Promise<Response> {
  try {
    return await handleRequest(req, params);
  } catch (err: any) {
    console.error('[POST /api/conversations/[id]] Internal error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
): Promise<Response> {
  try {
    return await handleRequest(req, params);
  } catch (err: any) {
    console.error('[PATCH /api/conversations/[id]] Internal error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
): Promise<Response> {
  try {
    return await handleRequest(req, params);
  } catch (err: any) {
    console.error('[DELETE /api/conversations/[id]] Internal error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
