import fs from 'node:fs'

import { expect, test } from '@playwright/test'

import { CANVAS_SELECTOR, drawRect, getBox, SHAPE_RECT_SELECTOR } from './helpers'

test.describe('Step Run in the width field', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/')
    await expect(page.locator(CANVAS_SELECTOR)).toBeVisible()
  })

  test('a held ArrowUp writes the document, exports the current width and undoes in one step', async ({
    page,
  }) => {
    const canvas = page.locator(CANVAS_SELECTOR)
    const box = await getBox(canvas)
    await drawRect(page, box, 50, 50, 150, 150)
    const rect = canvas.locator(SHAPE_RECT_SELECTOR).first()
    await expect(rect).toBeVisible()

    const widthField = page.getByRole('textbox', { name: 'W' })
    await widthField.click()
    const before = Number(await widthField.inputValue())

    await page.keyboard.down('ArrowUp')
    await page.keyboard.down('ArrowUp')
    await page.keyboard.down('ArrowUp')
    const held = before + 3

    expect(Number(await widthField.inputValue())).toBeCloseTo(held, 5)
    expect(Number(await rect.getAttribute('width'))).toBeCloseTo(held, 5)

    const downloadPromise = page.waitForEvent('download')
    await page.keyboard.press('ControlOrMeta+Shift+E')
    const download = await downloadPromise
    const filePath = await download.path()
    const content = fs.readFileSync(filePath, 'utf-8')
    const exportedWidth = /<rect[^>]*\swidth="([^"]+)"/.exec(content)?.[1]
    expect(Number(exportedWidth)).toBeCloseTo(held, 2)

    await page.keyboard.up('ArrowUp')
    await widthField.blur()
    await page.keyboard.press('ControlOrMeta+z')

    expect(Number(await widthField.inputValue())).toBeCloseTo(before, 5)
    expect(Number(await rect.getAttribute('width'))).toBeCloseTo(before, 5)
  })
})
