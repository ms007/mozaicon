import { expect, type Page, test } from '@playwright/test'

import {
  activateRectTool,
  button,
  CANVAS_SELECTOR,
  drawRect,
  getBox,
  SHAPE_RECT_SELECTOR,
  tool,
} from './helpers'

const picker = (page: Page, name = 'Fill color') => page.getByRole('dialog', { name })
const hexField = (page: Page) => page.getByRole('textbox', { name: 'Hex color' })
const island = (page: Page) => page.getByRole('complementary', { name: 'Properties' })
const shape = (page: Page) => page.locator(CANVAS_SELECTOR).locator(SHAPE_RECT_SELECTOR)

// The panel grows while it opens, so its box counts once it has stopped.
async function settledBox(page: Page, name?: string) {
  await expect.poll(async () => (await getBox(picker(page, name))).width).toBe(288)
  return getBox(picker(page, name))
}

test.describe('Color Picker', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/')
    await drawRect(page, await getBox(page.locator(CANVAS_SELECTOR)), 100, 100, 300, 250)
    await expect(shape(page)).toHaveCount(1)
  })

  test('opens beside the island', async ({ page }) => {
    for (const name of ['Fill color', 'Stroke color']) {
      if (name === 'Stroke color' && (await button(page, name).count()) === 0)
        await button(page, 'Add stroke').click()
      await button(page, name).click()
      const box = await settledBox(page, name)
      const edge = (await getBox(island(page))).x
      expect(box.x + box.width).toBeLessThan(edge)
      expect(box.x + box.width).toBeGreaterThan(edge - 16)
      await page.keyboard.press('Escape')
      await expect(picker(page, name)).toHaveCount(0)
    }
  })

  for (const height of [420, 240]) {
    test(`stays inside a window ${String(height)}px high`, async ({ page }) => {
      await page.setViewportSize({ width: 1280, height })
      await button(page, 'Fill color').click()
      const box = await settledBox(page)
      expect(box.y).toBeGreaterThanOrEqual(8)
      expect(box.y + box.height).toBeLessThanOrEqual(height - 8)
    })
  }

  test('Escape discards the text, then reverts and keeps the tool and the selection', async ({
    page,
  }) => {
    const before = await shape(page).getAttribute('fill')
    await activateRectTool(page)
    await expect(tool(page, 'Rectangle')).toBeChecked()
    await button(page, 'Fill color').click()
    await hexField(page).fill('ff5500')
    await hexField(page).press('Enter')
    await expect(shape(page)).toHaveAttribute('fill', '#ff5500')
    await hexField(page).fill('12')

    await page.keyboard.press('Escape')
    await expect(hexField(page)).toHaveValue('ff5500')
    await expect(picker(page)).toBeVisible()

    await page.keyboard.press('Escape')
    await expect(picker(page)).toHaveCount(0)
    await expect(button(page, 'Fill color')).toBeFocused()
    await expect(shape(page)).toHaveAttribute('fill', before ?? '')
    await expect(tool(page, 'Rectangle')).toBeChecked()
    await expect(button(page, 'Remove fill')).toBeVisible()
  })

  test('Escape while dragging in the picker reverts, and moving on changes nothing', async ({
    page,
  }) => {
    const before = await shape(page).getAttribute('fill')
    await button(page, 'Fill color').click()
    await settledBox(page)
    const pad = await getBox(page.getByRole('slider', { name: 'Color', exact: true }))
    await page.mouse.move(pad.x + 100, pad.y + 50)
    await page.mouse.down()
    await expect(shape(page)).not.toHaveAttribute('fill', before ?? '')

    await page.keyboard.press('Escape')
    for (let step = 1; step <= 5; step++) await page.mouse.move(pad.x + 100 + step * 10, pad.y + 60)
    await page.mouse.up()

    await expect(picker(page)).toHaveCount(0)
    await expect(shape(page)).toHaveAttribute('fill', before ?? '')
  })

  test.describe('with reduced motion', () => {
    test.use({ contextOptions: { reducedMotion: 'reduce' } })

    test('opens and closes at once', async ({ page }) => {
      const twoFrames = () =>
        page.evaluate(
          'new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))',
        )
      await button(page, 'Fill color').click()
      await twoFrames()
      expect((await getBox(picker(page))).width).toBe(288)
      await page.keyboard.press('Escape')
      await twoFrames()
      expect(await page.locator('[data-slot="popover"]').count()).toBe(0)
    })
  })

  test('a press on the canvas commits the typed colour as one step', async ({ page }) => {
    const before = await shape(page).getAttribute('fill')
    const canvas = await getBox(page.locator(CANVAS_SELECTOR))
    await button(page, 'Fill color').click()
    await page.getByRole('textbox', { name: 'Fill color hex' }).fill('ff5500')

    await page.mouse.click(canvas.x + 50, canvas.y + 400)
    await expect(picker(page)).toHaveCount(0)
    await expect(shape(page)).toHaveAttribute('fill', '#ff5500')
    await expect(button(page, 'Remove fill')).toHaveCount(0)

    // The first undo brings the selection back, the second the colour.
    await page.keyboard.press('Control+z')
    await expect(button(page, 'Remove fill')).toBeVisible()
    await expect(shape(page)).toHaveAttribute('fill', '#ff5500')
    await page.keyboard.press('Control+z')
    await expect(shape(page)).toHaveAttribute('fill', before ?? '')
  })

  for (const theme of ['Light', 'Dark']) {
    test(`has an opaque surface in the theme ${theme}`, async ({ page }) => {
      await page.getByRole('radio', { name: theme, exact: true }).click()
      await button(page, 'Fill color').click()
      await settledBox(page)
      const surface = theme === 'Light' ? 'oklch(1 0 0)' : 'oklch(0.179 0.004 286)'
      await expect(picker(page)).toHaveCSS('background-color', surface)
    })
  }
})
