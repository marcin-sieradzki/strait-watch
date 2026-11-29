import { expect, test } from '@playwright/test'

// Fed by the local worker replaying the Capture (playwright.config.ts). CGAS MARGRETHE (MMSI
// 249810000) is named and in view about 15 s into the replay; worker/src/capture-journeys.test.ts
// checks that, so a re-recorded Capture that loses it fails `npm run check`, not these journeys.
const ARRIVE = { timeout: 30_000 }

test('finds a Vessel by name, picks it like a click, and says so when nothing matches', async ({
  page,
}) => {
  await page.goto('/')
  const box = page.getByRole('combobox', { name: 'Find a Vessel' })

  await box.fill('zzzz')
  await expect(page.getByText('No Vessel by that name right now')).toBeVisible()

  await box.fill('margreth')
  const result = page.getByRole('option', { name: /CGAS MARGRETHE/ })
  await expect(result).toBeVisible(ARRIVE)
  await box.press('ArrowDown')
  await box.press('Enter')
  await expect(page.locator('[data-picked]')).toHaveAttribute('data-picked', '249810000')
  await expect(page.getByRole('heading', { name: /CGAS MARGRETHE/ })).toBeVisible()
})

test('finds a Vessel by the start of its MMSI', async ({ page }) => {
  await page.goto('/')
  const box = page.getByRole('combobox', { name: 'Find a Vessel' })
  await box.fill('24981')
  await page.getByRole('option', { name: /249810000/ }).click(ARRIVE)
  await expect(page.locator('[data-picked]')).toHaveAttribute('data-picked', '249810000')
})
