import { expect, test } from '@playwright/test'

// Fed by the local worker replaying the Capture (playwright.config.ts), which names TRANS FJELL
// (MMSI 248886000) in its first ShipStaticData message.
const ARRIVE = { timeout: 30_000 }

test('finds a Vessel by name, picks it like a click, and says so when nothing matches', async ({
  page,
}) => {
  await page.goto('/')
  const box = page.getByRole('combobox', { name: 'Find a Vessel' })

  await box.fill('zzzz')
  await expect(page.getByText('No Vessel by that name right now')).toBeVisible()

  await box.fill('trans fj')
  const result = page.getByRole('option', { name: /TRANS FJELL/ })
  await expect(result).toBeVisible(ARRIVE)
  await box.press('ArrowDown')
  await box.press('Enter')
  await expect(page.locator('[data-picked]')).toHaveAttribute('data-picked', '248886000')
  await expect(page.getByRole('heading', { name: /TRANS FJELL/ })).toBeVisible()
})

test('finds a Vessel by the start of its MMSI', async ({ page }) => {
  await page.goto('/')
  const box = page.getByRole('combobox', { name: 'Find a Vessel' })
  await box.fill('24888')
  await page.getByRole('option', { name: /248886000/ }).click(ARRIVE)
  await expect(page.locator('[data-picked]')).toHaveAttribute('data-picked', '248886000')
})
