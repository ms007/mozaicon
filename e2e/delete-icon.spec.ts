import { expect, type Page, test } from '@playwright/test'

import { CANVAS_SELECTOR, drawRect, getBox, SHAPE_RECT_SELECTOR } from './helpers'

function iconList(page: Page) {
  return page.getByRole('listbox', { name: 'Icon list' })
}

async function openDeleteConfirmation(page: Page, name: string) {
  const row = iconList(page).getByRole('option', { name })
  await row.hover()
  await row.getByRole('button', { name: 'Delete icon' }).click()
  const dialog = page.getByRole('alertdialog')
  await expect(dialog).toBeVisible()
  return dialog
}

test.describe('Delete icon confirmation', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/')
    await expect(page.locator(CANVAS_SELECTOR)).toBeVisible()
    await page.getByRole('button', { name: 'Add icon' }).click()
    await expect(iconList(page).getByRole('option')).toHaveCount(2)
  })

  test('names the icon, focuses Cancel, and Cancel keeps the icon', async ({ page }) => {
    const dialog = await openDeleteConfirmation(page, 'Icon 1')

    await expect(dialog.getByRole('heading')).toHaveText('Delete “Icon 1”?')
    await expect(dialog).toContainText('cannot be undone')
    await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused()

    await dialog.getByRole('button', { name: 'Cancel' }).click()

    await expect(dialog).toBeHidden()
    await expect(iconList(page).getByRole('option')).toHaveCount(2)
  })

  test('Enter by reflex does not delete', async ({ page }) => {
    const dialog = await openDeleteConfirmation(page, 'Icon 1')

    await page.keyboard.press('Enter')

    await expect(dialog).toBeHidden()
    await expect(iconList(page).getByRole('option')).toHaveCount(2)
  })

  test('Delete removes the icon and the last icon cannot be deleted', async ({ page }) => {
    const dialog = await openDeleteConfirmation(page, 'Icon 1')

    await dialog.getByRole('button', { name: 'Delete' }).click()

    await expect(dialog).toBeHidden()
    const options = iconList(page).getByRole('option')
    await expect(options).toHaveCount(1)
    await expect(options.first()).toContainText('Icon 2')
    await options.first().hover()
    await expect(options.first().getByRole('button', { name: 'Delete icon' })).toHaveCount(0)
  })

  test('Escape closes only the dialog and keeps the canvas selection', async ({ page }) => {
    const canvas = page.locator(CANVAS_SELECTOR)
    const box = await getBox(canvas)
    const overlay = canvas.locator('[data-testid="selection-overlay"]')

    await drawRect(page, box, 50, 50, 150, 150)
    await expect(canvas.locator(SHAPE_RECT_SELECTOR)).toHaveCount(1)
    await page.mouse.click(box.x + 100, box.y + 100)
    await expect(overlay).toHaveCount(1)

    const dialog = await openDeleteConfirmation(page, 'Icon 1')
    await page.keyboard.press('Escape')

    await expect(dialog).toBeHidden()
    await expect(iconList(page).getByRole('option')).toHaveCount(2)
    await expect(overlay).toHaveCount(1)
  })

  test('an outside click does not dismiss it', async ({ page }) => {
    const dialog = await openDeleteConfirmation(page, 'Icon 1')

    await page.mouse.click(5, 5)
    await expect(dialog).toBeVisible()

    await dialog.getByRole('button', { name: 'Cancel' }).click()
    await expect(dialog).toBeHidden()
    await expect(iconList(page).getByRole('option')).toHaveCount(2)
  })
})
