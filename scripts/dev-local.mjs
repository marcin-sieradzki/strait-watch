// Runs the web app against a local worker replaying the committed Capture of the Watch Area, so
// front-end work needs no aisstream key and no deployed worker (ADR 0009). Ctrl-C stops both.
//   FEED_PORT  the worker's port (default 8080)
//   SPEED      the replay speed factor (default 1)
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const capture = fileURLToPath(new URL('../worker/src/fixtures/watch-area.ndjson', import.meta.url))
const port = process.env.FEED_PORT ?? '8080'

const children = [
  run('dev:worker', {
    // Empty, so a key in worker/.env can't switch the worker to the live feed.
    AISSTREAM_API_KEY: '',
    CAPTURE: capture,
    PORT: port,
    LOOP: '1',
  }),
  run('dev', { NEXT_PUBLIC_FEED_URL: `http://localhost:${port}` }),
]

function run(script, env) {
  const child = spawn('npm', ['run', script], {
    cwd: root,
    stdio: 'inherit',
    env: { ...process.env, ...env },
    // Its own process group, so stopping it reaches next and tsx under npm.
    detached: true,
  })
  child.on('exit', (code) => {
    stopAll('SIGTERM')
    process.exitCode = code ?? 0
  })
  return child
}

function stopAll(signal) {
  for (const child of children) {
    try {
      process.kill(-child.pid, signal)
    } catch {
      // Already gone.
    }
  }
}

for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, () => stopAll(signal))
