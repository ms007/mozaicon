import { expect, type Locator, type Page, test } from '@playwright/test'

import { CANVAS_SELECTOR, drawRect, getBox } from './helpers'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

const size = async (locator: Locator) => {
  const { width, height } = await getBox(locator)
  return { width, height }
}

type Look = Record<'backgroundColor' | 'color' | 'boxShadow' | 'opacity' | 'filter', string>

// The colours once every CSS transition has ended.
const look = (page: Page, name: string) =>
  page.evaluate<Look>(`(async () => {
    const element = document.querySelector('button[aria-label=${JSON.stringify(name)}]')
    await Promise.allSettled(element.getAnimations().map((animation) => animation.finished))
    const { backgroundColor, color, boxShadow, opacity, filter } = getComputedStyle(element)
    return { backgroundColor, color, boxShadow, opacity, filter }
  })()`)

test.describe('Buttons', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/')
    await expect(button(page, 'Add icon')).toBeVisible()
  })

  test('are 32px in the islands and 40px for Export', async ({ page }) => {
    await drawRect(page, await getBox(page.locator(CANVAS_SELECTOR)), 100, 100, 300, 250)

    for (const name of ['Add icon', 'Remove fill', 'Expand corner radius', 'Shrink Project panel'])
      expect(await size(button(page, name)), name).toEqual({ width: 32, height: 32 })
    for (const name of ['SVG', 'TSX', '1x', '2x', '4x'])
      expect((await size(button(page, `Export ${name}`))).height, name).toBe(40)
  })

  test('shrink while they are pressed and return afterwards', async ({ page }) => {
    const target = button(page, 'Shrink Project panel')
    const width = async () => (await size(target)).width
    await target.hover()
    await page.mouse.down()
    await expect.poll(width).toBeCloseTo(32 * 0.97, 1)
    await page.mouse.move(640, 360)
    await page.mouse.up()
    await expect.poll(width).toBe(32)
  })

  for (const theme of ['light', 'dark'] as const) {
    test(`show hover, press, focus and disabled in the ${theme} theme`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' })

      const disabled = await look(page, 'Export TSX')
      await drawRect(page, await getBox(page.locator(CANVAS_SELECTOR)), 100, 100, 300, 250)
      expect(await look(page, 'Export TSX')).not.toEqual(disabled)

      // One button per look: default, primary, ghost and pressed.
      for (const name of ['Export TSX', 'Export SVG', 'Add icon', 'Snap to pixel grid']) {
        const target = button(page, name)
        await page.mouse.move(640, 360)
        await expect(page.getByRole('tooltip')).toHaveCount(0)
        const rest = await look(page, name)

        await target.hover()
        await expect.poll(() => look(page, name), `${name} hover`).not.toEqual(rest)
        const hover = await look(page, name)

        await page.mouse.down()
        await expect.poll(() => look(page, name), `${name} press`).not.toEqual(hover)
        await page.mouse.move(640, 360)
        await page.mouse.up()

        await page.keyboard.press('Shift')
        await target.focus()
        await expect
          .poll(async () => (await look(page, name)).boxShadow, name)
          .not.toBe(rest.boxShadow)

        const focused = await look(page, name)
        await page.keyboard.down('Space')
        await expect.poll(() => look(page, name), `${name} press with Space`).not.toEqual(focused)
        // Leaving the button before the key comes up keeps it from being clicked.
        await target.blur()
        await page.keyboard.up('Space')
      }
    })
  }
})
