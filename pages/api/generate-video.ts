import type { NextApiRequest, NextApiResponse } from 'next'
import { deepai } from '../../lib/deepai'
import { getServerSupabaseSession } from '../../lib/serverAuth'
import { getSupabaseServer } from '../../lib/supabaseServer'
import crypto from 'crypto'
import { applySecurityHeaders, limiter, validateSchema } from '@/lib/securityServer'
import { z } from 'zod'

type GenerateVideoBody = {
  prompt: string
  title?: string
  description?: string
}

type VideoRecord = {
  id: string
  user_id: string
  prompt: string
  video_url: string | null
  status: 'generated' | 'uploaded' | 'failed'
  created_at: string
}

type GenerateVideoResponse = {
  ok: boolean
  status?: string
  record?: VideoRecord
  message?: string
  error?: string
}

export default async function handler(req: NextApiRequest, res: NextApiResponse<GenerateVideoResponse>) {
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method not allowed' })
  }

  const session = await getServerSupabaseSession(req)
  if (!session || !session.user) {
    return res.status(401).json({ ok: false, error: 'Not authenticated' })
  }

  // Security headers and rate limiting
  applySecurityHeaders(req as any, res as any, () => {})
  await new Promise((resolve, reject) => {
    limiter(req as any, res as any, (result: any) => (result instanceof Error ? reject(result) : resolve(result)))
  })

  // Input validation
  const generateSchema = z.object({
    prompt: z.string().min(10).max(500),
    title: z.string().optional(),
    description: z.string().optional(),
    style: z.string().optional(),
  })
  const body = validateSchema(generateSchema, req.body) as GenerateVideoBody
  const { prompt, title, description } = body

  try {
    const result = await deepai.generate({ prompt, title, description })

    // Attempt to upload the resulting video to Supabase Storage
    const supabase = getSupabaseServer()
    const bucket = 'generated-videos'
    const fileName = `${session.user.id}_${Date.now()}.mp4`

    let buffer: Buffer | null = null
    let status = result?.status || 'unknown'

    // Handle common shapes from video generation SDKs
    // Prefer a URL we can fetch, else try direct binary payload if provided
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
      const { error: uploadError } = await supabase.storage.from(bucket).upload(fileName, buffer, {
        contentType: 'video/mp4',
        upsert: false,
      })
      if (uploadError) throw uploadError

      // Get a public URL (requires bucket to be public or a public policy)
      const { data: pub } = supabase.storage.from(bucket).getPublicUrl(fileName)
      const publicUrl = pub?.publicUrl || null

      // Persist a record of generation in 'videos' table
      const id = crypto.randomUUID()
      const createdAt = new Date().toISOString()
      const { data: inserted, error: insertError } = await supabase
        .from('videos')
        .insert({
          id,
          user_id: session.user.id,
          prompt,
          video_url: publicUrl,
          storage_path: fileName,
          title: title || (prompt.length > 80 ? `${prompt.slice(0, 77)}...` : prompt),
          status: 'generated',
          created_at: createdAt,
        })
        .select('*')
        .single()
      if (insertError) throw insertError

      return res.status(200).json({ ok: true, status, record: inserted as VideoRecord })
    }

    // If we cannot obtain binary content, store a metadata-only record
    const id = crypto.randomUUID()
    const createdAt = new Date().toISOString()
    const { data: inserted, error: insertError } = await supabase
      .from('videos')
      .insert({
        id,
        user_id: session.user.id,
        prompt,
        video_url: null,
        storage_path: null,
        title: title || (prompt.length > 80 ? `${prompt.slice(0, 77)}...` : prompt),
        status: 'generated',
        created_at: createdAt,
      })
      .select('*')
      .single()
    if (insertError) throw insertError

    return res.status(200).json({ ok: true, status, record: inserted as VideoRecord, message: 'Generated without binary payload' })
  } catch (e: any) {
    const msg = e?.message || 'Unknown error'
    return res.status(500).json({ ok: false, error: msg })
  }
}