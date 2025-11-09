import type { NextApiRequest, NextApiResponse } from 'next'
import { getSupabaseClient } from '../../../lib/supabaseClient'
import { setAuthCookies } from '../../../lib/serverAuth'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })

  const { email, password } = req.body || {}
  if (!email || !password) return res.status(400).json({ error: 'Email and password required' })

  const supabaseClient = getSupabaseClient()
  const { data, error } = await supabaseClient.auth.signInWithPassword({ email, password })
  if (error) return res.status(401).json({ error: error.message })

  const session = data.session
  if (!session) return res.status(401).json({ error: 'No session returned' })

  setAuthCookies(res, session.access_token, session.refresh_token)
  return res.status(200).json({ user: data.user, session })
}