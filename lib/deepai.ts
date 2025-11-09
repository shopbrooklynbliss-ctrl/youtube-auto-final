// Placeholder DeepAI video SDK integration.
// If @deepai/video is installed, this file will use it; otherwise it provides a safe stub.

let deepai: any

try {
  // Dynamically require to avoid build-time failure if optional dependency is missing.
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const DeepAIVideo = require('@deepai/video')
  deepai = new DeepAIVideo({ apiKey: process.env.AI_VIDEO_API_KEY })
} catch {
  deepai = {
    generate: async (_params: any) => {
      return { id: 'stub', status: 'skipped', message: 'DeepAI SDK not installed' }
    },
  }
}

export { deepai }