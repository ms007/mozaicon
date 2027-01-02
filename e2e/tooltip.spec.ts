import { expect, type Page, test } from '@playwright/test'

import {
  button,
  CANVAS_SELECTOR,
  designGridToggle,
  drawRect,
  getBox,
  snapToggle,
  tool,
} from './helpers'

const tooltip = (page: Page, text?: string) => page.getByRole('tooltip').filter({ hasText: text })
const shapeX = (page: Page) => page.getByTestId('selection-overlay').getAttribute('x')

test.describe('Tooltips', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/')
    await expect(page.locator(CANVAS_SELECTOR)).toBeVisible()
  })

  test('the tooltips of the bars open away from the window edge', async ({ page }) => {
    await tool(page, 'Rectangle').hover()
    const toolTip = await getBox(tooltip(page, 'Rectangle'))
    expect(toolTip.y + toolTip.height).toBeLessThan((await getBox(tool(page, 'Rectangle'))).y)

    await page.mouse.move(640, 360, { steps: 5 })
    await expect(tooltip(page)).toHaveCount(0)

    const snap = snapToggle(page)
    await snap.hover()
    const snapBox = await getBox(snap)
    const snapTip = await getBox(tooltip(page, 'Snap to pixel grid'))
    expect(snapTip.y).toBeGreaterThan(snapBox.y + snapBox.height)
  })

  test('a neighbouring tool shows its tooltip without a new delay', async ({ page }) => {
    const rect = await getBox(tool(page, 'Rectangle'))
    await tool(page, 'Select').hover()
    await expect(tooltip(page, 'Select')).toBeVisible()

    // A delay would run on timers, and these stand still.
    await page.clock.install()
    await page.clock.pauseAt(new Date(Date.now() + 60_000))
    await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2, { steps: 5 })

    // Positioning waits for a frame too, so the tooltip is in the page but still hidden.
    await expect(
      page.getByRole('tooltip', { includeHidden: true }).filter({ hasText: 'Rectangle' }),
    ).toHaveCount(1)
  })

  test('a tooltip stays inside a narrow window', async ({ page }) => {
    await page.setViewportSize({ width: 220, height: 400 })
    await page.keyboard.press('Shift')
    await snapToggle(page).focus()

    await expect(tooltip(page, 'Snap to pixel grid')).toBeVisible()
    const box = await getBox(tooltip(page, 'Snap to pixel grid'))
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(220)
  })

  test('Escape closes a tooltip and still cancels the gesture or clears the selection', async ({
    page,
  }) => {
    await drawRect(page, await getBox(page.locator(CANVAS_SELECTOR)), 100, 100, 300, 250)
    const selected = button(page, 'Remove fill')
    await expect(selected).toBeVisible()
    const before = await shapeX(page)
    await page.keyboard.press('Shift')

    await snapToggle(page).focus()
    await expect(tooltip(page)).toBeVisible()
    await page.keyboard.down('ArrowRight')
    await expect.poll(() => shapeX(page)).not.toBe(before)
    await expect(tooltip(page)).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(tooltip(page)).toHaveCount(0)
    await expect.poll(() => shapeX(page)).toBe(before)
    await expect(selected).toBeVisible()
    await page.keyboard.up('ArrowRight')

    await designGridToggle(page).focus()
    await expect(tooltip(page)).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(tooltip(page)).toHaveCount(0)
    await expect(selected).toHaveCount(0)
  })

  test('Escape closes a tooltip, then an open color picker, and keeps the selection', async ({
    page,
  }) => {
    await drawRect(page, await getBox(page.locator(CANVAS_SELECTOR)), 100, 100, 300, 250)
    await button(page, 'Fill color').click()
    const close = button(page, 'Close color picker')
    await expect(close).toBeVisible()
    await snapToggle(page).hover()
    await expect(tooltip(page)).toBeVisible()

    await page.keyboard.press('Escape')

    await expect(tooltip(page)).toHaveCount(0)
    await expect(close).toBeVisible()

    await page.keyboard.press('Escape')

    await expect(close).toHaveCount(0)
    await expect(button(page, 'Remove fill')).toBeVisible()
  })
})
