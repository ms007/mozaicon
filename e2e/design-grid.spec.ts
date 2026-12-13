import fs from 'node:fs'

import { expect, type Page, test } from '@playwright/test'

import { CANVAS_SELECTOR, designGridToggle, drawRect, getBox } from './helpers'

async function exportFile(page: Page, label: string) {
  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: `Export ${label}`, exact: true }).click()
  const download = await downloadPromise
  return fs.readFileSync(await download.path())
}

test.describe('Design Grid', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/')
    await expect(page.locator(CANVAS_SELECTOR)).toBeVisible()
  })

  for (const label of ['SVG', 'TSX', '1x']) {
    test(`leaves the ${label} export unchanged while it is shown`, async ({ page }) => {
      const box = await getBox(page.locator(CANVAS_SELECTOR))
      await drawRect(page, box, 100, 100, 300, 250)
      const before = await exportFile(page, label)

      await designGridToggle(page).click()
      await expect(page.getByTestId('design-grid')).toBeVisible()
      const after = await exportFile(page, label)

      expect(before.length).toBeGreaterThan(0)
      expect(after.equals(before)).toBe(true)
    })
  }
})
