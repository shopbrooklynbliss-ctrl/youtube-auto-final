import type { NextApiRequest, NextApiResponse } from 'next'
import { createClient } from '@supabase/supabase-js'

type PublicEnv = 'NEXT_PUBLIC_SUPABASE_URL' | 'NEXT_PUBLIC_SUPABASE_ANON_KEY'
function requireEnv<K extends PublicEnv>(name: K): string {
  const value = process.env[name]
  if (!value || value.trim() === '') {
    throw new Error(`Missing environment variable: ${name}`)
  }
  return value
}

const supabaseUrl = requireEnv('NEXT_PUBLIC_SUPABASE_URL')
const supabaseAnonKey = requireEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY')

export async function getServerSupabaseSession(req: NextApiRequest) {
  const accessToken = req.cookies['sb-access-token']
  const refreshToken = req.cookies['sb-refresh-token']
  if (!accessToken || !refreshToken) return null

  const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    auth: { persistSession: false },
  })

  // Hydrate the server client with tokens, then retrieve the session.
  const { data: setData, error: setError } = await supabase.auth.setSession({
    access_token: accessToken,
    refresh_token: refreshToken,
  })
  if (setError) {
    console.warn('setSession error', setError.message)
    return null
  }

  const { data, error } = await supabase.auth.getSession()
  if (error) {
    console.warn('getSession error', error.message)
    return null
  }
  return data.session ?? null
}

export function setAuthCookies(res: NextApiResponse, accessToken: string, refreshToken: string, maxAgeSeconds = 60 * 60 * 24 * 7) {
  const secure = process.env.NODE_ENV === 'production'
  const cookies = [
    `sb-access-token=${accessToken}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${maxAgeSeconds};${secure ? ' Secure;' : ''}`,
    `sb-refresh-token=${refreshToken}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${maxAgeSeconds};${secure ? ' Secure;' : ''}`,
  ]
  res.setHeader('Set-Cookie', cookies)
}

export function clearAuthCookies(res: NextApiResponse) {
  const secure = process.env.NODE_ENV === 'production'
  const cookies = [
    `sb-access-token=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0;${secure ? ' Secure;' : ''}`,
    `sb-refresh-token=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0;${secure ? ' Secure;' : ''}`,
  ]
  res.setHeader('Set-Cookie', cookies)
}