import { createClient } from '@supabase/supabase-js'

// Server-only Supabase client using the service role key.
// Do NOT import this file in client-side code.
function requireServerEnv(name: string): string {
  const value = process.env[name]
  if (!value || value.trim() === '') {
    throw new Error(`Missing required server environment variable: ${name}`)
  }
  return value
}

export function getSupabaseServer() {
  const supabaseUrl = requireServerEnv('NEXT_PUBLIC_SUPABASE_URL')
  const serviceRoleKey = requireServerEnv('SUPABASE_SERVICE_ROLE_KEY')
  return createClient(supabaseUrl, serviceRoleKey)
}