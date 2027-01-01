import { expect, type Page, test } from '@playwright/test'

import { CANVAS_SELECTOR, dragBy, drawRect, getBox, SHAPE_RECT_SELECTOR } from './helpers'

const tool = (page: Page, name: string) => page.getByRole('radio', { name, exact: true })
const marker = (page: Page) =>
  page.getByRole('group', { name: 'Drawing tools' }).locator('[data-slot="toggle-group-marker"]')
const shapeX = async (page: Page) =>
  Number(await page.locator(`${CANVAS_SELECTOR} ${SHAPE_RECT_SELECTOR}`).first().getAttribute('x'))

// Reads the marker in the same task as the key, then one frame later, then at rest.
const switchToRect = (page: Page) =>
  page.evaluate<{ checked: string | null; start: number; end: number }>(`(async () => {
    const marker = document.querySelector('[aria-label="Drawing tools"] [data-slot="toggle-group-marker"]')
    const left = () => marker.getBoundingClientRect().x
    const before = left()
    const frame = () => new Promise((done) => requestAnimationFrame(done))
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'r', code: 'KeyR', bubbles: true }))
    await Promise.resolve()
    const checked = document.querySelector('[aria-label="Rectangle"]').getAttribute('aria-checked')
    const start = left() - before
    await Promise.all(marker.getAnimations().map((animation) => animation.finished))
    await frame()
    return { checked, start, end: left() - before }
  })()`)

test.describe('Toggle groups', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/')
    await expect(page.locator(CANVAS_SELECTOR)).toBeVisible()
  })

  test('the marker covers the active tool and slides to the new one', async ({ page }) => {
    expect(await getBox(marker(page))).toEqual(await getBox(tool(page, 'Select')))

    const { checked, start, end } = await switchToRect(page)
    expect(checked).toBe('true')
    expect(start).toBeLessThan(end / 2)

    expect(await getBox(marker(page))).toEqual(await getBox(tool(page, 'Rectangle')))
  })

  test('the marker moves at once under reduced motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.keyboard.press('r')
    await page.evaluate(
      'new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))',
    )
    expect(await getBox(marker(page))).toEqual(await getBox(tool(page, 'Rectangle')))
  })

  test('arrow keys on a tool button move the focus and not the shape', async ({ page }) => {
    await drawRect(page, await getBox(page.locator(CANVAS_SELECTOR)), 50, 50, 150, 150)
    const before = await shapeX(page)

    await tool(page, 'Select').focus()
    await page.keyboard.press('ArrowRight')
    await expect(tool(page, 'Rectangle')).toBeFocused()
    await page.keyboard.press('Shift+ArrowRight')
    await page.keyboard.press('ArrowUp')

    await expect(tool(page, 'Select')).toBeFocused()
    await expect(tool(page, 'Select')).toBeChecked()
    expect(await shapeX(page)).toBe(before)
  })

  test('arrow keys nudge again after a shape is drawn with a clicked tool', async ({ page }) => {
    await tool(page, 'Rectangle').click()
    const { x, y } = await getBox(page.locator(CANVAS_SELECTOR))
    await dragBy(page, { x: x + 50, y: y + 50 }, 100, 100)
    const before = await shapeX(page)

    await page.keyboard.press('ArrowRight')
    expect(await shapeX(page)).toBeCloseTo(before + 1, 1)
  })

  test('the corner style and the theme switch are 32px high and mark the active option', async ({
    page,
  }) => {
    await drawRect(page, await getBox(page.locator(CANVAS_SELECTOR)), 100, 100, 300, 250)
    const radius = page.getByRole('textbox', { name: 'Corner Radius' })
    await radius.fill('2')
    await radius.press('Enter')
    for (const [name, option] of [
      ['Corner style', 'Smooth'],
      ['Theme', 'Dark'],
    ]) {
      const group = page.getByRole('group', { name })
      expect((await getBox(group)).height).toBe(32)
      await group.getByRole('radio', { name: option }).click()
      await expect
        .poll(async () => {
          const at = await getBox(group.locator('[data-slot="toggle-group-marker"]'))
          const target = await getBox(group.getByRole('radio', { name: option }))
          return Math.abs(at.x - target.x) + Math.abs(at.width - target.width)
        })
        .toBeLessThan(0.5)
    }
  })
})
