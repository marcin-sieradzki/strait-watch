import { fileURLToPath } from 'node:url'
import { defineConfig, devices } from '@playwright/test'

const PORT = 3100
/** The local worker that replays the committed Capture to the journeys (ADR 0009). */
const FEED_PORT = 8090
const CAPTURE = fileURLToPath(new URL('../worker/src/fixtures/watch-area.ndjson', import.meta.url))

// The journeys run on the production build, as a visitor meets it, on Marcin's computer (not in
// the cloud): they need the baked terrain files in public/terrain and a GPU-backed browser.
export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'on-first-retry',
    // Optional override for sandboxes that ship a different Chromium build.
    launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined },
  },
  // The `chromium` channel runs Chrome's new headless mode, which draws on the GPU; the default
  // headless shell falls back to SwiftShader at a few frames a second, and flights (timed in
  // frames, at most 50 ms each) then outlast the journeys' timeouts.
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], channel: 'chromium' } }],
  webServer: [
    {
      // As `npm run dev:local` runs it: the Capture on a loop, and never the live feed.
      command: 'npm run dev --workspace worker',
      cwd: '..',
      env: { AISSTREAM_API_KEY: '', CAPTURE, PORT: String(FEED_PORT), LOOP: '1' },
      url: `http://localhost:${FEED_PORT}/health`,
      timeout: 60_000,
      reuseExistingServer: !process.env.CI,
    },
    {
      command: `npm run build && npm start -- --port ${PORT}`,
      env: { NEXT_PUBLIC_FEED_URL: `http://localhost:${FEED_PORT}` },
      port: PORT,
      timeout: 180_000,
      reuseExistingServer: !process.env.CI,
    },
  ],
})
