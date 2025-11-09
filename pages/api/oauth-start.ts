import type { NextApiRequest, NextApiResponse } from 'next'
import crypto from 'crypto'
import { youtubeOAuth2Client } from '@/lib/youtubeClient'
import { signJwt, createSessionCookie } from '@/lib/security'
import { applySecurityHeaders, limiter } from '@/lib/securityServer'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method Not Allowed' })
  }

  // Apply security headers and rate limiting
  applySecurityHeaders(req as any, res as any, () => {})
  await new Promise((resolve, reject) => {
    limiter(req as any, res as any, (result: any) => (result instanceof Error ? reject(result) : resolve(result)))
  })

  // Generate and store OAuth state in signed session cookie
  const state = crypto.randomBytes(16).toString('hex')
  const token = signJwt({ oauth_state: state })
  createSessionCookie(res as any, token)

  // Build Google OAuth URL
  const url = youtubeOAuth2Client.generateAuthUrl({
    access_type: 'offline',
    prompt: 'consent',
    scope: ['https://www.googleapis.com/auth/youtube.upload'],
    state,
  })

  res.writeHead(302, { Location: url })
  res.end()
}