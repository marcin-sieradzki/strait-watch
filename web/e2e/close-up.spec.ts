import { expect, test, type Page } from '@playwright/test'

/** The view state the stage names in `data-view`: overview, flyingToStrait, closeUp, flyingBack. */
function view(page: Page) {
  return page.locator('[data-view]')
}

/** Flights take up to 4 s; a Close-up file is a few MB to download and shade. */
const FLIGHT = { timeout: 15_000 }
const CLOSE_UP_LOAD = { timeout: 60_000 }

test('enters Øresund from its marker and flies back to the Overview with Back', async ({
  page,
}) => {
  await page.goto('/')
  await expect(view(page)).toHaveAttribute('data-view', 'overview')
  await expect(page.getByRole('progressbar', { name: 'Loading the coast' })).toBeHidden(
    CLOSE_UP_LOAD,
  )

  await page.getByRole('button', { name: 'Fly into Øresund' }).click()
  await expect(view(page)).toHaveAttribute('data-view', 'closeUp', FLIGHT)
  await expect(page.getByRole('heading', { name: 'Øresund' })).toBeVisible()
  await expect(page.getByRole('progressbar', { name: 'Loading the Øresund close-up' })).toBeHidden(
    CLOSE_UP_LOAD,
  )
  await expect(page.getByText('The Øresund close-up didn’t load')).toHaveCount(0)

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
  const straits = page.getByRole('group', { name: 'Straits' })
  await straits.getByRole('button', { name: 'Øresund' }).click()
  // A reduced-motion flight is a 0.6 s fade.
  await expect(view(page)).toHaveAttribute('data-view', 'closeUp', { timeout: 3_000 })
  await expect(page.getByRole('heading', { name: 'Øresund' })).toBeVisible()
  await expect(straits.getByRole('button', { name: 'Øresund' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )

  await page.keyboard.press('Escape')
  await expect(view(page)).toHaveAttribute('data-view', 'overview', { timeout: 3_000 })
})
