import { expect, type Page, test } from '@playwright/test'

import { CANVAS_SELECTOR, drawRect, getBox, rectGeometry, SHAPE_RECT_SELECTOR } from './helpers'

const option = (page: Page, name: string) => page.getByRole('radio', { name, exact: true })
const html = (page: Page) => page.locator('html')

test.describe('Theme switch', () => {
  test.use({ colorScheme: 'light' })

  test('follows the system until a theme is chosen', async ({ page }) => {
    await page.goto('/')
    await expect(option(page, 'System')).toBeChecked()
    await expect(html(page)).not.toHaveClass(/dark/)

    await page.emulateMedia({ colorScheme: 'dark' })
    await expect(html(page)).toHaveClass(/dark/)

    await option(page, 'Light').click()
    await expect(html(page)).not.toHaveClass(/dark/)
  })

  test('has the chosen theme after a reload before the app runs', async ({ page }) => {
    await page.goto('/')
    await option(page, 'Dark').click()
    await expect(html(page)).toHaveClass(/dark/)

    await page.route('**/src/main.tsx', (route) => route.abort())
    await page.reload()
    await expect(html(page)).toHaveClass(/dark/)

    await page.unroute('**/src/main.tsx')
    await page.reload()
    await expect(option(page, 'Dark')).toBeChecked()
  })

  test('works from the keyboard and leaves the selected shape alone', async ({ page }) => {
    await page.goto('/')
    const canvas = page.locator(CANVAS_SELECTOR)
    await drawRect(page, await getBox(canvas), 100, 100, 300, 250)
    const shape = canvas.locator(SHAPE_RECT_SELECTOR)
    const before = await rectGeometry(shape)

    await option(page, 'System').focus()
    await page.keyboard.press('ArrowLeft')
    await expect(option(page, 'Dark')).toBeFocused()
    await page.keyboard.press('Enter')

    await expect(html(page)).toHaveClass(/dark/)
    expect(await rectGeometry(shape)).toEqual(before)
  })

  test('puts a page behind the panels and the artboard that is darker in dark mode', async ({
    page,
  }) => {
    await page.goto('/')
    await option(page, 'Dark').click()

    // The OKLCH lightness of the first opaque background at or above the element.
    const lightness = async (selector: string) => {
      const color = await page.evaluate<string>(`{
        let el = document.querySelector(${JSON.stringify(selector)})
        while (getComputedStyle(el).backgroundColor === 'rgba(0, 0, 0, 0)') el = el.parentElement
        getComputedStyle(el).backgroundColor
      }`)
      return Number(/^oklch\(([\d.]+)/.exec(color)?.[1])
    }

    const behind = await lightness('main')
    expect(behind).toBeLessThan(await lightness(CANVAS_SELECTOR))
    expect(behind).toBeLessThan(await lightness('aside[aria-label="Left panel"]'))
  })
})
