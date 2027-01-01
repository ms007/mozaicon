import { expect, type Locator, type Page, test } from '@playwright/test'

import { CANVAS_SELECTOR, drawRect, getBox, SHAPE_RECT_SELECTOR } from './helpers'

const left = (page: Page) => page.getByRole('complementary', { name: 'Left panel' })
const right = (page: Page) => page.getByRole('complementary', { name: 'Properties' })
const section = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const toolbar = (page: Page) => page.getByRole('group', { name: 'Drawing tools' })
const settings = (page: Page) => page.getByRole('toolbar', { name: 'Canvas settings' })
const artboard = (page: Page) => page.locator(`div:has(> ${CANVAS_SELECTOR})`)

const width = async (locator: Locator) => Math.round((await getBox(locator)).width)
const expectWidth = (locator: Locator, expected: number) =>
  expect.poll(() => width(locator)).toBe(expected)

function overlap(a: Awaited<ReturnType<typeof getBox>>, b: Awaited<ReturnType<typeof getBox>>) {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
}

test.describe('Islands', () => {
  test.use({ viewport: { width: 1280, height: 720 } })

  test.beforeEach(async ({ page }) => {
    await page.goto('/')
    await expect(left(page)).toBeVisible()
  })

  test('the period key toggles both islands, but not from a text field', async ({ page }) => {
    await drawRect(page, await getBox(page.locator(CANVAS_SELECTOR)), 100, 100, 300, 250)
    await expectWidth(left(page), 248)

    await page.keyboard.press('.')
    await expectWidth(left(page), 44)
    await expectWidth(right(page), 44)

    await page.keyboard.press('.')
    await expectWidth(left(page), 248)
    await expectWidth(right(page), 248)

    await page.getByRole('textbox', { name: 'X', exact: true }).focus()
    await page.keyboard.press('.')
    await expect(section(page, 'Position')).toHaveAttribute('aria-expanded', 'true')
  })

  test('an interrupted animation ends in the last state', async ({ page }) => {
    for (let i = 0; i < 5; i++) {
      await page.keyboard.press('.')
      await page.waitForTimeout(60)
    }
    await expectWidth(left(page), 44)
    await expectWidth(right(page), 44)
    await expect(page.getByRole('listbox', { name: 'Icon list' })).toHaveCount(0)

    await page.keyboard.press('.')
    await page.waitForTimeout(60)
    await section(page, 'Layout').click()
    await section(page, 'Layout').click()
    await expectWidth(right(page), 248)
    await expect(page.getByRole('textbox', { name: 'W', exact: true })).toBeVisible()
  })

  test('the artboard and both bars stay where they are, clear of each other', async ({ page }) => {
    await drawRect(page, await getBox(page.locator(CANVAS_SELECTOR)), 100, 100, 300, 250)
    const fixed = [artboard(page), toolbar(page), settings(page)]
    const before = await Promise.all(fixed.map(getBox))

    for (const box of before) expect(box.x + box.width / 2).toBe(640)
    for (const bar of before.slice(1)) {
      for (const other of [before[0], await getBox(left(page)), await getBox(right(page))]) {
        expect(overlap(bar, other)).toBe(false)
      }
    }

    await page.getByRole('button', { name: 'Shrink Project panel' }).click()
    await expectWidth(left(page), 44)
    expect(await Promise.all(fixed.map(getBox))).toEqual(before)

    await page.keyboard.press('.')
    await expectWidth(right(page), 44)
    expect(await Promise.all(fixed.map(getBox))).toEqual(before)
  })

  test('a strip icon opens its island and section', async ({ page }) => {
    await section(page, 'Layout').click()
    await page.keyboard.press('.')
    await expectWidth(right(page), 44)

    await section(page, 'Layout').click()
    await expectWidth(right(page), 248)
    await expectWidth(left(page), 44)
    await expect(section(page, 'Layout')).toHaveAttribute('aria-expanded', 'true')
  })

  test('the strip shows Corners, Fill and Stroke only with a selection', async ({ page }) => {
    await page.keyboard.press('.')
    await expectWidth(right(page), 44)
    for (const name of ['Corners', 'Fill', 'Stroke'])
      await expect(section(page, name)).toHaveCount(0)

    await drawRect(page, await getBox(page.locator(CANVAS_SELECTOR)), 100, 100, 300, 250)
    await expect(page.locator(CANVAS_SELECTOR).locator(SHAPE_RECT_SELECTOR)).toHaveCount(1)
    for (const name of ['Corners', 'Fill', 'Stroke'])
      await expect(section(page, name)).toBeVisible()
  })

  test('folded sections and strips survive a reload without animating', async ({ page }) => {
    await section(page, 'Layout').click()
    await page.getByRole('button', { name: 'Shrink Project panel' }).click()
    await expectWidth(left(page), 44)

    await page.reload()
    await expect(left(page)).toBeVisible()
    expect(await width(left(page))).toBe(44)
    await expect(section(page, 'Layout')).toHaveAttribute('aria-expanded', 'false')
    await expect(section(page, 'Position')).toHaveAttribute('aria-expanded', 'true')
  })

  test('shrinking keeps the focus in the section and closes its color picker', async ({ page }) => {
    await drawRect(page, await getBox(page.locator(CANVAS_SELECTOR)), 100, 100, 300, 250)

    await page.getByRole('button', { name: 'Remove fill' }).focus()
    await page.keyboard.press('.')
    await expect(section(page, 'Fill')).toBeFocused()
    await page.keyboard.press('.')
    await expectWidth(right(page), 248)

    await page.getByRole('button', { name: 'Fill color', exact: true }).click()
    const close = page.getByRole('button', { name: 'Close color picker' })
    await close.focus()
    await page.keyboard.press('.')
    await expect(close).toHaveCount(0)
    await expect(section(page, 'Fill')).toBeFocused()
  })

  test('tooltips of the bars open away from the window edge', async ({ page }) => {
    const rect = page.getByRole('radio', { name: 'Rectangle' })
    await rect.hover()
    const tip = page.locator('[data-slot="tooltip-content"]')
    await expect(tip).toHaveAttribute('data-side', 'top')

    await page.mouse.move(640, 360, { steps: 5 })
    await expect(tip).toHaveCount(0)
    await page.getByRole('button', { name: 'Snap to pixel grid' }).hover()
    await expect(tip.filter({ hasText: 'Snap to pixel grid' })).toHaveAttribute(
      'data-side',
      'bottom',
    )
  })

  test('an island taller than the window scrolls', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 300 })
    await drawRect(page, await getBox(page.locator(CANVAS_SELECTOR)), 200, 200, 300, 300)
    const box = await getBox(right(page))
    expect(box.y + box.height).toBeLessThanOrEqual(300)

    const exportSvg = page.getByRole('button', { name: 'Export SVG' })
    await expect(exportSvg).not.toBeInViewport()
    await page.mouse.move(box.x + 100, box.y + 120)
    await page.mouse.wheel(0, 1000)
    await expect(exportSvg).toBeInViewport()
  })

  for (const reducedMotion of ['no-preference', 'reduce'] as const) {
    test(`a strip icon scrolls to its section (${reducedMotion})`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion })
      await page.setViewportSize({ width: 1280, height: 300 })
      await page.keyboard.press('.')
      await expectWidth(right(page), 44)
      await section(page, 'Export').click()
      await expect(page.getByRole('button', { name: 'Export SVG' })).toBeInViewport({ ratio: 1 })
    })
  }

  test.describe('with reduced motion', () => {
    test.use({ contextOptions: { reducedMotion: 'reduce' } })

    test('shrinks at once', async ({ page }) => {
      await page.keyboard.press('.')
      await page.evaluate(
        'new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))',
      )
      expect(await width(left(page))).toBe(44)
      await expect(page.getByRole('listbox', { name: 'Icon list' })).toHaveCount(0)
    })
  })
})
