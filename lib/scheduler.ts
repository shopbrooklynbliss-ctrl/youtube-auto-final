import cron from 'node-cron'
import { getSupabaseServer } from './supabaseServer'
import { deepai } from './deepai'
import crypto from 'crypto'

let initialized = false

interface CronJobRecord {
  id: string
  job_type: string
  status: 'started' | 'success' | 'failed'
  started_at: string
  completed_at?: string
  details?: any
  error?: string
}

export async function runAutoVideoGeneration() {
  const supabase = getSupabaseServer()
  const jobId = crypto.randomUUID()
  
  try {
    // Log job start
    const { error: startError } = await supabase.from('cron_jobs').insert({
      id: jobId,
      job_type: 'auto_video_generation',
      status: 'started',
      started_at: new Date().toISOString(),
      details: { message: 'Starting automated video generation' }
    })
    
    if (startError) {
      console.error('[cron] Failed to log job start:', startError)
    }

    console.log('[cron] Starting automated video generation')
    
    // Find users with linked YouTube accounts
    const { data: usersWithYoutube, error: usersError } = await supabase
      .from('youtube_tokens')
      .select('user_id, channel_title')
      .not('youtube_refresh_token', 'is', null)
    
    if (usersError) {
      throw new Error(`Failed to fetch users with YouTube: ${usersError.message}`)
    }
    
    if (!usersWithYoutube || usersWithYoutube.length === 0) {
      console.log('[cron] No users with linked YouTube accounts found')
      await updateJobStatus(supabase, jobId, 'success', { message: 'No users found with linked YouTube accounts' })
      return
    }
    
    console.log(`[cron] Found ${usersWithYoutube.length} users with linked YouTube accounts`)
    
    const results = []
    
    // Generate videos for each user
    for (const user of usersWithYoutube) {
      try {
        console.log(`[cron] Generating video for user ${user.user_id}`)
        
        // Create a default prompt based on channel title or use a generic one
        const prompt = user.channel_title 
          ? `Create an engaging video about ${user.channel_title} channel content`
          : `Create an engaging YouTube video about trending topics`
        
        // Generate video using DeepAI
        const result = await deepai.generate({ 
          prompt,
          title: `Auto-generated video for ${user.channel_title || 'YouTube channel'}`,
          description: 'This video was automatically generated'
        })
        
        // Handle video upload to Supabase Storage
        const bucket = 'generated-videos'
        const fileName = `${user.user_id}_${Date.now()}.mp4`
        
        let buffer: Buffer | null = null
        
        // Handle common shapes from video generation SDKs
        const videoUrl: string | undefined = result?.videoUrl || result?.url
        const fileBuffer: Uint8Array | Buffer | undefined = result?.buffer || result?.data
        
        if (videoUrl && typeof videoUrl === 'string') {
          const resp = await fetch(videoUrl)
          if (!resp.ok) throw new Error(`Failed to fetch generated video: ${resp.status}`)
          const arr = await resp.arrayBuffer()
          buffer = Buffer.from(arr)
        } else if (fileBuffer) {
          buffer = Buffer.isBuffer(fileBuffer) ? fileBuffer : Buffer.from(fileBuffer)
        }
        
        if (buffer) {
          const { error: storageUploadError } = await supabase.storage.from(bucket).upload(fileName, buffer, {
            contentType: 'video/mp4',
            upsert: false,
          })
          
          if (storageUploadError) {
            console.warn(`[cron] Upload error for user ${user.user_id}:`, storageUploadError)
            results.push({ userId: user.user_id, status: 'failed', error: storageUploadError.message })
            continue
          }
          
          // Get public URL
          const { data: pub } = supabase.storage.from(bucket).getPublicUrl(fileName)
          const publicUrl = pub?.publicUrl || null
          
          // Create video record
          const videoId = crypto.randomUUID()
          const createdAt = new Date().toISOString()
          
          const title = `Auto-generated video for ${user.channel_title || 'YouTube channel'}`
          const { error: insertError } = await supabase.from('videos').insert({
            id: videoId,
            user_id: user.user_id,
            prompt,
            video_url: publicUrl,
            storage_path: fileName,
            title,
            status: 'generated',
            created_at: createdAt,
          })
          
          if (insertError) {
            console.warn(`[cron] Database error for user ${user.user_id}:`, insertError)
            results.push({ userId: user.user_id, status: 'failed', error: insertError.message })
            continue
          }
          
          // Attempt automatic YouTube upload via API with retries
          const uploadBase = process.env.CRON_UPLOAD_BASE_URL || process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3002'
          const cronKey = process.env.CRON_SERVICE_KEY
          let uploadOk = false
          let uploadError: string | null = null
          for (let attempt = 1; attempt <= 3; attempt++) {
            try {
              const resp = await fetch(`${uploadBase}/api/upload-youtube`, {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  ...(cronKey ? { 'x-cron-key': cronKey } : {}),
                },
                body: JSON.stringify({ storagePath: fileName, userId: user.user_id, title, description: 'Auto-uploaded via scheduler', privacyStatus: 'unlisted' }),
              })
              if (!resp.ok) {
                const err = await resp.json().catch(() => ({}))
                throw new Error(err?.error || `HTTP ${resp.status}`)
              }
              const data = await resp.json().catch(() => ({}))
              if (data?.ok) {
                uploadOk = true
                break
              } else {
                throw new Error(data?.error || 'Unknown upload error')
              }
            } catch (e: any) {
              uploadError = e?.message || 'Upload failed'
              const backoffMs = attempt * 3000
              console.warn(`[cron] Upload attempt ${attempt} failed for user ${user.user_id}: ${uploadError}. Retrying in ${backoffMs}ms`)
              await new Promise(r => setTimeout(r, backoffMs))
            }
          }

          results.push({ userId: user.user_id, status: uploadOk ? 'success' : 'failed', videoId, uploadOk, uploadError })
          console.log(`[cron] Generated video for user ${user.user_id} and upload status: ${uploadOk ? 'uploaded' : 'failed'}`)
        } else {
          console.warn(`[cron] No video buffer generated for user ${user.user_id}`)
          results.push({ userId: user.user_id, status: 'failed', error: 'No video buffer generated' })
        }
        
        // Add delay between generations to respect API limits
        await new Promise(resolve => setTimeout(resolve, 5000))
        
      } catch (error: any) {
        console.error(`[cron] Error generating video for user ${user.user_id}:`, error)
        results.push({ userId: user.user_id, status: 'failed', error: error.message })
      }
    }
    
    // Log job completion
    await updateJobStatus(supabase, jobId, 'success', { 
      message: `Generated videos for ${results.filter(r => r.status === 'success').length} users`,
      totalUsers: usersWithYoutube.length,
      successful: results.filter(r => r.status === 'success').length,
      failed: results.filter(r => r.status === 'failed').length,
      results
    })
    
    console.log(`[cron] Automated video generation completed. Success: ${results.filter(r => r.status === 'success').length}, Failed: ${results.filter(r => r.status === 'failed').length}`)
    
  } catch (error: any) {
    console.error('[cron] Automated video generation failed:', error)
    await updateJobStatus(supabase, jobId, 'failed', { error: error.message })
  }
}

async function updateJobStatus(supabase: any, jobId: string, status: 'success' | 'failed', details: any) {
  try {
    await supabase.from('cron_jobs').update({
      status,
      completed_at: new Date().toISOString(),
      details
    }).eq('id', jobId)
  } catch (error) {
    console.error('[cron] Failed to update job status:', error)
  }
}

export function initScheduler() {
  if (initialized) return
  initialized = true
  
  if (process.env.ENABLE_CRON === 'true') {
    // Run every 6 hours
    cron.schedule('0 */6 * * *', () => {
      console.log('[cron] Triggering automated video generation')
      runAutoVideoGeneration()
    })
    
    // Also run a test job every hour for monitoring (lighter task)
    cron.schedule('0 * * * *', () => {
      console.log('[cron] Hourly health check - scheduler is running')
    })
    
    console.log('[cron] Scheduler initialized - automated video generation runs every 6 hours')
  }
}