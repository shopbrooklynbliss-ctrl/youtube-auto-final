import type { NextApiRequest, NextApiResponse } from 'next'
import { supabaseClient } from '../../../lib/supabaseClient'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })

  const { email, password } = req.body || {}
  if (!email || !password) return res.status(400).json({ error: 'Email and password required' })

  const { data, error } = await supabaseClient.auth.signUp({ email, password })

  if (error) return res.status(400).json({ error: error.message })

  // If email confirmation is enabled, no session will be returned here.
  return res.status(200).json({ user: data.user, session: data.session })
}