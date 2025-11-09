import type { GetServerSideProps } from 'next'
import Link from 'next/link'
import { useRouter } from 'next/router'
import { useState, useEffect } from 'react'
import Layout from '../components/Layout'
import { getServerSupabaseSession } from '../lib/serverAuth'
import { getSupabaseServer } from '../lib/supabaseServer'
import { getSupabaseClient } from '../lib/supabaseClient'
import VideoCard from '../components/VideoCard'
import { useAuth } from '../context/AuthContext'

type VideoRecord = { id: string; prompt: string; title?: string | null; video_url: string | null; youtube_url?: string | null; youtube_video_id?: string | null; status: string; storage_path?: string | null; created_at: string }
type CronJob = { id: string; job_type: string; status: string; started_at: string; completed_at?: string; details?: any; error?: string }
type Props = { email: string | null; youtubeLinked: boolean; channelTitle?: string | null; videos: VideoRecord[] }

export default function Dashboard({ email, youtubeLinked, channelTitle, videos: initialVideos }: Props) {
  const auth = useAuth()
  const router = useRouter()
  const linkedParam = router.query.youtubeLinked as string | undefined
  const errorParam = router.query.error as string | undefined
  const showLinkedSuccess = linkedParam === '1'
  const showLinkedFailure = linkedParam === '0'

  const startYouTubeLink = () => {
    window.location.href = '/api/auth/google'
  }

  const [prompt, setPrompt] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [items, setItems] = useState<VideoRecord[]>(initialVideos || [])
  const [cronStatus, setCronStatus] = useState<{ enabled: boolean; jobs: CronJob[] } | null>(null)
  const [triggerLoading, setTriggerLoading] = useState(false)
  const [loadingVideos, setLoadingVideos] = useState(false)

  useEffect(() => {
    fetchCronStatus()
  }, [])

  // Fetch user videos on mount using Supabase client
  useEffect(() => {
    async function fetchUserVideos() {
      if (!auth?.user?.id) return
      setLoadingVideos(true)
      try {
        const { data, error } = await getSupabaseClient()
          .from('videos')
          .select('id, prompt, title, video_url, youtube_url, youtube_video_id, status, storage_path, created_at')
          .eq('user_id', auth.user.id)
          .order('created_at', { ascending: false })
        if (error) throw error
        setItems((data as any) || [])
      } catch (e) {
        console.error('Failed to fetch videos:', e)
      } finally {
        setLoadingVideos(false)
      }
    }
    fetchUserVideos()
  }, [auth?.user?.id])

  // Optional realtime subscription for inserts/updates
  useEffect(() => {
    if (!auth?.user?.id) return
    const channel = getSupabaseClient().channel('videos-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'videos', filter: `user_id=eq.${auth.user.id}` }, (payload: any) => {
        // Re-fetch list on change for simplicity
        getSupabaseClient()
          .from('videos')
          .select('id, prompt, title, video_url, youtube_url, youtube_video_id, status, storage_path, created_at')
          .eq('user_id', auth.user!.id)
          .order('created_at', { ascending: false })
          .then(({ data }) => setItems((data as any) || []))
      })
      .subscribe()
    return () => {
      getSupabaseClient().removeChannel(channel)
    }
  }, [auth?.user?.id])

  const fetchCronStatus = async () => {
    try {
      const response = await fetch('/api/cron/status')
      if (response.ok) {
        const data = await response.json()
        setCronStatus({ enabled: data.schedulerEnabled, jobs: data.recentJobs })
      }
    } catch (error) {
      console.error('Failed to fetch cron status:', error)
    }
  }

  const triggerCronJob = async () => {
    setTriggerLoading(true)
    try {
      const response = await fetch('/api/cron/trigger', { method: 'POST' })
      if (response.ok) {
        alert('Cron job triggered successfully!')
        fetchCronStatus() // Refresh status
      } else {
        const error = await response.json()
        alert(`Failed to trigger cron job: ${error.error}`)
      }
    } catch (error) {
      alert('Failed to trigger cron job')
    } finally {
      setTriggerLoading(false)
    }
  }

  const submitGenerate = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitError(null)
    if (!prompt.trim()) {
      setSubmitError('Please enter a prompt')
      return
    }
    setSubmitting(true)
    try {
      const resp = await fetch('/api/generate-video', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt }),
      })
      const data = await resp.json()
      if (!resp.ok || !data.ok) {
        throw new Error(data.error || 'Failed to generate video')
      }
      if (data.record) {
        setItems([data.record, ...items])
        setPrompt('')
      }
    } catch (err: any) {
      setSubmitError(err?.message || 'Unknown error')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Layout>
      <main style={{ padding: '2rem' }}>
        <h1>Dashboard</h1>
        <p>Signed in as: {email ?? 'Unknown'}</p>
        <section style={{ marginTop: '1rem' }}>
          <h2>YouTube Account</h2>
          {youtubeLinked ? (
            <p>Linked {channelTitle ? `to: ${channelTitle}` : ''}</p>
          ) : (
            <p>Not linked</p>
          )}
          <button onClick={startYouTubeLink} style={{ marginTop: '0.5rem' }}>
            {youtubeLinked ? 'Relink YouTube Account' : 'Link YouTube Account'}
          </button>
          {showLinkedSuccess && (
            <p style={{ color: 'green', marginTop: '0.5rem' }}>YouTube account linked successfully.</p>
          )}
          {showLinkedFailure && (
            <p style={{ color: 'red', marginTop: '0.5rem' }}>Failed to link YouTube account{errorParam ? ` (${errorParam})` : ''}.</p>
          )}
        </section>
        <section style={{ marginTop: '1rem' }}>
          <h2>Generated Videos</h2>
          <form onSubmit={submitGenerate} style={{ marginBottom: '1rem' }}>
            <label htmlFor="prompt">Video prompt</label>
            <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.5rem' }}>
              <input
                id="prompt"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Describe your video idea"
                style={{ flex: 1 }}
              />
              <button type="submit" disabled={submitting}>{submitting ? 'Generating...' : 'Generate'}</button>
            </div>
            {submitError && <p style={{ color: 'red', marginTop: '0.5rem' }}>{submitError}</p>}
          </form>
          {items.length === 0 ? (
            <p className="text-gray-600">No videos yet! Generate your first AI video to get started.</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {items.map((v) => (
                <VideoCard
                  key={v.id}
                  video={v}
                  onRetryUpload={async (video) => {
                    try {
                      const resp = await fetch('/api/upload-youtube', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ storagePath: video.storage_path, title: video.title || video.prompt, privacyStatus: 'unlisted' })
                      })
                      const data = await resp.json()
                      if (!resp.ok || !data.ok) {
                        alert(`Upload failed: ${data.error || 'Unknown error'}`)
                      } else {
                        alert('Upload started or completed')
                        // Refresh list
                        const { data: fresh } = await getSupabaseClient()
                          .from('videos')
                          .select('id, prompt, title, video_url, youtube_url, youtube_video_id, status, storage_path, created_at')
                          .eq('user_id', auth.user!.id)
                          .order('created_at', { ascending: false })
                        setItems((fresh as any) || [])
                      }
                    } catch (e) {
                      alert('Upload request failed')
                    }
                  }}
                />
              ))}
            </div>
          )}
        </section>
        <section style={{ marginTop: '1rem' }}>
          <h2>Upload Status</h2>
          <p>No uploads in progress.</p>
        </section>
        <section style={{ marginTop: '1rem' }}>
          <h2>Automated Video Generation</h2>
          <p>Status: {cronStatus?.enabled ? '✅ Enabled' : '❌ Disabled'}</p>
          <button 
            onClick={triggerCronJob} 
            disabled={triggerLoading}
            style={{ marginTop: '0.5rem', marginRight: '0.5rem' }}
          >
            {triggerLoading ? 'Triggering...' : 'Trigger Now'}
          </button>
          <button 
            onClick={fetchCronStatus}
            style={{ marginTop: '0.5rem' }}
          >
            Refresh Status
          </button>
          {cronStatus && cronStatus.jobs.length > 0 && (
            <div style={{ marginTop: '1rem' }}>
              <h3>Recent Cron Jobs</h3>
              <ul>
                {cronStatus.jobs.map((job) => (
                  <li key={job.id} style={{ marginBottom: '0.5rem' }}>
                    <span>{new Date(job.started_at).toLocaleString()} — </span>
                    <strong>{job.job_type}</strong>
                    <span> — Status: {job.status}</span>
                    {job.error && (
                      <span style={{ color: 'red' }}> — Error: {job.error}</span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
        <form method="POST" action="/api/auth/logout" style={{ marginTop: '1rem' }}>
          <button type="submit">Logout</button>
        </form>
        <p style={{ marginTop: '1rem' }}>
          <Link href="/">Go Home</Link>
        </p>
      </main>
    </Layout>
  )
}

export const getServerSideProps: GetServerSideProps = async ({ req }) => {
  const session = await getServerSupabaseSession(req as any)
  if (!session) {
    return {
      redirect: { destination: '/login', permanent: false },
    }
  }
  // Check if YouTube tokens exist for this user
  let youtubeLinked = false
  let channelTitle: string | null = null
  try {
    const supabaseServer = getSupabaseServer()
    const { data, error } = await supabaseServer
      .from('youtube_tokens')
      .select('channel_title')
      .eq('user_id', session.user.id)
      .limit(1)
      .maybeSingle()
    if (!error && data) {
      youtubeLinked = true
      channelTitle = (data as any).channel_title || null
    }
  } catch (e) {
    // swallow
  }
  // Fetch user videos
  let videos: VideoRecord[] = []
  try {
    const supabaseServer = getSupabaseServer()
    const { data } = await supabaseServer
      .from('videos')
      .select('id, prompt, title, video_url, youtube_url, status, storage_path, created_at')
      .eq('user_id', session.user.id)
      .order('created_at', { ascending: false })
    videos = (data as any) || []
  } catch (_) {}

  return { props: { email: session.user?.email ?? null, youtubeLinked, channelTitle, videos } }
}