import { NextResponse, type NextRequest } from "next/server"
import { updateSession } from "@/utils/supabase/middleware"
import posthogProxyConfig from "@/lib/posthog-proxy"
import { SECURITY_HEADERS } from "@/lib/security-headers"
import { createServerClient } from "@supabase/ssr"
import { evaluatePermission, type Modul } from "@/lib/permissions-core"
import { getSupabasePublicEnv, sanitizeOrgId, getOrgCookieHeader } from "@/lib/supabase-env"

const { POSTHOG_PROXY_PATH } = posthogProxyConfig

const MANAGED_ROUTE_PREFIXES = [
  "/auth",
  "/dashboard",
  "/betriebskosten",
  "/finanzen",
  "/haeuser",
  "/wohnungen",
  // Ohne Eintrag in ROUTE_PERMISSIONS: haeuser oder wohnungen genügt, das prüft die Seite
  "/objekte",
  "/mieter",
  "/kontakte",
  "/todos",
  "/mails",
  "/suche",
  "/dateien",
  "/oauth",
  "/checkout/success",
  "/organisation",
  "/agenten",
]

const ROUTE_PERMISSIONS: Record<string, string> = {
  "/haeuser": "haeuser",
  "/wohnungen": "wohnungen",
  "/mieter": "mieter",
  "/kontakte": "kontakte",
  "/finanzen": "finanzen",
  "/betriebskosten": "betriebskosten",
  "/todos": "aufgaben",
  "/dateien": "dokumente",
  "/vorlagen": "vorlagen",
  "/einstellungen": "organisation",
  "/organisation": "organisation",
  "/mails": "organisation",
  "/suche": "organisation",
}

function matchesRoutePrefix(pathname: string, prefix: string) {
  return pathname === prefix || pathname.startsWith(`${prefix}/`)
}

export async function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname

  // Skip PostHog proxy traffic entirely (no auth, no CSP, no redirects)
  if (pathname.startsWith(POSTHOG_PROXY_PATH)) {
    return NextResponse.next()
  }
  
  if (pathname === '/unauthorized') {
    return NextResponse.next()
  }

  // Strip internal auth headers on API routes without refreshing sessions or mutating CSP
  if (matchesRoutePrefix(pathname, '/api')) {
    request.headers.delete('x-user-data')
    request.headers.delete('x-user-signature')
    return NextResponse.next({ request })
  }

  const needsManagedHeaders = MANAGED_ROUTE_PREFIXES.some((prefix) =>
    matchesRoutePrefix(pathname, prefix),
  )
  const nonce = needsManagedHeaders ? crypto.randomUUID() : null

  // Content Security Policy
  const scriptSrc = `script-src 'self' 'unsafe-inline' 'unsafe-eval' https://*.supabase.co https://*.stripe.com https://*.posthog.com`

  const csp = [
    "default-src 'self'",
    scriptSrc,
    `style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://*.posthog.com`,
    `img-src 'self' data: ${process.env.NODE_ENV === 'development' ? "http://127.0.0.1:54321 http://localhost:54321" : ""} https://*.supabase.co https://*.stripe.com https://*.posthog.com`,
    `connect-src 'self' ${process.env.NODE_ENV === 'development' ? "http://127.0.0.1:54321 http://localhost:54321" : ""} https://*.supabase.co https://*.stripe.com https://api.stripe.com https://*.posthog.com https://backend.mietevo.de`,
    "font-src 'self' https://fonts.gstatic.com https://r2cdn.perplexity.ai",
    "frame-src 'self' https://*.stripe.com",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'self'",
  ].join('; ');

  // Update request headers directly so they are passed downstream
  if (nonce) {
    request.headers.set('x-nonce', nonce)
  }
  if (needsManagedHeaders) {
    request.headers.set('x-current-pathname', pathname)
    request.headers.set('x-current-search', request.nextUrl.search)
  }
  
  // Pre-emptively clear any potentially spoofed user data headers from external client requests
  request.headers.delete('x-user-data')
  request.headers.delete('x-user-signature')

  // Set CSP on request headers so Server Components can read it (e.g., for nonces)
  request.headers.set('Content-Security-Policy', csp)

  // Initialize empty response to collect cookie mutations from updateSession
  const response = NextResponse.next()

  // Ensure Supabase session cookies are refreshed for prolonged client-side idling
  // Only execute logic for non-auth paths to avoid token churn on login flows
  if (!matchesRoutePrefix(pathname, '/auth') && !matchesRoutePrefix(pathname, '/oauth')) {
    const user = await updateSession(request, response)

    if (user) {
      const matchedPrefix = Object.keys(ROUTE_PERMISSIONS).find((prefix) =>
        matchesRoutePrefix(pathname, prefix)
      )

      if (matchedPrefix) {
        const modul = ROUTE_PERMISSIONS[matchedPrefix]
        const rawOrgCookie = request.cookies.get('current_organisation_id')?.value
        const currentOrgId = sanitizeOrgId(rawOrgCookie)
        const globalHeaders = getOrgCookieHeader(rawOrgCookie, 'proxy')

        const { url, anonKey } = getSupabasePublicEnv()
        const supabase = createServerClient(
          url,
          anonKey,
          {
            tracePropagation: true,
            global: {
              headers: globalHeaders
            },
            cookies: {
              getAll() {
                return request.cookies.getAll()
              },
              setAll(cookiesToSet) {
                cookiesToSet.forEach(({ name, value, options }) => {
                  request.cookies.set(name, value)
                  response.cookies.set(name, value, options)
                })
              },
            },
          }
        )

        try {
          let orgId = currentOrgId
          if (!orgId) {
            const { data: resolvedOrgId, error: rpcError } = await supabase.rpc('current_organisation_id')
            if (rpcError) {
              console.error('[Proxy] Failed to resolve fallback organisation for private/unset context:', rpcError.message)
              throw new Error(`Fallback organisation resolution failed: ${rpcError.message}`)
            }
            orgId = resolvedOrgId
          }

          // Personal accounts (orgId is null without error) have unrestricted module access
          let hasPerm = true
          if (orgId) {
            hasPerm = await evaluatePermission(supabase, user.id, orgId, modul as Modul, 'ansehen')
          }

          if (!hasPerm) {
            const redirectUrl = request.nextUrl.clone()
            redirectUrl.pathname = '/unauthorized'
            const redirectResponse = NextResponse.redirect(redirectUrl)
            response.headers.forEach((value, key) => {
              redirectResponse.headers.append(key, value)
            })
            return redirectResponse
          }
        } catch (e) {
          console.error('[Proxy] Exception checking permission for %s (org: %s):', modul, currentOrgId ?? 'private', e)
          const redirectUrl = request.nextUrl.clone()
          redirectUrl.pathname = '/unauthorized'
          const redirectResponse = NextResponse.redirect(redirectUrl)
          response.headers.forEach((value, key) => {
            redirectResponse.headers.append(key, value)
          })
          return redirectResponse
        }
      }
    }

    if (user && needsManagedHeaders) {
      // Serialize and forward verified local user metadata to save downstream roundtrips.
      // We sign this data with a secret to prevent spoofing if middleware is bypassed.
      const secret = process.env.USER_HEADER_SECRET

      if (secret) {
        const userData = JSON.stringify(user)
        // Use standard Web Crypto API (available in Cloudflare Edge) for HMAC
        const encoder = new TextEncoder()
        const keyData = encoder.encode(secret)
        const msgData = encoder.encode(userData)

        // This is async in Web Crypto, but middleware allows awaiting
        const key = await crypto.subtle.importKey(
          'raw',
          keyData,
          { name: 'HMAC', hash: 'SHA-256' },
          false,
          ['sign']
        )
        const signatureBuffer = await crypto.subtle.sign('HMAC', key, msgData)
        const signature = Array.from(new Uint8Array(signatureBuffer))
          .map(b => b.toString(16).padStart(2, '0'))
          .join('')

        request.headers.set('x-user-data', btoa(encodeURIComponent(userData)))
        request.headers.set('x-user-signature', signature)
      }
    }
  }

  // Create final response from modified request
  const finalResponse = NextResponse.next({
    request,
  })

  // Transfer all accrued cookie mutations into the final response
  // We use getSetCookie() if available for better multiple-cookie support
  if (typeof response.headers.getSetCookie === 'function') {
    const cookies = response.headers.getSetCookie()
    cookies.forEach(cookie => {
      finalResponse.headers.append('set-cookie', cookie)
    })
  } else {
    // Fallback for older environments
    for (const [key, value] of response.headers.entries()) {
      if (key.toLowerCase() === 'set-cookie') {
        finalResponse.headers.append(key, value)
      }
    }
  }

  // Add security headers to the response sent to the browser
  // Gleiche Werte wie next.config.mjs headers() (lib/security-headers.js); hier gesetzt, damit sie auch bei
  // Aenderungen am Proxy-Pfad garantiert auf App-Routen liegen. Next ueberschreibt gleichnamige Config-Header.
  for (const { key, value } of SECURITY_HEADERS) {
    finalResponse.headers.set(key, value)
  }
  // Set CSP on response headers so the browser enforces it
  finalResponse.headers.set('Content-Security-Policy', csp);

  // Prevent search engines from indexing parameterized auth redirect URLs (e.g. /auth/login?redirect=/finanzen)
  // while keeping clean /auth/login and /auth/register pages static and indexable.
  if (
    (pathname === '/auth/login' || pathname === '/auth/register') &&
    request.nextUrl.searchParams.has('redirect')
  ) {
    const existingRobotsTag = finalResponse.headers.get('X-Robots-Tag')?.toLowerCase() ?? ''
    const alreadyHasNoindexNofollow =
      existingRobotsTag.includes('noindex') && existingRobotsTag.includes('nofollow')
    if (!alreadyHasNoindexNofollow) {
      finalResponse.headers.set('X-Robots-Tag', 'noindex, nofollow')
    }
  }

  return finalResponse
}

export const config = {
  matcher: [
    "/auth/:path*",
    "/dashboard",
    "/dashboard/:path*",
    "/betriebskosten",
    "/betriebskosten/:path*",
    "/finanzen",
    "/finanzen/:path*",
    "/haeuser",
    "/haeuser/:path*",
    "/wohnungen",
    "/wohnungen/:path*",
    "/objekte",
    "/objekte/:path*",
    "/mieter",
    "/mieter/:path*",
    "/kontakte",
    "/kontakte/:path*",
    "/todos",
    "/todos/:path*",
    "/mails",
    "/mails/:path*",
    "/suche",
    "/suche/:path*",
    "/dateien",
    "/dateien/:path*",
    "/checkout/success",
    "/oauth/:path*",
    "/organisation",
    "/organisation/:path*",
    "/agenten",
    "/agenten/:path*",
    "/api/:path*",
  ],
}
