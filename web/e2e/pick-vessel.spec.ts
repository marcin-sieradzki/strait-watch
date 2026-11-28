import { expect, test, type Page } from '@playwright/test'

// Fed by the local worker replaying the Capture (playwright.config.ts).
const FLIGHT = { timeout: 15_000 }
const LOAD = { timeout: 60_000 }

function view(page: Page) {
  return page.locator('[data-view]')
}

/** Whether the scene shows the pointer cursor, which it does over a pickable Vessel. */
async function overVessel(page: Page): Promise<boolean> {
  return page.locator('canvas').evaluate((canvas) => canvas.style.cursor === 'pointer')
}

/**
 * Moves the mouse in rings out from Øresund's marker (skipping the marker itself) until it rests
 * on a Vessel, and clicks it. Returns false if none is found within `radius` px.
 */
async function clickVesselNearOresund(page: Page, radius = 60): Promise<boolean> {
  const marker = await page.getByRole('button', { name: 'Fly into Øresund' }).boundingBox()
  if (!marker) return false
  const cx = marker.x + marker.width / 2
  const cy = marker.y + marker.height / 2
  for (let r = 4; r <= radius; r += 3) {
    const steps = Math.max(8, Math.round((2 * Math.PI * r) / 3))
    for (let i = 0; i < steps; i++) {
      const x = cx + r * Math.cos((2 * Math.PI * i) / steps)
      const y = cy + r * Math.sin((2 * Math.PI * i) / steps)
      const onMarker =
        x >= marker.x - 2 &&
        x <= marker.x + marker.width + 2 &&
        y >= marker.y - 2 &&
        y <= marker.y + marker.height + 2
      if (onMarker) continue
      await page.mouse.move(x, y)
      // The hover raycast runs on the next frame.
      await page.waitForTimeout(34)
      if (!(await overVessel(page))) continue
      await page.mouse.click(x, y)
      return true
    }
  }
  return false
}

test('clicks a Vessel in Øresund, flies into the Close-up with its Card, and Esc undoes each step', async ({
  page,
}) => {
  await page.goto('/')
  await expect(view(page)).toHaveAttribute('data-view', 'overview')
  await expect(page.getByRole('progressbar', { name: 'Loading the coast' })).toBeHidden(LOAD)

  // Vessels arrive with the stream's snapshot; a Vessel just outside the Strait opens its Card in
  // the Overview instead, so close it and look again.
  await expect
    .poll(
      async () => {
        if (!(await clickVesselNearOresund(page))) return 'no Vessel found'
        await page.waitForTimeout(200)
        const kind = await view(page).getAttribute('data-view')
        if (kind === 'overview') await page.keyboard.press('Escape')
        return kind
      },
      { timeout: 60_000, intervals: [500] },
    )
    .not.toMatch(/overview|no Vessel found/)

  await expect(view(page)).toHaveAttribute('data-view', 'closeUp', FLIGHT)
  await expect(page.getByRole('heading', { name: 'Øresund' })).toBeVisible()
  const card = page.getByRole('dialog')
  await expect(card).toBeVisible()
  await expect(card.getByText('MMSI', { exact: true })).toBeVisible()
  await expect(card.getByText('Entered by crew')).toBeVisible()
  await expect(card.getByText('Last report')).toBeVisible()
  const picked = await view(page).getAttribute('data-picked')
  await expect(card.getByText(picked ?? '', { exact: true })).toBeVisible()

  await page.keyboard.press('Escape')
  await expect(card).toBeHidden()
  await expect(view(page)).toHaveAttribute('data-view', 'closeUp')

  await page.keyboard.press('Escape')
  await expect(view(page)).toHaveAttribute('data-view', 'overview', FLIGHT)
})
