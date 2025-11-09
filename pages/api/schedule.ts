import type { NextApiRequest, NextApiResponse } from 'next'
import { initScheduler } from '../../lib/scheduler'

export default function handler(_req: NextApiRequest, res: NextApiResponse) {
  initScheduler()
  res.status(200).json({ status: 'scheduler initialized' })
}