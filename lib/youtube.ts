import { google } from 'googleapis'

export const youtube = google.youtube('v3')

export function getOAuth2Client() {
  const clientId = process.env.YOUTUBE_CLIENT_ID as string
  const clientSecret = process.env.YOUTUBE_CLIENT_SECRET as string
  const redirectUri = process.env.YOUTUBE_REDIRECT_URI as string
  const oauth2Client = new google.auth.OAuth2(clientId, clientSecret, redirectUri)
  return oauth2Client
}