import type { NextApiRequest, NextApiResponse } from 'next'
import { google } from 'googleapis'
import { youtubeOAuth2Client } from '../../lib/youtubeClient'
import { getServerSupabaseSession } from '../../lib/serverAuth'
import { getSupabaseServer } from '../../lib/supabaseServer'
import { decryptToken } from '../../lib/security'
import { applySecurityHeaders, limiter } from '@/lib/securityServer'

type UploadYoutubeBody = {
  storagePath: string // Supabase Storage path, e.g., 'userId/123456.mp4'
  title?: string
  description?: string
  privacyStatus?: 'private' | 'unlisted' | 'public'
  // For cron-triggered uploads with server key
  userId?: string
}

type UploadYoutubeResponse = {
  ok: boolean
  status?: 'pending' | 'uploaded' | 'failed'
  youtubeVideoId?: string
  error?: string
}

export default async function handler(req: NextApiRequest, res: NextApiResponse<UploadYoutubeResponse>) {
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method not allowed' })
  }

  // Security headers and rate limiting
  applySecurityHeaders(req as any, res as any, () => {})
  await new Promise((resolve, reject) => {
    limiter(req as any, res as any, (result: any) => (result instanceof Error ? reject(result) : resolve(result)))
  })

  const { storagePath, title, description, privacyStatus, userId } = (req.body || {}) as UploadYoutubeBody
  if (!storagePath || typeof storagePath !== 'string') {
    return res.status(400).json({ ok: false, error: 'storagePath is required' })
  }

  const supabase = getSupabaseServer()

  // Auth: session for user-triggered, or cron service key for scheduler
  const cronKeyHeader = req.headers['x-cron-key'] as string | undefined
  const cronKey = process.env.CRON_SERVICE_KEY
  let effectiveUserId: string | null = null
  if (cronKeyHeader && cronKey && cronKeyHeader === cronKey) {
    if (!userId) {
      return res.status(400).json({ ok: false, error: 'userId is required for cron uploads' })
    }
    effectiveUserId = userId
  } else {
    const session = await getServerSupabaseSession(req)
    if (!session || !session.user) {
      return res.status(401).json({ ok: false, error: 'Not authenticated' })
    }
    effectiveUserId = session.user.id
  }

  // Retrieve user's YouTube OAuth tokens
  const { data: tokenRow, error: tokenErr } = await supabase
    .from('youtube_tokens')
    .select('youtube_access_token, youtube_refresh_token, youtube_token_expiry')
    .eq('user_id', effectiveUserId)
    .maybeSingle()
  if (tokenErr || !tokenRow) {
    return res.status(400).json({ ok: false, error: 'YouTube account not linked' })
  }

  const accessToken: string | null = (tokenRow as any).youtube_access_token || null
  const encryptedRefresh: string | null = (tokenRow as any).youtube_refresh_token || null
  const refreshToken: string | null = encryptedRefresh ? decryptToken(encryptedRefresh) : null
  const expiryISO: string | null = (tokenRow as any).youtube_token_expiry || null
  if (!refreshToken) {
    return res.status(400).json({ ok: false, error: 'Missing refresh token; relink YouTube' })
  }

  // Prepare OAuth client with current credentials
  youtubeOAuth2Client.setCredentials({ access_token: accessToken || undefined, refresh_token: refreshToken })

  // Refresh access token if expired or missing
  try {
    const expired = !accessToken || (expiryISO ? Date.now() > new Date(expiryISO).getTime() - 30_000 : true)
    if (expired) {
      const { credentials } = await youtubeOAuth2Client.refreshAccessToken()
      youtubeOAuth2Client.setCredentials(credentials)
      const newAccess = credentials.access_token || null
      const newExpiry = credentials.expiry_date ? new Date(credentials.expiry_date).toISOString() : null
      if (newAccess) {
        await supabase
          .from('youtube_tokens')
          .update({ youtube_access_token: newAccess, youtube_token_expiry: newExpiry, updated_at: new Date().toISOString() })
          .eq('user_id', effectiveUserId)
      }
    }
  } catch (e) {
    console.warn('Failed to refresh access token', e)
  }

  // Download video from Supabase Storage
  const bucket = 'generated-videos'
  const { data: fileData, error: dlErr } = await supabase.storage.from(bucket).download(storagePath)
  if (dlErr || !fileData) {
    return res.status(400).json({ ok: false, error: 'Failed to download video from storage' })
  }

  // Convert to readable stream for Google API uploader
  const arrayBuffer = await fileData.arrayBuffer()
  const buffer = Buffer.from(arrayBuffer)

  const yt = google.youtube('v3')
  try {
    // Track upload status in Supabase
    try {
      await supabase
        .from('videos')
        .update({ status: 'uploading' })
        .eq('user_id', effectiveUserId)
        .eq('storage_path', storagePath)
    } catch (_) {}

    const uploadRes = await yt.videos.insert({
      auth: youtubeOAuth2Client,
      part: ['snippet', 'status'],
      requestBody: {
        snippet: { title: title || 'Generated Video', description: description || '' },
        status: { privacyStatus: privacyStatus || 'unlisted' },
      },
      media: { body: buffer },
    })

    const videoId = uploadRes.data.id || null
    const youtubeUrl = videoId ? `https://youtube.com/watch?v=${videoId}` : null

    try {
      await supabase
        .from('videos')
        .update({ status: 'uploaded', youtube_video_id: videoId, youtube_url: youtubeUrl })
        .eq('user_id', effectiveUserId)
        .eq('storage_path', storagePath)
    } catch (_) {}

    return res.status(200).json({ ok: true, status: 'uploaded', youtubeVideoId: videoId || undefined })
  } catch (e: any) {
    const msg = e?.message || 'Upload failed'
    try {
      await supabase
        .from('videos')
        .update({ status: 'failed' })
        .eq('user_id', effectiveUserId)
        .eq('storage_path', storagePath)
    } catch (_) {}
    return res.status(500).json({ ok: false, status: 'failed', error: msg })
  }
}