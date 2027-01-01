import { createHash, timingSafeEqual } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { NO_CACHE_HEADERS } from '@/lib/constants/http';

const SAFE_ERROR_CODE_PATTERN = /^[A-Za-z0-9_]{1,64}$/;

function isNonEmptyString(value: unknown): value is string {
    return typeof value === 'string' && value.trim().length > 0;
}

function constantTimeEquals(provided: string, expected: string): boolean {
    const hashA = createHash('sha256').update(provided).digest();
    const hashB = createHash('sha256').update(expected).digest();
    return timingSafeEqual(hashA, hashB);
}

/**
 * OAuth Token Exchange Endpoint
 *
 * This endpoint handles the authorization code exchange for access tokens.
 * It proxies the request to Supabase's token endpoint.
 */
export async function POST(request: NextRequest) {
    try {
        let rawBody: unknown;
        try {
            rawBody = await request.json();
        } catch {
            return NextResponse.json(
                { error: 'invalid_request', error_description: 'Invalid JSON request body' },
                { status: 400, headers: NO_CACHE_HEADERS }
            );
        }

        if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
            return NextResponse.json(
                { error: 'invalid_request', error_description: 'Request body must be a JSON object' },
                { status: 400, headers: NO_CACHE_HEADERS }
            );
        }

        const {
            grant_type,
            code,
            client_id,
            client_secret,
            redirect_uri,
            code_verifier,
        } = rawBody as Record<string, unknown>;

        // Mock registry - in production this should be in a database or env var.
        const ALLOWED_CLIENTS: Record<string, string | null> = Object.create(null);

        const configuredClientId = process.env.OAUTH_CLIENT_ID?.trim();
        if (configuredClientId) {
            const configuredClientSecret = process.env.OAUTH_CLIENT_SECRET?.trim() || null;
            ALLOWED_CLIENTS[configuredClientId] = configuredClientSecret;
        }

        // Validate required fields
        if (
            !isNonEmptyString(grant_type) ||
            !isNonEmptyString(code) ||
            !isNonEmptyString(client_id) ||
            !isNonEmptyString(redirect_uri) ||
            !isNonEmptyString(code_verifier)
        ) {
            return NextResponse.json(
                { error: 'invalid_request', error_description: 'Missing required parameters' },
                { status: 400, headers: NO_CACHE_HEADERS }
            );
        }

        if (Object.keys(ALLOWED_CLIENTS).length === 0) {
            console.error('CRITICAL: No OAuth clients configured. Rejecting token exchange request.');
            return NextResponse.json(
                { error: 'invalid_client', error_description: 'Client authentication failed: server not configured.' },
                { status: 500, headers: NO_CACHE_HEADERS }
            );
        }

        if (!Object.prototype.hasOwnProperty.call(ALLOWED_CLIENTS, client_id)) {
            return NextResponse.json(
                { error: 'invalid_client', error_description: 'Unknown client_id' },
                { status: 401, headers: NO_CACHE_HEADERS }
            );
        }

        const expectedSecret = ALLOWED_CLIENTS[client_id];
        if (expectedSecret) {
            if (typeof client_secret !== 'string' || !constantTimeEquals(client_secret, expectedSecret)) {
                return NextResponse.json(
                    { error: 'invalid_client', error_description: 'Invalid client_secret' },
                    { status: 401, headers: NO_CACHE_HEADERS }
                );
            }
        }

        const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
        const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
        if (!supabaseUrl || !supabaseAnonKey) {
            console.error('CRITICAL: Supabase configuration missing for OAuth token exchange.');
            return NextResponse.json(
                { error: 'server_error', error_description: 'Server not configured' },
                { status: 500, headers: NO_CACHE_HEADERS }
            );
        }

        const supabaseTokenUrl = `${supabaseUrl}/auth/v1/token?grant_type=pkce`;
        const tokenRequestBody = {
            auth_code: code,
            code_verifier,
        };

        const tokenResponse = await fetch(supabaseTokenUrl, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                apikey: supabaseAnonKey,
            },
            body: JSON.stringify(tokenRequestBody),
        });

        const responseText = await tokenResponse.text();
        console.log('Supabase token response status:', tokenResponse.status);

        if (!tokenResponse.ok) {
            let errorData: { error?: unknown } = {};
            try {
                const parsed: unknown = JSON.parse(responseText);
                if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
                    errorData = parsed as { error?: unknown };
                }
            } catch {
                console.error('Failed to parse error response from Supabase token endpoint', {
                    status: tokenResponse.status,
                });
            }

            const rawErrorCode = typeof errorData.error === 'string' ? errorData.error : '';
            const safeErrorCode = SAFE_ERROR_CODE_PATTERN.test(rawErrorCode)
                ? rawErrorCode
                : 'token_exchange_failed';

            console.error('Supabase token exchange failed', {
                status: tokenResponse.status,
                error: safeErrorCode,
            });

            return NextResponse.json(
                {
                    error: safeErrorCode,
                    error_description: `Token exchange failed (${tokenResponse.status})`,
                },
                { status: tokenResponse.status, headers: NO_CACHE_HEADERS }
            );
        }

        let tokenData: Record<string, unknown>;
        try {
            const parsed: unknown = JSON.parse(responseText);
            if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
                throw new Error('non-object');
            }
            tokenData = parsed as Record<string, unknown>;
        } catch {
            console.error('Failed to parse success response from Supabase token endpoint', {
                status: tokenResponse.status,
            });
            return NextResponse.json(
                { error: 'server_error', error_description: 'Invalid upstream token response' },
                { status: 502, headers: NO_CACHE_HEADERS }
            );
        }

        return NextResponse.json(
            {
                access_token: tokenData.access_token,
                token_type: tokenData.token_type || 'Bearer',
                expires_in: tokenData.expires_in,
                refresh_token: tokenData.refresh_token,
                scope: tokenData.scope || 'email',
            },
            { headers: NO_CACHE_HEADERS }
        );
    } catch (err: unknown) {
        const errorName = err instanceof Error ? err.name : 'UnknownError';
        console.error('Token exchange error', { type: errorName });
        return NextResponse.json(
            { error: 'server_error', error_description: 'Internal server error' },
            { status: 500, headers: NO_CACHE_HEADERS }
        );
    }
}
