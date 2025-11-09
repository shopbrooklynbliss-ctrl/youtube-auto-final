import type { NextApiRequest, NextApiResponse } from 'next'
import { youtubeOAuth2Client } from '../../../lib/youtubeClient'
import { getServerSupabaseSession } from '../../../lib/serverAuth'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method Not Allowed' })
  }

  // Ensure the user is authenticated before starting OAuth linking
  const session = await getServerSupabaseSession(req)
  if (!session || !session.user) {
    return res.status(401).json({ error: 'Not authenticated' })
  }

  try {
    const scopes = [
      'https://www.googleapis.com/auth/youtube.upload',
      // Include readonly for optional channel info display on dashboard
      'https://www.googleapis.com/auth/youtube.readonly',
    ]

    const authUrl = youtubeOAuth2Client.generateAuthUrl({
      access_type: 'offline',
      prompt: 'consent',
      scope: scopes,
    })

    // Redirect to Google consent screen
    res.writeHead(302, { Location: authUrl })
    res.end()
  } catch (error: any) {
    console.error('Error generating Google OAuth URL', error)
    return res.status(500).json({ error: 'Failed to generate Google OAuth URL' })
  }
}