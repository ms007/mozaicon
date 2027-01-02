import { expect, test } from '@playwright/test'

import { CANVAS_SELECTOR, drawRect, getBox, SHAPE_RECT_SELECTOR } from './helpers'

test.describe('Alert dialog', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/')
    const canvas = page.locator(CANVAS_SELECTOR)
    await page.getByRole('button', { name: 'Add icon' }).click()
    await drawRect(page, await getBox(canvas), 50, 50, 150, 150)
    await expect(canvas.locator(SHAPE_RECT_SELECTOR)).toHaveCount(1)
    const row = page.getByRole('option', { name: 'Icon 1' })
    await row.hover()
    await row.getByRole('button', { name: 'Delete icon' }).click()
    await expect(page.getByRole('button', { name: 'Cancel' })).toBeFocused()
  })

  test('keeps keys from the canvas after a press on the backdrop', async ({ page }) => {
    const shapes = page.locator(CANVAS_SELECTOR).locator(SHAPE_RECT_SELECTOR)
    const dialog = await getBox(page.getByRole('alertdialog'))
    const presses = [
      { x: 5, y: 5 },
      // Outside the rounded corner, but inside the box of the dialog.
      { x: dialog.x + 2, y: dialog.y + 2 },
    ]
    for (const { x, y } of presses) {
      await page.mouse.click(x, y)
      await page.keyboard.press('Delete')

      await expect(page.getByRole('button', { name: 'Cancel' })).toBeFocused()
      await expect(shapes).toHaveCount(1)
    }
  })

  test('keeps Tab inside and returns the focus on Escape', async ({ page }) => {
    const dialog = page.getByRole('alertdialog')
    await page.keyboard.press('Tab')
    await expect(dialog.getByRole('button', { name: 'Delete' })).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused()

    await page.keyboard.press('Escape')

    await expect(dialog).toHaveCount(0)
    const row = page.getByRole('option', { name: 'Icon 1' })
    await expect(row.getByRole('button', { name: 'Delete icon' })).toBeFocused()
  })
})
