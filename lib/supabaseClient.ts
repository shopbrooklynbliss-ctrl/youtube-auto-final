import { createClient, SupabaseClient } from '@supabase/supabase-js'

let cachedClient: SupabaseClient | null = null

export function getSupabaseClient(): SupabaseClient {
  if (cachedClient) return cachedClient
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !key) {
    // Avoid throwing during SSR/import. Consumers should call in the browser.
    throw new Error('Supabase client not configured: missing NEXT_PUBLIC_SUPABASE_URL/ANON_KEY')
  }
  cachedClient = createClient(url, key)
  return cachedClient
}

// IMPORTANT: Do NOT use the service role key in client-side code.
// For privileged operations, create and use a server-only client in API routes.
// See: lib/supabaseServer.ts