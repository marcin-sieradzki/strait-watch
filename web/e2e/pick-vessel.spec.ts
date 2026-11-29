import { expect, test, type Page } from '@playwright/test'

// Fed by the local worker replaying the Capture (playwright.config.ts).
const FLIGHT = { timeout: 15_000 }
/** The Overview is framed beside the Vessel table, about 1.7 times further out than across the
 * whole window, so it takes 13 wheel ticks to bring Øresund about as close as 8 did then. */
const ZOOM_TICKS = 13

function view(page: Page) {
  return page.locator('[data-view]')
}

/** Whether the scene shows the pointer cursor, which it does over a pickable Vessel. */
async function overVessel(page: Page): Promise<boolean> {
  return page.locator('canvas').evaluate((canvas) => canvas.style.cursor === 'pointer')
}

/**
 * Moves the mouse in rings out from Øresund's marker (skipping the marker itself) until it rests
 * on a Vessel, and clicks it. Returns false if none is found within `radius` px. The search
 * starts after the last point `from.tried` reached, so a Vessel found and turned down on an
 * earlier call isn't found again: the points are taken from the marker, and the marker and the
 * Vessels move together on screen when the camera follows a picked Vessel.
 */
async function clickVesselNearOresund(
  page: Page,
  from: { tried: number },
  radius = 60,
): Promise<boolean> {
  const marker = await page.getByRole('button', { name: 'Fly into Øresund' }).boundingBox()
  if (!marker) return false
  const cx = marker.x + marker.width / 2
  const cy = marker.y + marker.height / 2
  let point = 0
  for (let r = 4; r <= radius; r += 3) {
    const steps = Math.max(8, Math.round((2 * Math.PI * r) / 3))
    for (let i = 0; i < steps; i++) {
      if (point++ < from.tried) continue
      from.tried = point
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
  from.tried = 0
  return false
}

/**
 * Pans the Overview (a right-button drag) until Øresund's marker is centred `x` px across. A drag
 * doesn't move the map 1:1 with the pointer (it pans the sea under a tilted camera, and glides on
 * after), so this
 * measures the marker after each drag and drags again by what is left, scaled by how far the last
 * drag moved it.
 */
async function dragOresundTo(page: Page, x: number): Promise<void> {
  const marker = page.getByRole('button', { name: 'Fly into Øresund' })
  let gain = 1
  for (let attempt = 0; attempt < 6; attempt++) {
    const box = await marker.boundingBox()
    if (!box) throw new Error('Øresund’s marker is off screen')
    const at = box.x + box.width / 2
    const off = x - at
    if (Math.abs(off) < 12) return
    // Grab the map just below the marker, so the drag starts on the canvas.
    const y = box.y + box.height + 12
    const by = off / gain
    await page.mouse.move(at, y)
    await page.mouse.down({ button: 'right' })
    await page.mouse.move(at + by, y, { steps: 8 })
    await page.mouse.up({ button: 'right' })
    // The orbit is damped: the map glides on a little after the drag ends.
    await page.waitForTimeout(800)
    const after = await marker.boundingBox()
    if (!after) throw new Error('Øresund’s marker went off screen while dragging')
    const moved = after.x + after.width / 2 - at
    if (Math.abs(moved) > 1) gain = Math.min(4, Math.max(0.25, moved / by))
  }
}

test('clicks a Vessel in Øresund, flies into the Close-up with its Card, and Esc undoes each step', async ({
  page,
}) => {
  // About 20 s on Marcin's Mac: the drags and zoom steps take most of it.
  test.setTimeout(60_000)
  await page.goto('/')
  await expect(view(page)).toHaveAttribute('data-view', 'overview')
  // In the Overview a Strait's extent is only a few px across, mostly under its marker: zoom in
  // so its Vessels show around the marker. Zooming closes in on the middle of the map beside the
  // Vessel table and spreads the rest outwards, which carries Øresund (east of that middle) off
  // towards the table: keep dragging it back to the middle between zoom steps, as a visitor would.
  const table = await page.getByRole('button', { name: /^Vessels/ }).boundingBox()
  expect(table).toBeTruthy()
  const middleX = table!.x / 2
  for (let i = 0; i < ZOOM_TICKS; i++) {
    if (i % 3 === 0) await dragOresundTo(page, middleX)
    await page.mouse.wheel(0, -200)
    await page.waitForTimeout(50)
  }
  await dragOresundTo(page, middleX)
  await page.waitForTimeout(1_000)

  // Vessels arrive with the stream's snapshot; a Vessel just outside the Strait opens its Card in
  // the Overview instead, so close it and look further out.
  const search = { tried: 0 }
  await expect
    .poll(
      async () => {
        if (!(await clickVesselNearOresund(page, search))) return 'no Vessel found'
        await page.waitForTimeout(200)
        const kind = await view(page).getAttribute('data-view')
        if (kind === 'overview') {
          await page.keyboard.press('Escape')
          // Let the camera finish following the turned-down Vessel before searching again.
          await page.waitForTimeout(1_000)
        }
        return kind
      },
      // Inside the test's own timeout, so a miss reports here rather than as a test timeout.
      { timeout: 20_000, intervals: [500] },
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
