import { NextResponse } from 'next/server';

function getAiServiceUrl(): string {
  const isDev = process.env.NEXT_PUBLIC_DEV === 'true' || process.env.DEV === 'true' || process.env.NODE_ENV === 'development';
  if (isDev) {
    return process.env.DEV_AI_SERVICE_URL || process.env.AI_SERVICE_URL || 'http://localhost:8080';
  }
  return process.env.AI_SERVICE_URL || 'https://ai.mietevo.de';
}

function getAiServiceSecret(): string | undefined {
  return process.env.AI_SERVICE_AUTH_SECRET;
}

const USER_ALLOWED_PREFIXES = ['/api/conversations', '/api/agents', '/api/chat'] as const;
const INTERNAL_CRON_PREFIX = '/api/cron/cleanup-runs';
const FORBIDDEN_ENCODED_PATTERN = /%(?:2f|5c|3f|23|2e|00|0a|0d)/i;
const CONTROL_CHAR_PATTERN = /[\u0000-\u001f\u007f]/;

function matchesPathPrefix(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

function resolveValidatedTargetUrl(
  baseUrl: string,
  path: string,
  isInternalSystemCaller: boolean
): { url: string; errorResponse: null } | { url: null; errorResponse: Response } {
  if (
    typeof path !== 'string' ||
    !path.startsWith('/') ||
    path.startsWith('//') ||
    path.includes('..') ||
    path.includes('\\') ||
    path.includes('?') ||
    path.includes('#') ||
    FORBIDDEN_ENCODED_PATTERN.test(path) ||
    CONTROL_CHAR_PATTERN.test(path)
  ) {
    return {
      url: null,
      errorResponse: NextResponse.json({ error: 'Invalid proxy path' }, { status: 400 }),
    };
  }

  let baseUrlObj: URL;
  try {
    baseUrlObj = new URL(baseUrl);
  } catch {
    return {
      url: null,
      errorResponse: NextResponse.json({ error: 'Invalid AI service configuration' }, { status: 500 }),
    };
  }

  let resolvedUrl: URL;
  try {
    resolvedUrl = new URL(path, baseUrlObj);
  } catch {
    return {
      url: null,
      errorResponse: NextResponse.json({ error: 'Invalid proxy path' }, { status: 400 }),
    };
  }

  if (
    resolvedUrl.origin !== baseUrlObj.origin ||
    resolvedUrl.search !== '' ||
    resolvedUrl.hash !== ''
  ) {
    return {
      url: null,
      errorResponse: NextResponse.json({ error: 'Invalid proxy path' }, { status: 400 }),
    };
  }

  const { pathname } = resolvedUrl;
  if (pathname.startsWith('/api/cron/')) {
    if (!isInternalSystemCaller) {
      return {
        url: null,
        errorResponse: NextResponse.json({ error: 'Forbidden proxy path' }, { status: 403 }),
      };
    }
    if (!matchesPathPrefix(pathname, INTERNAL_CRON_PREFIX)) {
      return {
        url: null,
        errorResponse: NextResponse.json({ error: 'Invalid proxy path' }, { status: 400 }),
      };
    }
    return { url: resolvedUrl.toString(), errorResponse: null };
  }

  const isAllowedUserPrefix = USER_ALLOWED_PREFIXES.some((prefix) =>
    matchesPathPrefix(pathname, prefix)
  );
  if (!isAllowedUserPrefix) {
    return {
      url: null,
      errorResponse: NextResponse.json({ error: 'Invalid proxy path' }, { status: 400 }),
    };
  }

  return { url: resolvedUrl.toString(), errorResponse: null };
}

export async function proxyToAiService(
  path: string,
  request: Request,
  userId: string,
  orgId: string,
  userJwt?: string,
  body?: unknown,
  timeoutMs: number = 120000
): Promise<Response> {
  const baseUrl = getAiServiceUrl();
  const isInternalSystemCaller = userId === 'system' && orgId === 'system' && !userJwt;
  const { url: targetUrl, errorResponse } = resolveValidatedTargetUrl(
    baseUrl,
    path,
    isInternalSystemCaller
  );
  if (errorResponse || !targetUrl) {
    return errorResponse!;
  }

  console.log(`[AI Proxy] Proxying ${request.method} ${path} to ${targetUrl} (user: ${userId}, org: ${orgId})`);
  const headers = new Headers(request.headers);

  const secret = getAiServiceSecret();
  if (secret) {
    headers.set('X-AI-Service-Auth', secret);
  }
  headers.set('X-User-Id', userId);
  headers.set('X-Org-Id', orgId);
  if (userJwt) {
    headers.set('X-User-Jwt', userJwt);
  }

  const existingTraceId = headers.get('x-trace-id') || headers.get('x-posthog-trace-id') || headers.get('x-request-id');
  const traceId = existingTraceId || crypto.randomUUID();
  headers.set('X-Trace-Id', traceId);

  // Remove headers that shouldn't be forwarded to upstream AI microservice
  headers.delete('authorization');
  headers.delete('cookie');
  headers.delete('host');
  headers.delete('connection');
  headers.delete('content-length');

  const fetchOptions: RequestInit = {
    method: request.method,
    headers,
  };

  if (request.method !== 'GET' && request.method !== 'HEAD') {
    if (body !== undefined) {
      fetchOptions.body = JSON.stringify(body);
      headers.set('Content-Type', 'application/json');
    } else {
      fetchOptions.body = await request.text();
    }
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  fetchOptions.signal = controller.signal;

  try {
    const response = await fetch(targetUrl, fetchOptions);
    const contentType = response.headers.get('content-type') || '';
    console.log(`[AI Proxy] Upstream ${targetUrl} responded: status=${response.status}, contentType=${contentType}`);

    const filteredHeaders = new Headers(response.headers);
    filteredHeaders.delete('transfer-encoding');
    filteredHeaders.delete('connection');
    filteredHeaders.delete('content-encoding');
    filteredHeaders.delete('content-length');
    filteredHeaders.set('X-Trace-Id', traceId);

    if (contentType.includes('text/event-stream')) {
      // Clear the timeout NOW — once we have the headers, we don't want
      // the AbortController to fire mid-stream during long AI generations.
      clearTimeout(timeoutId);

      filteredHeaders.set('Cache-Control', 'no-cache, no-transform');
      filteredHeaders.set('Connection', 'keep-alive');
      filteredHeaders.set('X-Accel-Buffering', 'no');
      filteredHeaders.set('Content-Type', 'text/event-stream');

      // Use an active-reader pattern instead of pipeTo/TransformStream.
      // pipeTo + TransformStream has a known race condition in Next.js
      // App Router where the response can finalize before the async pipe
      // has connected, resulting in an immediately-closed stream on the
      // client side.
      const upstream = response.body;
      if (!upstream) {
        console.error('[AI Proxy] SSE response has no body');
        return new Response('data: {"type":"error","message":"No upstream body"}\n\n', {
          status: 200,
          headers: filteredHeaders,
        });
      }

      const stream = new ReadableStream({
        async start(controller) {
          const reader = upstream.getReader();
          let chunkCount = 0;
          try {
            while (true) {
              const { done, value } = await reader.read();
              if (done) {
                console.log(`[AI Proxy] Upstream stream finished after ${chunkCount} chunks`);
                controller.close();
                break;
              }
              chunkCount++;
              controller.enqueue(value);
            }
          } catch (err) {
            console.error('[AI Proxy] SSE reader error:', err);
            controller.error(err);
          }
        },
        cancel(reason) {
          console.log('[AI Proxy] Downstream cancelled SSE stream:', reason);
          upstream.cancel(reason);
        },
      });

      return new Response(stream, {
        status: response.status,
        headers: filteredHeaders,
      });
    }

    return new Response(response.body, {
      status: response.status,
      headers: filteredHeaders,
    });
  } catch (err: any) {
    if (err.name === 'AbortError') {
      console.error('[AI Proxy] Request timed out for %s', targetUrl);
      return NextResponse.json(
        { error: 'AI Service request timed out' },
        { status: 504 }
      );
    }
    console.error('[AI Proxy] Failed to proxy request to %s:', targetUrl, err);
    return NextResponse.json(
      { error: 'AI Service unavailable' },
      { status: 502 }
    );
  } finally {
    clearTimeout(timeoutId);
  }
}
