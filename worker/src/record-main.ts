/**
 * Records a Capture from the live aisstream feed (it needs the key, so it runs on Marcin's
 * computer, never in tests or CI: ADR 0009). With `AISSTREAM_API_KEY=<key>` in worker/.env, from the
 * repo root:
 *   npm run record --workspace worker -- --minutes 10 --out src/fixtures/watch-area.ndjson
 * --minutes  how long to record (default 10)
 * --out      the Capture file, relative to worker/ (default src/fixtures/watch-area.ndjson)
 */
import { createWriteStream } from 'node:fs'
import { parseArgs } from 'node:util'
import { aisstreamConnection } from './live-source.ts'
import { jsonLog } from './log.ts'
import { recordCapture } from './record.ts'

const { values } = parseArgs({
  options: {
    minutes: { type: 'string', default: '10' },
    out: { type: 'string', default: 'src/fixtures/watch-area.ndjson' },
  },
})
const minutes = Number(values.minutes)
if (!(minutes > 0)) throw new Error(`--minutes must be a positive number, got ${values.minutes}`)
const apiKey = process.env.AISSTREAM_API_KEY
if (!apiKey) throw new Error('AISSTREAM_API_KEY is not set')

const out = createWriteStream(values.out)
jsonLog({ event: 'recording', minutes, out: values.out })
const { messages } = await recordCapture({
  connection: aisstreamConnection({ apiKey, log: jsonLog }),
  minutes,
  write: (line) => out.write(line),
})
await new Promise<void>((resolve, reject) =>
  out.end((error?: Error | null) => (error ? reject(error) : resolve())),
)
jsonLog({ event: 'recorded', messages, out: values.out })
