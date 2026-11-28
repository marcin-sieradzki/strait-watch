/**
 * Runs the worker. For now it always replays a Capture, so it needs no API key:
 *   CAPTURE  path to a Capture (default: the hand-written fixture)
 *   SPEED    replay speed factor (default 1, real time)
 *   PORT     HTTP port (default 8080)
 *   MAX_CLIENTS  the connection cap: browsers past it get a 503 (default 500)
 *   ALLOWED_ORIGINS, VERCEL_SCOPE  see origins.ts
 *   UPSTASH_REDIS_REST_URL, UPSTASH_REDIS_REST_TOKEN, WARM_START_KEY  see warm-start.ts
 */
import { readFileSync } from 'node:fs'
import { captureSource } from './capture.ts'
import { jsonLog } from './log.ts'
import { originPolicyFromEnv } from './origins.ts'
import { warmStartFromEnv } from './warm-start.ts'
import { createWorker, DEFAULT_MAX_CLIENTS } from './worker.ts'

const capturePath = process.env.CAPTURE ?? new URL('./fixtures/handful.ndjson', import.meta.url)
const speed = Number(process.env.SPEED ?? 1)
const port = Number(process.env.PORT ?? 8080)
const maxClients = Number(process.env.MAX_CLIENTS ?? DEFAULT_MAX_CLIENTS)
if (!(maxClients > 0))
  throw new Error(`MAX_CLIENTS must be a positive number, got ${process.env.MAX_CLIENTS}`)
if (!(speed > 0)) throw new Error(`SPEED must be a positive number, got ${process.env.SPEED}`)

const warmStart = warmStartFromEnv(process.env) ?? undefined
if (!warmStart) jsonLog({ event: 'warm-start-off', reason: 'no Upstash env' })

const worker = createWorker({
  source: captureSource(readFileSync(capturePath, 'utf8'), { speed, log: jsonLog }),
  allowOrigin: originPolicyFromEnv(process.env),
  maxClients,
  warmStart,
  log: jsonLog,
})

worker.server.listen(port, () => {
  void worker.start()
  jsonLog({ event: 'listening', port, capture: String(capturePath), speed, maxClients })
})

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    void worker.stop().then(() => process.exit(0))
  })
}
