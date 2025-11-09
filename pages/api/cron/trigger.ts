import type { NextApiRequest, NextApiResponse } from 'next'
import { runAutoVideoGeneration } from '../../../lib/scheduler'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  // Optional: Add authentication check for manual triggers
  // const session = await getServerSupabaseSession(req)
  // if (!session) {
  //   return res.status(401).json({ error: 'Not authenticated' })
  // }

  try {
    console.log('[api/cron/trigger] Manual trigger requested')
    
    // Run the automated video generation
    await runAutoVideoGeneration()
    
    return res.status(200).json({ 
      success: true, 
      message: 'Automated video generation triggered successfully' 
    })
  } catch (error: any) {
    console.error('[api/cron/trigger] Error:', error)
    return res.status(500).json({ 
      error: 'Failed to trigger automated video generation',
      details: error.message 
    })
  }
}