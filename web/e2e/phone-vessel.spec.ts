import { devices, expect, test, type Page } from '@playwright/test'

// A phone held upright, in the project's Chromium: a phone's viewport, touch and user agent. Fed
// by the local worker replaying the Capture (playwright.config.ts).
const { defaultBrowserType: _, ...pixel } = devices['Pixel 7']
test.use(pixel)

const LOAD = { timeout: 60_000 }

/**
 * Taps in rings out from Øresund's marker (skipping the marker itself) until a tap opens a Vessel
 * Card. A finger has no hover, so each tap is a guess; the hit radius makes a near miss count.
 * Returns false if none opens within `radius` px.
 */
async function tapVesselNearOresund(page: Page, radius = 80): Promise<boolean> {
  const marker = await page.getByRole('button', { name: 'Fly into Øresund' }).boundingBox()
  if (!marker) return false
  const cx = marker.x + marker.width / 2
  const cy = marker.y + marker.height / 2
  const card = page.getByRole('dialog')
  // Taps 20 px apart: within the 22 px touch hit radius, no Vessel between them is missed.
  for (let r = 20; r <= radius; r += 20) {
    const steps = Math.max(6, Math.round((2 * Math.PI * r) / 20))
    for (let i = 0; i < steps; i++) {
      const x = cx + r * Math.cos((2 * Math.PI * i) / steps)
      const y = cy + r * Math.sin((2 * Math.PI * i) / steps)
      const onMarker =
        x >= marker.x - 4 &&
        x <= marker.x + marker.width + 4 &&
        y >= marker.y - 4 &&
        y <= marker.y + marker.height + 4
      if (onMarker) continue
      await page.touchscreen.tap(x, y)
      await page.waitForTimeout(100)
      if ((await card.count()) > 0) return true
    }
  }
  return false
}

test('on a phone, a tap near a Vessel opens its Card as a labelled bottom sheet', async ({
  page,
}) => {
  await page.goto('/')
  const view = page.locator('[data-view]')
  await expect(view).toHaveAttribute('data-view', 'overview')
  await expect(page.getByRole('progressbar', { name: 'Loading the coast' })).toBeHidden(LOAD)

  // Vessels arrive with the stream's snapshot; until then no tap opens a Card.
  await expect
    .poll(() => tapVesselNearOresund(page), { timeout: 60_000, intervals: [500] })
    .toBe(true)

  const card = page.getByRole('dialog')
  await expect(card).toBeVisible()
  await expect(card).toHaveAttribute('data-anchor', 'bottom')
  await expect(card.getByText('MMSI', { exact: true })).toBeVisible()
  const picked = await view.getAttribute('data-picked')
  await expect(card.getByText(picked ?? '', { exact: true })).toBeVisible()

  // Labelled by its heading, the Vessel's name.
  const heading = card.getByRole('heading').first()
  await expect(card).toHaveAccessibleName((await heading.textContent()) ?? '')

  // The sheet spans the screen's width at its foot.
  const box = await card.boundingBox()
  const viewport = page.viewportSize()
  expect(box && viewport && Math.round(box.width)).toBe(viewport?.width)

  await card.getByRole('button', { name: 'Close' }).tap()
  await expect(card).toBeHidden()
})
