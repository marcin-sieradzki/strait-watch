import { expect, test, type Page } from '@playwright/test'

/** The view state the stage names in `data-view`: overview, flyingToStrait, closeUp, flyingBack. */
function view(page: Page) {
  return page.locator('[data-view]')
}

/** Flights take up to 4 s. */
const FLIGHT = { timeout: 15_000 }

test('enters Øresund from its marker and flies back to the Overview with Back', async ({
  page,
}) => {
  await page.goto('/')
  await expect(view(page)).toHaveAttribute('data-view', 'overview')

  // The Close-up's fine land loads as the flight starts, and fades in over the Overview's.
  const closeUpLand = page.waitForResponse((response) =>
    response.url().endsWith('/land/closeup-oresund.bin'),
  )
  await page.getByRole('button', { name: 'Fly into Øresund' }).click()
  expect((await closeUpLand).ok()).toBe(true)
  await expect(view(page)).toHaveAttribute('data-view', 'closeUp', FLIGHT)
  await expect(page.getByRole('heading', { name: 'Øresund' })).toBeVisible()

  await page.getByRole('button', { name: 'Back to the Overview' }).click()
  await expect(view(page)).toHaveAttribute('data-view', 'overview', FLIGHT)
  await expect(page.getByRole('heading', { name: 'Øresund' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Fly into Øresund' })).toBeVisible()
})

test('with reduced motion, enters Øresund from its top-bar button and leaves it with Esc', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  const straits = page.getByRole('radiogroup', { name: 'Straits' })
  await straits.getByRole('radio', { name: 'Øresund' }).click()
  // A reduced-motion flight is a 0.6 s fade.
  await expect(view(page)).toHaveAttribute('data-view', 'closeUp', { timeout: 3_000 })
  await expect(page.getByRole('heading', { name: 'Øresund' })).toBeVisible()
  await expect(straits.getByRole('radio', { name: 'Øresund' })).toHaveAttribute(
    'aria-checked',
    'true',
  )

  await page.keyboard.press('Escape')
  await expect(view(page)).toHaveAttribute('data-view', 'overview', { timeout: 3_000 })
})
