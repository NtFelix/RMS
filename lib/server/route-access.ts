import { headers } from "next/headers"
import { NextResponse } from "next/server"
import { redirect, unstable_rethrow } from "next/navigation"
import type { User, SupabaseClient } from "@supabase/supabase-js"
import { ROUTES } from "@/lib/constants"
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { isTestEnv } from "@/lib/test-utils"
import { NO_CACHE_HEADERS } from "@/lib/constants/http"
import { getOrganisationAbo } from "@/lib/server/organisation-abo"
import { isAboAktiv } from "@/lib/organisation-abo"

function buildLoginRedirect(pathname: string | null, search: string | null) {
  if (!pathname) {
    return ROUTES.LOGIN
  }

  const redirectTarget = `${pathname}${search ?? ""}`
  return `${ROUTES.LOGIN}?redirect=${encodeURIComponent(redirectTarget)}`
}

function parseHexSignature(signature: string): Uint8Array<ArrayBuffer> | null {
  if (!/^[0-9a-fA-F]{64}$/.test(signature)) {
    return null
  }

  const bytes = new Uint8Array(32)
  for (let i = 0; i < 64; i += 2) {
    bytes[i / 2] = parseInt(signature.slice(i, i + 2), 16)
  }
  return bytes
}

/**
 * Optimized user fetcher for Server Components.
 * Reads the base64 encoded user object injected by middleware's updateSession
 * to eliminate duplicate roundtrips to the Supabase API on page navigations.
 *
 * SECURITY: The data is cryptographically signed in the middleware using HMAC-SHA256
 * with the USER_HEADER_SECRET. This function verifies that signature before trusting
 * the user data.
 *
 * OPTIONAL: USER_HEADER_SECRET is an optional cache optimization secret.
 * If missing or if signature verification fails, this function fails closed and
 * falls back to network-based supabase.auth.getUser() calls.
 */
async function getAuthenticatedUser(supabase: SupabaseClient): Promise<{ user: User | null; error: unknown }> {
  try {
    const requestHeaders = await headers()
    const encodedUser = requestHeaders.get("x-user-data")
    const signature = requestHeaders.get("x-user-signature")
    const secret = process.env.USER_HEADER_SECRET

    if (encodedUser && signature && secret) {
      const sigUint8 = parseHexSignature(signature)
      if (!sigUint8) {
        console.warn("[getAuthenticatedUser] Malformed signature for cached user header. Potential spoofing attempt.")
      } else {
        try {
          const userDataString = decodeURIComponent(atob(encodedUser))

          // Verify signature using Web Crypto API (fast, native in Cloudflare/Next.js)
          const encoder = new TextEncoder()
          const keyData = encoder.encode(secret)
          const msgData = encoder.encode(userDataString)

          const key = await crypto.subtle.importKey(
            'raw',
            keyData,
            { name: 'HMAC', hash: 'SHA-256' },
            false,
            ['verify']
          )

          const isValid = await crypto.subtle.verify('HMAC', key, sigUint8, msgData)

          if (isValid) {
            const parsedUser = JSON.parse(userDataString) as User
            if (parsedUser && parsedUser.id) {
              return { user: parsedUser, error: null }
            }
          } else {
            console.warn("[getAuthenticatedUser] Invalid signature for cached user header. Potential spoofing attempt.")
          }
        } catch (e) {
          unstable_rethrow(e);
          console.error("[getAuthenticatedUser] Failed to verify cached user headers:", e)
        }
      }
    }
  } catch (e) {
    unstable_rethrow(e);
    console.error("[getAuthenticatedUser] Failed to read cached user from headers:", e)
  }

  // Fallback to network request if middleware didn't inject the header or verification failed
  const { data: { user }, error } = await supabase.auth.getUser()
  return { user, error }
}

export async function requireAuthenticatedUser() {
  const supabase = await createSupabaseServerClient()
  const { user, error: authError } = await getAuthenticatedUser(supabase)

  if (authError || !user) {
    const requestHeaders = await headers()
    const pathname = requestHeaders.get("x-current-pathname")
    const search = requestHeaders.get("x-current-search")
    redirect(buildLoginRedirect(pathname, search))
  }

  // TypeScript cannot infer that redirect() never returns, so cast is needed
  return { supabase, user: user as User }
}

export async function requireActiveSubscription() {
  const { supabase, user } = await requireAuthenticatedUser()

  // Skip subscription check in E2E tests (test users don't have Stripe subscriptions)
  if (isTestEnv()) {
    return { supabase, user, profile: null }
  }

  // Maßgeblich ist das Abo der aktiven Organisation, nicht das der Person.
  let profile: Awaited<ReturnType<typeof getOrganisationAbo>>
  try {
    profile = await getOrganisationAbo()
  } catch (error) {
    unstable_rethrow(error)
    console.error("Error fetching organisation subscription:", error)
    // Throw error so Next.js error boundary catches it, rather than redirecting
    // to a confusing subscription-locked page.
    throw new Error("Failed to fetch subscription for subscription check. Please try again.")
  }

  // Vorgemerkte Konten haben keine aktive Organisation mehr und damit kein Abo. Lässt sich die Vormerkung nicht lesen,
  // bleibt es bei der Sperrseite.
  if (!profile) {
    const { data: vormerkung } = await supabase.from("Konto_Loeschungen").select("loeschen_ab").maybeSingle()
    if (vormerkung) redirect(ROUTES.ACCOUNT_DELETION)
  }

  if (!profile || !isAboAktiv(profile.stripe_subscription_status)) {
    const params = new URLSearchParams()

    if (process.env.NODE_ENV !== "production") {
      if (!profile) {
        params.set("debug_profile_status", "missing")
      } else {
        params.set("debug_profile_status", "exists")
        params.set(
          "debug_stripe_status",
          profile.stripe_subscription_status || "null",
        )
      }
    }

    const queryString = params.size ? `?${params.toString()}` : ""
    redirect(`/subscription-locked${queryString}`)
  }

  return { supabase, user, profile }
}

// Auth routes that must stay reachable for signed-in users: the login page handles its own
// redirect, and the password-recovery link signs the user in before landing on update-password.
const AUTH_ROUTES_OPEN_TO_AUTHENTICATED: string[] = [ROUTES.LOGIN, ROUTES.UPDATE_PASSWORD]

// Matches the route itself and its sub-paths, not look-alike siblings such as /auth/login-x
function isOpenToAuthenticated(pathname: string) {
  return AUTH_ROUTES_OPEN_TO_AUTHENTICATED.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`),
  )
}

// Takes the request headers from the caller so the (Suspense-wrapped) gate reads them only once
export async function redirectAuthenticatedAuthRoute(requestHeaders: Headers) {
  const pathname = requestHeaders.get("x-current-pathname")
  const search = requestHeaders.get("x-current-search")

  if (!pathname || isOpenToAuthenticated(pathname)) {
    return
  }

  const supabase = await createSupabaseServerClient()
  const { user } = await getAuthenticatedUser(supabase)

  if (user) {
    let redirectTarget: string = ROUTES.HOME
    if (search) {
      const searchParams = new URLSearchParams(search)
      const redirectParam = searchParams.get("redirect")
      if (redirectParam) {
        try {
          // Parse with a dummy local origin to ensure it is strictly a relative path
          const url = new URL(redirectParam, "http://localhost")
          if (url.origin === "http://localhost") {
            redirectTarget = redirectParam
          }
        } catch {
          // ignore invalid URLs
        }
      }
    }
    redirect(redirectTarget)
  }
}

/**
 * Checks authentication only. Subscription status is enforced via the
 * dashboard layout. Use this for API routes that don't require a separate
 * subscription check.
 */
export async function requireAuthenticatedUserForApi(): Promise<
  { supabase: SupabaseClient; user: User } | NextResponse
> {
  const supabase = await createSupabaseServerClient()
  const { data: { user }, error } = await supabase.auth.getUser()

  if (error || !user) {
    return NextResponse.json(
      { error: 'Not authenticated' },
      { status: 401, headers: NO_CACHE_HEADERS }
    )
  }
  return { supabase, user }
}
