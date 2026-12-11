import { expect, type Locator, type Page, test } from '@playwright/test'

import { CANVAS_SELECTOR, drawRect, getBox, SHAPE_RECT_SELECTOR } from './helpers'

// One pass through the Canvas Input Dispatcher with a real pointer: draw, move,
// resize, Escape and undo, every gesture on the dispatcher path (spec #274).

type Geometry = { x: number; y: number; width: number; height: number }

async function geometryOf(rect: Locator): Promise<Geometry> {
  const read = async (name: string) => Number(await rect.getAttribute(name))
  return {
    x: await read('x'),
    y: await read('y'),
    width: await read('width'),
    height: await read('height'),
  }
}

async function handleCenter(canvas: Locator, position: string) {
  const handle = canvas.locator(`[data-handle-hit="${position}"]`)
  await expect(handle).toBeVisible()
  const box = await getBox(handle)
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

function artboardOf(page: Page) {
  return page.locator(CANVAS_SELECTOR).locator('xpath=..')
}

test.describe('Canvas input: draw, move, resize, Escape, undo', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/')
    await expect(page.locator(CANVAS_SELECTOR)).toBeVisible()
  })

  test('each gesture commits one undo step, Escape cancels mid-drag', async ({ page }) => {
    const canvas = page.locator(CANVAS_SELECTOR)
    const box = await getBox(canvas)
    const rect = canvas.locator(SHAPE_RECT_SELECTOR)

    await drawRect(page, box, 100, 100, 200, 200)
    await expect(rect).toHaveCount(1)
    await expect(canvas.locator('[data-testid="selection-overlay"]')).toBeVisible()
    const drawn = await geometryOf(rect)

    await page.mouse.move(box.x + 150, box.y + 150)
    await page.mouse.down()
    await page.mouse.move(box.x + 210, box.y + 190, { steps: 5 })
    await page.mouse.up()
    const moved = await geometryOf(rect)
    expect(moved.x).toBeGreaterThan(drawn.x)
    expect(moved.y).toBeGreaterThan(drawn.y)
    expect(moved.width).toBe(drawn.width)

    const se = await handleCenter(canvas, 'se')
    await page.mouse.move(se.x, se.y)
    await page.mouse.down()
    await page.mouse.move(se.x + 60, se.y + 40, { steps: 5 })
    await expect(artboardOf(page)).toHaveCSS('cursor', 'nwse-resize')
    await page.mouse.up()
    const resized = await geometryOf(rect)
    expect(resized.width).toBeGreaterThan(moved.width)
    expect(resized.height).toBeGreaterThan(moved.height)
    expect(resized.x).toBe(moved.x)

    const e = await handleCenter(canvas, 'e')
    await page.mouse.move(e.x, e.y)
    await page.mouse.down()
    await page.mouse.move(e.x + 80, e.y, { steps: 5 })
    await page.keyboard.press('Escape')
    await page.mouse.move(e.x + 120, e.y, { steps: 3 })
    await page.mouse.up()
    expect(await geometryOf(rect)).toEqual(resized)
    await expect(canvas.locator('[data-testid="selection-overlay"]')).toBeVisible()

    const center = await getBox(rect)
    await page.mouse.move(center.x + center.width / 2, center.y + center.height / 2)
    await page.mouse.down()
    await page.mouse.move(center.x + center.width / 2 + 50, center.y + center.height / 2, {
      steps: 5,
    })
    await page.keyboard.press('Escape')
    await page.mouse.up()
    expect(await geometryOf(rect)).toEqual(resized)

    await page.keyboard.press('Control+z')
    expect(await geometryOf(rect)).toEqual(moved)

    await page.keyboard.press('Control+z')
    expect(await geometryOf(rect)).toEqual(drawn)
  })

  test('a handle press released below the resize threshold changes nothing', async ({ page }) => {
    const canvas = page.locator(CANVAS_SELECTOR)
    const box = await getBox(canvas)
    const rect = canvas.locator(SHAPE_RECT_SELECTOR)

    await drawRect(page, box, 100, 100, 200, 200)
    const drawn = await geometryOf(rect)

    const se = await handleCenter(canvas, 'se')
    await page.mouse.move(se.x, se.y)
    await page.mouse.down()
    await page.mouse.move(se.x + 2, se.y + 2)
    await page.mouse.up()

    expect(await geometryOf(rect)).toEqual(drawn)
  })
})
