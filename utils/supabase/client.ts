import { createBrowserClient } from "@supabase/ssr"
import { getSupabasePublicEnv } from "@/lib/supabase-env"

export function createClient() {
  const { url, anonKey } = getSupabasePublicEnv()
  return createBrowserClient(url, anonKey, {
    auth: {
      // Passkey-API ist in supabase-js noch experimentell und braucht ein Opt-in.
      experimental: { passkey: true },
    },
  })
}
