import { createBrowserClient } from '@supabase/ssr'
import { createClient } from '@/utils/supabase/client'

jest.mock('@supabase/ssr', () => ({ createBrowserClient: jest.fn() }))
jest.mock('@/lib/supabase-env', () => ({ getSupabasePublicEnv: () => ({ url: 'http://localhost', anonKey: 'test' }) }))

it('opts in to the experimental passkey API, without it every passkey call throws', () => {
  createClient()
  expect(createBrowserClient).toHaveBeenCalledWith('http://localhost', 'test', {
    auth: { experimental: { passkey: true } },
  })
})
