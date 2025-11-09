import { google } from 'googleapis'

// Guard: this file should be used server-side only, as it accesses secrets.
if (typeof window !== 'undefined') {
  throw new Error('youtubeClient.ts must not be imported in client-side code')
}

// Strictly typed accessor for required server env vars
type ServerEnv = 'YOUTUBE_CLIENT_ID' | 'YOUTUBE_CLIENT_SECRET' | 'YOUTUBE_REDIRECT_URI'
function requireServerEnv<K extends ServerEnv>(name: K): string {
  const value = process.env[name]
  if (!value || value.trim() === '') {
    throw new Error(`Missing required environment variable: ${name}`)
  }
  return value
}

const clientId = requireServerEnv('YOUTUBE_CLIENT_ID')
const clientSecret = requireServerEnv('YOUTUBE_CLIENT_SECRET')
const redirectUri = requireServerEnv('YOUTUBE_REDIRECT_URI')

export const youtubeOAuth2Client = new google.auth.OAuth2(
  clientId,
  clientSecret,
  redirectUri
)

// Usage: import in API routes (e.g., pages/api/*.ts) for YouTube OAuth flows.