import type { NextApiRequest, NextApiResponse } from 'next'
import { youtubeOAuth2Client } from '../../lib/youtubeClient'
import { encryptToken, verifyJwt } from '../../lib/security'
import { getServerSupabaseSession } from '../../lib/serverAuth'
import { getSupabaseServer } from '../../lib/supabaseServer'
import { google } from 'googleapis'
import { applySecurityHeaders, limiter } from '@/lib/securityServer'
import cookie from 'cookie'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method Not Allowed' })
  }

  // Security headers and rate limiting
  applySecurityHeaders(req as any, res as any, () => {})
  await new Promise((resolve, reject) => {
    limiter(req as any, res as any, (result: any) => (result instanceof Error ? reject(result) : resolve(result)))
  })

  const code = (req.query.code as string) || ''
  const stateParam = (req.query.state as string) || ''
  if (!code) {
    return res.status(400).json({ error: 'Missing authorization code' })
  }

  // Validate OAuth state against signed session cookie
  const cookiesHeader = req.headers.cookie || ''
  const parsed = cookiesHeader ? cookie.parse(cookiesHeader) : {}
  const sessionToken = parsed['app_session']
  if (!sessionToken) {
    return redirectWithStatus(res, false, 'missing_state')
  }
  try {
    const payload = verifyJwt(sessionToken) as any
    if (!payload?.oauth_state || payload.oauth_state !== stateParam) {
      return redirectWithStatus(res, false, 'invalid_state')
    }
  } catch (_) {
    return redirectWithStatus(res, false, 'invalid_state')
  }

  // Ensure there is an authenticated Supabase user associated with this browser session
  const session = await getServerSupabaseSession(req)
  if (!session || !session.user) {
    return res.status(401).json({ error: 'Not authenticated. Please log in first.' })
  }

  try {
    const { tokens } = await youtubeOAuth2Client.getToken(code)
    youtubeOAuth2Client.setCredentials(tokens)

    const accessToken = tokens.access_token || ''
    const refreshToken = tokens.refresh_token || ''
    const expiryDateMs = tokens.expiry_date || null
    const tokenExpiry = expiryDateMs ? new Date(expiryDateMs).toISOString() : null

    if (!accessToken || !refreshToken) {
      // In some cases Google may not return a refresh token unless prompt=consent and access_type=offline
      console.error('Missing access or refresh token in OAuth callback')
      return redirectWithStatus(res, false, 'missing_tokens')
    }

    // Persist tokens server-side in a secure table (requires Supabase table and RLS setup)
    const supabaseServer = getSupabaseServer()
    const encryptedRefresh = refreshToken ? encryptToken(refreshToken) : null
    const { error: upsertError } = await supabaseServer
      .from('youtube_tokens')
      .upsert({
        user_id: session.user.id,
        youtube_access_token: accessToken,
        youtube_refresh_token: encryptedRefresh,
        youtube_token_expiry: tokenExpiry,
        updated_at: new Date().toISOString(),
      }, { onConflict: 'user_id' })

    if (upsertError) {
      console.error('Error storing YouTube tokens', upsertError)
      return redirectWithStatus(res, false, 'store_failed')
    }

    // Optional: fetch channel info if scope includes youtube.readonly
    try {
      const yt = google.youtube('v3')
      const { data: channelData } = await yt.channels.list({ auth: youtubeOAuth2Client, part: ['snippet'], mine: true })
      const channelTitle = channelData.items?.[0]?.snippet?.title || null
      if (channelTitle) {
        await supabaseServer
          .from('youtube_tokens')
          .update({ channel_title: channelTitle, updated_at: new Date().toISOString() })
          .eq('user_id', session.user.id)
      }
    } catch (e) {
      console.warn('Fetching channel info failed', e)
    }

    return redirectWithStatus(res, true)
  } catch (err: any) {
    console.error('OAuth2 callback error', err?.message || err)
    return redirectWithStatus(res, false, 'exchange_failed')
  }
}

function redirectWithStatus(res: NextApiResponse, success: boolean, errorCode?: string) {
  const url = new URL('/dashboard', process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3001')
  url.searchParams.set('youtubeLinked', success ? '1' : '0')
  if (!success && errorCode) url.searchParams.set('error', errorCode)
  res.writeHead(302, { Location: url.toString() })
  res.end()
}