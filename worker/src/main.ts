/**
 * Runs the worker. With AISSTREAM_API_KEY set it holds the live aisstream subscription (ADR 0002);
 * without it, it replays a Capture, so local development needs no key (ADR 0009):
 *   AISSTREAM_API_KEY  the aisstream key; when set, the live feed is used
 *   CAPTURE  path to a Capture (default: the hand-written fixture)
 *   SPEED    replay speed factor (default 1, real time)
 *   LOOP     replay the Capture again and again (default 1; 0 plays it once)
 *   PORT     HTTP port (default 8080)
 *   ALLOWED_ORIGINS, VERCEL_SCOPE  see origins.ts
 *   UPSTASH_REDIS_REST_URL, UPSTASH_REDIS_REST_TOKEN, WARM_START_KEY  see warm-start.ts
 */
import { readFileSync } from 'node:fs'
import { captureSource } from './capture.ts'
import type { FeedSource } from './feed-source.ts'
import { liveSource } from './live-source.ts'
import { originPolicyFromEnv } from './origins.ts'
import { warmStartFromEnv } from './warm-start.ts'
import { createWorker } from './worker.ts'

const apiKey = process.env.AISSTREAM_API_KEY
const capturePath = process.env.CAPTURE ?? new URL('./fixtures/handful.ndjson', import.meta.url)
const speed = Number(process.env.SPEED ?? 1)
const loop = process.env.LOOP !== '0'
const port = Number(process.env.PORT ?? 8080)
if (!(speed > 0)) throw new Error(`SPEED must be a positive number, got ${process.env.SPEED}`)

const source: FeedSource = apiKey
  ? liveSource({ apiKey })
  : captureSource(readFileSync(capturePath, 'utf8'), { speed, loop })
const feed = apiKey
  ? { feed: 'aisstream' }
  : { feed: 'capture', capture: String(capturePath), speed, loop }

const warmStart = warmStartFromEnv(process.env) ?? undefined
if (!warmStart) console.log(JSON.stringify({ event: 'warm-start-off', reason: 'no Upstash env' }))

const worker = createWorker({ source, allowOrigin: originPolicyFromEnv(process.env), warmStart })

worker.server.listen(port, () => {
  void worker.start()
  console.log(
    JSON.stringify({
      event: 'listening',
      port,
      ...feed,
      stream: '/events',
    }),
  )
})

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    void worker.stop().then(() => process.exit(0))
  })
}
