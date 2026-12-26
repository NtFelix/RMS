import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { io } from 'next/cache'
import { getSupabasePublicEnv, getOrgCookieHeader } from '@/lib/supabase-env'

export async function createSupabaseServerClient(orgIdOverride?: string) {
  const cookieStore = await cookies()
  const rawOrgId = orgIdOverride ?? cookieStore.get('current_organisation_id')?.value
  const globalHeaders = getOrgCookieHeader(rawOrgId, 'Supabase Server')

  const { url, anonKey } = getSupabasePublicEnv()

  // The client starts loading the session from the cookies as soon as it is constructed, and auth-js reads
  // `Date.now()` for that. A runtime prerender (link prefetch) resolves cookies() and would reach that read,
  // which Next.js rejects. `io()` ends the prerender here and resolves immediately during real requests.
  await io()

  return createServerClient(url, anonKey, {
    tracePropagation: true,
    global: {
      headers: globalHeaders,
    },
    cookies: {
      getAll() {
        return cookieStore.getAll()
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options)
          )
        } catch (error: unknown) {
          // In Next.js, cookies().set() throws if called during Server Component rendering.
          // This is expected when middleware refreshes user sessions. However, we log
          // other types of errors to aid debugging.
          const err = error as { message?: string; digest?: string } | undefined
          const isReadOnlyError =
            err?.message?.includes('readonly') || err?.digest?.includes('NEXT_REDIRECT')

          if (!isReadOnlyError && process.env.NODE_ENV === 'development') {
            console.warn('[Supabase Server] setAll encountered an unexpected error:', err?.message ?? String(error))
          }
        }
      },
    },
  })
}
