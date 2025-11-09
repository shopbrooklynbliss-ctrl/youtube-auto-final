import React from 'react'

type VideoRecord = {
  id: string
  prompt: string
  title?: string | null
  video_url: string | null
  youtube_url?: string | null
  youtube_video_id?: string | null
  status: string
  storage_path?: string | null
  created_at: string
}

type Props = {
  video: VideoRecord
  onRetryUpload?: (video: VideoRecord) => void
}

function statusBadgeColor(status: string) {
  switch (status) {
    case 'uploaded':
      return 'bg-green-100 text-green-800 border-green-200'
    case 'uploading':
      return 'bg-yellow-100 text-yellow-800 border-yellow-200'
    case 'failed':
      return 'bg-red-100 text-red-800 border-red-200'
    default:
      return 'bg-gray-100 text-gray-800 border-gray-200'
  }
}

export default function VideoCard({ video, onRetryUpload }: Props) {
  const displayTitle = video.title || (video.prompt.length > 80 ? `${video.prompt.slice(0, 77)}...` : video.prompt)
  const youtubeUrl = video.youtube_url || (video.youtube_video_id ? `https://youtube.com/watch?v=${video.youtube_video_id}` : null)

  return (
    <div className="rounded-lg shadow-sm hover:shadow-md border border-gray-200 transition-shadow p-4 bg-white">
      <div className="mb-3">
        {video.video_url ? (
          <video src={video.video_url} className="w-full rounded-md" controls preload="metadata" />
        ) : (
          <div className="w-full h-40 bg-gray-100 rounded-md flex items-center justify-center text-gray-500 text-sm">
            No video file available
          </div>
        )}
      </div>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold text-gray-900">{displayTitle}</h3>
          <p className="text-sm text-gray-600">{video.prompt}</p>
        </div>
        <span className={`text-xs px-2 py-1 rounded-full border ${statusBadgeColor(video.status)}`}>
          {video.status === 'uploaded' ? 'Uploaded' : video.status === 'uploading' ? 'Uploading' : video.status === 'generated' ? 'Generated' : video.status}
        </span>
      </div>
      <div className="mt-3 flex items-center gap-3 text-sm">
        {video.video_url && (
          <a className="text-blue-600 hover:underline" href={video.video_url} target="_blank" rel="noreferrer">Storage</a>
        )}
        {youtubeUrl && (
          <a className="text-red-600 hover:underline" href={youtubeUrl} target="_blank" rel="noreferrer">YouTube</a>
        )}
        {!youtubeUrl && video.storage_path && onRetryUpload && (
          <button
            className="ml-auto inline-flex items-center px-3 py-1.5 rounded-md bg-blue-600 text-white hover:bg-blue-700"
            onClick={() => onRetryUpload(video)}
          >
            Retry Upload
          </button>
        )}
      </div>
      <div className="mt-2 text-xs text-gray-500">{new Date(video.created_at).toLocaleString()}</div>
    </div>
  )
}