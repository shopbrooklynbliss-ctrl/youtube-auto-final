import { createServer } from 'http'
import { parse } from 'url'
import next from 'next'
import { initScheduler } from './lib/scheduler'

const dev = process.env.NODE_ENV !== 'production'
const hostname = 'localhost'
const port = parseInt(process.env.PORT || '3002', 10)

// Create the Next.js app
const app = next({ dev, hostname, port })
const handle = app.getRequestHandler()

app.prepare().then(() => {
  // Initialize the scheduler on server startup
  if (process.env.ENABLE_CRON === 'true') {
    console.log('[server] Initializing scheduler...')
    initScheduler()
    console.log('[server] Scheduler initialized successfully')
  } else {
    console.log('[server] Cron jobs disabled (ENABLE_CRON !== true)')
  }

  createServer(async (req, res) => {
    try {
      // Be sure to pass `true` as the second argument to `url.parse`.
      // This tells it to parse the query section of the URL.
      const parsedUrl = parse(req.url!, true)
      const { pathname, query } = parsedUrl

      if (pathname === '/api/health') {
        res.statusCode = 200
        res.setHeader('Content-Type', 'application/json')
        res.end(JSON.stringify({ status: 'ok', timestamp: new Date().toISOString() }))
        return
      }

      await handle(req, res, parsedUrl)
    } catch (err) {
      console.error('Error occurred handling', req.url, err)
      res.statusCode = 500
      res.end('internal server error')
    }
  })
    .once('error', (err: any) => {
      console.error(err)
      process.exit(1)
    })
    .listen(port, () => {
      console.log(`> Ready on http://${hostname}:${port}`)
    })
})