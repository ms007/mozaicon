import { expect, type Locator, type Page, test } from '@playwright/test'

import {
  activateRectTool,
  CANVAS_SELECTOR,
  centerOf,
  clickShapeCenter,
  dragBy,
  dragInViewBox,
  drawRect,
  getBox,
  rectGeometry,
  SHAPE_RECT_SELECTOR,
  shiftClickShapeCenter,
  snapToggle,
} from './helpers'

const HANDLE_COUNT = 8 // 4 corners + 4 edges

test.describe('Drag-to-Move gesture', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/')
    await expect(page.locator(CANVAS_SELECTOR)).toBeVisible()
  })

  test('single rect drag moves it, undo restores', async ({ page }) => {
    const canvas = page.locator(CANVAS_SELECTOR)
    const box = await getBox(canvas)

    await drawRect(page, box, 50, 50, 150, 150)
    const rect = canvas.locator(SHAPE_RECT_SELECTOR).first()
    await expect(rect).toBeVisible()

    const xBefore = Number(await rect.getAttribute('x'))
    const yBefore = Number(await rect.getAttribute('y'))

    await dragBy(page, centerOf(await getBox(rect)), 30, 20)

    const xAfter = Number(await rect.getAttribute('x'))
    const yAfter = Number(await rect.getAttribute('y'))

    expect(xAfter).toBeGreaterThan(xBefore)
    expect(yAfter).toBeGreaterThan(yBefore)

    await page.keyboard.press('Control+z')

    const xRestored = Number(await rect.getAttribute('x'))
    const yRestored = Number(await rect.getAttribute('y'))
    expect(xRestored).toBeCloseTo(xBefore, 0)
    expect(yRestored).toBeCloseTo(yBefore, 0)
  })

  test('with snapping on, an off-grid rect lands on the grid when moved', async ({ page }) => {
    const rect = page.locator(CANVAS_SELECTOR).locator(SHAPE_RECT_SELECTOR)
    await page.keyboard.press('Shift+G')
    await expect(snapToggle(page)).toHaveAttribute('aria-pressed', 'false')
    await activateRectTool(page)
    await dragInViewBox(page, [2.3, 2.3], [6.3, 6.3])
    await expect(rect).toHaveCount(1)
    const drawn = await rectGeometry(rect)
    expect(drawn.x).toBeCloseTo(2.3, 1)
    expect(drawn.y).toBeCloseTo(2.3, 1)

    await snapToggle(page).click()
    await expect(snapToggle(page)).toHaveAttribute('aria-pressed', 'true')
    await dragInViewBox(page, [4.3, 4.3], [5.3, 4.3])

    const moved = await rectGeometry(rect)
    expect([moved.x, moved.y]).toEqual([3, 2])
    expect([moved.width, moved.height]).toEqual([drawn.width, drawn.height])
  })

  test('keeps the default cursor during drag', async ({ page }) => {
    const canvas = page.locator(CANVAS_SELECTOR)
    const box = await getBox(canvas)

    await drawRect(page, box, 50, 50, 150, 150)
    const rect = canvas.locator(SHAPE_RECT_SELECTOR).first()
    await expect(rect).toBeVisible()

    const { x: cx, y: cy } = centerOf(await getBox(rect))
    await page.mouse.move(cx, cy)
    await page.mouse.down()
    await page.mouse.move(cx + 30, cy + 20, { steps: 5 })

    // The move gesture intentionally does not flip the cursor (see
    // Artboard.test.tsx "keeps the default cursor during a move").
    await expect(canvas).not.toHaveCSS('cursor', 'move')

    await page.mouse.up()

    await expect(canvas).not.toHaveCSS('cursor', 'move')
  })

  test('selection bbox and resize handles stay visible during drag', async ({ page }) => {
    const canvas = page.locator(CANVAS_SELECTOR)
    const box = await getBox(canvas)

    await drawRect(page, box, 50, 50, 100, 100)
    await drawRect(page, box, 200, 200, 250, 250)

    const rects = canvas.locator(SHAPE_RECT_SELECTOR)
    await expect(rects).toHaveCount(2)

    const rect1 = rects.nth(0)
    const rect2 = rects.nth(1)

    await clickShapeCenter(page, rect1)
    await shiftClickShapeCenter(page, rect2)

    const overlay = canvas.locator('[data-testid="selection-overlay"]')
    const handles = canvas.locator('[data-testid="resize-handles"]')
    const handleDots = handles.locator('[data-handle]')
    await expect(overlay).toBeVisible()
    await expect(handles).toBeVisible()
    expect(await handleDots.count()).toBe(HANDLE_COUNT)

    const start = centerOf(await getBox(rect1))
    await page.mouse.move(start.x, start.y)
    await page.mouse.down()
    await page.mouse.move(start.x + 40, start.y + 30, { steps: 5 })

    await expect(overlay).toBeVisible()
    await expect(handles).toBeVisible()
    expect(await handleDots.count()).toBe(HANDLE_COUNT)

    await page.mouse.up()

    await expect(overlay).toBeVisible()
    await expect(handles).toBeVisible()
  })

  test('multi-select drag moves both rects, undo restores both', async ({ page }) => {
    const canvas = page.locator(CANVAS_SELECTOR)
    const box = await getBox(canvas)

    await drawRect(page, box, 50, 50, 100, 100)
    await drawRect(page, box, 200, 200, 250, 250)

    const rects = canvas.locator(SHAPE_RECT_SELECTOR)
    await expect(rects).toHaveCount(2)

    const rect1 = rects.nth(0)
    const rect2 = rects.nth(1)

    await clickShapeCenter(page, rect1)
    await shiftClickShapeCenter(page, rect2)

    const x1Before = Number(await rect1.getAttribute('x'))
    const y1Before = Number(await rect1.getAttribute('y'))
    const x2Before = Number(await rect2.getAttribute('x'))
    const y2Before = Number(await rect2.getAttribute('y'))

    await dragBy(page, centerOf(await getBox(rect1)), 40, 30)

    const x1After = Number(await rect1.getAttribute('x'))
    const y1After = Number(await rect1.getAttribute('y'))
    const x2After = Number(await rect2.getAttribute('x'))
    const y2After = Number(await rect2.getAttribute('y'))

    expect(x1After).toBeGreaterThan(x1Before)
    expect(y1After).toBeGreaterThan(y1Before)
    expect(x2After).toBeGreaterThan(x2Before)
    expect(y2After).toBeGreaterThan(y2Before)

    await page.keyboard.press('Control+z')

    const x1Restored = Number(await rect1.getAttribute('x'))
    const y1Restored = Number(await rect1.getAttribute('y'))
    const x2Restored = Number(await rect2.getAttribute('x'))
    const y2Restored = Number(await rect2.getAttribute('y'))

    expect(x1Restored).toBeCloseTo(x1Before, 0)
    expect(y1Restored).toBeCloseTo(y1Before, 0)
    expect(x2Restored).toBeCloseTo(x2Before, 0)
    expect(y2Restored).toBeCloseTo(y2Before, 0)
  })

  test.describe('select-and-move on an unselected shape', () => {
    async function drawTwoRects(page: Page) {
      const canvas = page.locator(CANVAS_SELECTOR)
      const box = await getBox(canvas)
      await drawRect(page, box, 50, 50, 150, 150)
      await drawRect(page, box, 200, 200, 250, 250)
      const rects = canvas.locator(SHAPE_RECT_SELECTOR)
      await expect(rects).toHaveCount(2)
      // Panel top = front = last drawn, so row 0 is the second rect.
      const rows = page.locator('[data-slot="layer-item"]')
      return {
        first: rects.nth(0),
        second: rects.nth(1),
        firstRow: rows.nth(1),
        secondRow: rows.nth(0),
      }
    }

    async function position(rect: Locator) {
      return { x: Number(await rect.getAttribute('x')), y: Number(await rect.getAttribute('y')) }
    }

    test('drag is one undo step restoring position and previous selection', async ({ page }) => {
      const { first, firstRow, secondRow } = await drawTwoRects(page)
      await expect(secondRow).toHaveAttribute('data-selected', 'true')
      const before = await position(first)

      await dragBy(page, centerOf(await getBox(first)), 30, 20)

      const after = await position(first)
      expect(after.x).toBeGreaterThan(before.x)
      expect(after.y).toBeGreaterThan(before.y)
      await expect(firstRow).toHaveAttribute('data-selected', 'true')
      await expect(secondRow).toHaveAttribute('data-selected', 'false')

      await page.keyboard.press('Control+z')

      const restored = await position(first)
      expect(restored.x).toBeCloseTo(before.x, 0)
      expect(restored.y).toBeCloseTo(before.y, 0)
      await expect(firstRow).toHaveAttribute('data-selected', 'false')
      await expect(secondRow).toHaveAttribute('data-selected', 'true')
    })

    test('Shift+drag is one undo step restoring positions and previous selection', async ({
      page,
    }) => {
      const { first, second, firstRow, secondRow } = await drawTwoRects(page)
      const firstBefore = await position(first)
      const secondBefore = await position(second)

      await page.keyboard.down('Shift')
      await dragBy(page, centerOf(await getBox(first)), 30, 10)
      await page.keyboard.up('Shift')

      expect((await position(first)).x).toBeGreaterThan(firstBefore.x)
      expect((await position(second)).x).toBeGreaterThan(secondBefore.x)
      await expect(firstRow).toHaveAttribute('data-selected', 'true')
      await expect(secondRow).toHaveAttribute('data-selected', 'true')

      await page.keyboard.press('Control+z')

      expect((await position(first)).x).toBeCloseTo(firstBefore.x, 0)
      expect((await position(second)).x).toBeCloseTo(secondBefore.x, 0)
      await expect(firstRow).toHaveAttribute('data-selected', 'false')
      await expect(secondRow).toHaveAttribute('data-selected', 'true')
    })

    test('a click without drag stays a selection step', async ({ page }) => {
      const { first, firstRow, secondRow } = await drawTwoRects(page)
      const before = await position(first)

      await clickShapeCenter(page, first)

      await expect(firstRow).toHaveAttribute('data-selected', 'true')
      await expect(secondRow).toHaveAttribute('data-selected', 'false')
      expect(await position(first)).toEqual(before)

      await page.keyboard.press('Control+z')

      await expect(firstRow).toHaveAttribute('data-selected', 'false')
      await expect(secondRow).toHaveAttribute('data-selected', 'true')
    })

    test('Escape during the drag keeps the shape selected, position unchanged', async ({
      page,
    }) => {
      const { first, firstRow, secondRow } = await drawTwoRects(page)
      const before = await position(first)

      const start = centerOf(await getBox(first))
      await page.mouse.move(start.x, start.y)
      await page.mouse.down()
      await page.mouse.move(start.x + 30, start.y + 20, { steps: 5 })
      await expect(firstRow).toHaveAttribute('data-selected', 'true')
      await page.keyboard.press('Escape')
      await page.mouse.up()

      expect(await position(first)).toEqual(before)
      await expect(firstRow).toHaveAttribute('data-selected', 'true')

      await page.keyboard.press('Control+z')

      await expect(firstRow).toHaveAttribute('data-selected', 'false')
      await expect(secondRow).toHaveAttribute('data-selected', 'true')
    })
  })
})
