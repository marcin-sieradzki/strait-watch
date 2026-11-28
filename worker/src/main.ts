/**
 * Runs the worker. For now it always replays a Capture, so it needs no API key:
 *   CAPTURE  path to a Capture (default: the hand-written fixture)
 *   SPEED    replay speed factor (default 1, real time)
 *   PORT     HTTP port (default 8080)
 *   ALLOWED_ORIGINS, VERCEL_SCOPE  see origins.ts
 */
import { readFileSync } from 'node:fs'
import { captureSource } from './capture.ts'
import { originPolicyFromEnv } from './origins.ts'
import { createWorker } from './worker.ts'

const capturePath = process.env.CAPTURE ?? new URL('./fixtures/handful.ndjson', import.meta.url)
const speed = Number(process.env.SPEED ?? 1)
const port = Number(process.env.PORT ?? 8080)
if (!(speed > 0)) throw new Error(`SPEED must be a positive number, got ${process.env.SPEED}`)

const worker = createWorker({
  source: captureSource(readFileSync(capturePath, 'utf8'), { speed }),
  allowOrigin: originPolicyFromEnv(process.env),
})

worker.server.listen(port, () => {
  worker.start()
  console.log(
    JSON.stringify({
      event: 'listening',
      port,
      capture: String(capturePath),
      speed,
      stream: '/events',
    }),
  )
})

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    void worker.stop().then(() => process.exit(0))
  })
}
