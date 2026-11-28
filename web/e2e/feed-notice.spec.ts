import { expect, test } from '@playwright/test'

// Fed by the local worker replaying the Capture (playwright.config.ts). The journey stands in for
// the worker stopping by refusing the page's requests for its stream, then letting them through.
const RECONNECT = { timeout: 45_000 }

test('says the live feed is delayed while the worker is down, and clears once it is back', async ({
  page,
}) => {
  let workerDown = true
  await page.route('**/events', (route) =>
    workerDown ? route.abort('connectionrefused') : route.continue(),
  )
  await page.goto('/')

  const notice = page.getByText('Live feed delayed')
  await expect(notice).toBeVisible(RECONNECT)

  workerDown = false
  // The Feed Client retries with backoff (at most 30 s), then the stream opens and the notice goes.
  await expect(notice).toBeHidden(RECONNECT)
})
