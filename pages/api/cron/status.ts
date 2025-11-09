import type { NextApiRequest, NextApiResponse } from 'next'
import { getSupabaseServer } from '../../../lib/supabaseServer'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  try {
    const supabase = getSupabaseServer()
    
    // Get recent cron jobs (last 10)
    const { data: jobs, error } = await supabase
      .from('cron_jobs')
      .select('*')
      .order('started_at', { ascending: false })
      .limit(10)
    
    if (error) {
      console.error('[api/cron/status] Error fetching cron jobs:', error)
      return res.status(500).json({ error: 'Failed to fetch cron job status' })
    }
    
    // Get scheduler status
    const schedulerEnabled = process.env.ENABLE_CRON === 'true'
    
    return res.status(200).json({
      schedulerEnabled,
      recentJobs: jobs || [],
      totalJobs: jobs?.length || 0
    })
  } catch (error: any) {
    console.error('[api/cron/status] Error:', error)
    return res.status(500).json({ 
      error: 'Failed to get cron status',
      details: error.message 
    })
  }
}