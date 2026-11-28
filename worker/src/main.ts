/**
 * Runs the worker. With AISSTREAM_API_KEY set it holds the live aisstream subscription (ADR 0002);
 * without it, it replays a Capture, so local development needs no key (ADR 0009). In production
 * (NODE_ENV=production) a missing key is an error: it exits rather than replay.
 *   AISSTREAM_API_KEY  the aisstream key; when set, the live feed is used
 *   CAPTURE  path to a Capture (default: the hand-written fixture)
 *   SPEED    replay speed factor (default 1, real time)
 *   LOOP     replay the Capture again and again (default 1; 0 plays it once)
 *   PORT     HTTP port (default 8080)
 *   MAX_CLIENTS  the connection cap: browsers past it get a 503 (default 500)
 *   ALLOWED_ORIGINS, VERCEL_SCOPE  see origins.ts
 *   UPSTASH_REDIS_REST_URL, UPSTASH_REDIS_REST_TOKEN, WARM_START_KEY  see warm-start.ts
 */
import { readFileSync } from 'node:fs'
import { captureSource } from './capture.ts'
import { feedFromEnv, type FeedChoice } from './feed-from-env.ts'
import type { FeedSource } from './feed-source.ts'
import { liveSource } from './live-source.ts'
import { jsonLog } from './log.ts'
import { originPolicyFromEnv } from './origins.ts'
import { warmStartFromEnv } from './warm-start.ts'
import { createWorker, DEFAULT_MAX_CLIENTS } from './worker.ts'

let choice: FeedChoice
try {
  choice = feedFromEnv(process.env)
} catch (error) {
  jsonLog({ event: 'config-error', error: String(error) })
  process.exit(1)
}
const port = Number(process.env.PORT ?? 8080)
const maxClients = Number(process.env.MAX_CLIENTS ?? DEFAULT_MAX_CLIENTS)
if (!(maxClients > 0))
  throw new Error(`MAX_CLIENTS must be a positive number, got ${process.env.MAX_CLIENTS}`)

const source: FeedSource =
  choice.feed === 'aisstream'
    ? liveSource({ apiKey: choice.apiKey, log: jsonLog })
    : captureSource(readFileSync(choice.capture, 'utf8'), {
        speed: choice.speed,
        loop: choice.loop,
        log: jsonLog,
      })
const feed =
  choice.feed === 'aisstream'
    ? { feed: 'aisstream' }
    : { feed: 'capture', capture: String(choice.capture), speed: choice.speed, loop: choice.loop }

const warmStart = warmStartFromEnv(process.env) ?? undefined
if (!warmStart) jsonLog({ event: 'warm-start-off', reason: 'Upstash env missing or invalid' })

const worker = createWorker({
  source,
  allowOrigin: originPolicyFromEnv(process.env),
  maxClients,
  warmStart,
  log: jsonLog,
})

worker.server.listen(port, () => {
  void worker.start()
  jsonLog({ event: 'listening', port, ...feed, maxClients })
})

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    void worker.stop().then(() => process.exit(0))
  })
}
