import { devices, expect, test } from '@playwright/test'

// A phone held upright, in the project's Chromium: a phone's viewport, touch and user agent.
const { defaultBrowserType: _, ...pixel } = devices['Pixel 7']
test.use(pixel)

const FLIGHT = { timeout: 15_000 }
const LOAD = { timeout: 60_000 }

test('on a phone, loads the phone Overview and enters Øresund with a tap', async ({ page }) => {
  const phoneOverview = page.waitForResponse(
    (response) => new URL(response.url()).pathname === '/terrain/overview-phone.bin',
  )
  await page.goto('/')
  expect((await phoneOverview).ok()).toBe(true)
  const view = page.locator('[data-view]')
  await expect(view).toHaveAttribute('data-view', 'overview')
  await expect(page.getByRole('progressbar', { name: 'Loading the coast' })).toBeHidden(LOAD)
  await expect(page.getByText('The coast didn’t load')).toHaveCount(0)

  await page.getByRole('button', { name: 'Fly into Øresund' }).tap()
  await expect(view).toHaveAttribute('data-view', 'closeUp', FLIGHT)
  await expect(page.getByRole('heading', { name: 'Øresund' })).toBeVisible()
  // On a phone the Strait buttons are a Select, showing the Strait the camera is in.
  await expect(page.getByRole('combobox', { name: 'Strait' })).toContainText('Øresund')
  await expect(page.getByRole('progressbar', { name: 'Loading the Øresund close-up' })).toBeHidden(
    LOAD,
  )

  await page.getByRole('button', { name: 'Back to the Overview' }).tap()
  await expect(view).toHaveAttribute('data-view', 'overview', FLIGHT)
})
