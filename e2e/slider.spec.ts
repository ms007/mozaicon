import { expect, type Page, test } from '@playwright/test'

import { CANVAS_SELECTOR, drawRect, getBox } from './helpers'

const TRACK = '[data-slot="slider"]'
const HANDLE = '[data-slot="slider-handle"]'
const FILL = '[data-slot="slider-fill"]'

const slider = (page: Page) => page.getByRole('slider', { name: 'Smoothing' })
const field = (page: Page) => page.getByRole('textbox', { name: 'Smoothing' })

// Long enough for React and motion to draw, but a spring would still be on its way.
const nextFrame = (page: Page) =>
  page.evaluate('new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))')

async function handleCenter(page: Page) {
  const { x, width } = await getBox(page.locator(HANDLE))
  return x + width / 2
}

async function fillEnd(page: Page) {
  const { x, width } = await getBox(page.locator(FILL))
  return x + width
}

test.describe('Smoothing slider', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/')
    await drawRect(page, await getBox(page.locator(CANVAS_SELECTOR)), 100, 100, 300, 250)
    const radius = page.getByRole('textbox', { name: 'Corner Radius' })
    await radius.fill('2')
    await radius.press('Enter')
    await page.getByRole('radio', { name: 'Smooth' }).click()
    await expect(slider(page)).toBeVisible()
  })

  test('is 32px high, fully rounded and shows its whole text', async ({ page }) => {
    await slider(page).press('End')
    const look = await page.evaluate<{ height: number; round: boolean; cut: string[] }>(`(() => {
      const track = document.querySelector('${TRACK}')
      const { height } = track.getBoundingClientRect()
      return {
        height,
        round: parseFloat(getComputedStyle(track).borderRadius) >= height / 2,
        cut: [...track.querySelectorAll('span.truncate')]
          .filter((text) => text.scrollWidth > text.clientWidth)
          .map((text) => text.textContent),
      }
    })()`)
    expect(look).toEqual({ height: 32, round: true, cut: [] })
    await expect(page.locator(TRACK)).toContainText('Smoothing')
    await expect(page.locator(TRACK)).toContainText('100%')
  })

  test('keeps the handle and the fill under the pointer and changes the shape live', async ({
    page,
  }) => {
    const path = page.locator(`${CANVAS_SELECTOR} path[d*="C"]`).first()
    const track = await getBox(page.locator(TRACK))
    const y = track.y + track.height / 2
    const start = await handleCenter(page)
    await page.mouse.move(start, y)
    await page.mouse.down()

    const outlines = new Set<string | null>()
    for (const distance of [20, 70, 130, 45]) {
      await page.mouse.move(start + distance, y)
      await nextFrame(page)
      expect(Math.abs((await handleCenter(page)) - (start + distance))).toBeLessThan(1)
      expect((await fillEnd(page)) - (await handleCenter(page))).toBeCloseTo(10, 0)
      outlines.add(await path.getAttribute('d'))
    }
    expect(outlines.size).toBe(4)

    const live = await slider(page).getAttribute('aria-valuenow')
    await page.mouse.up()
    await expect(slider(page)).toHaveAttribute('aria-valuenow', live ?? '')
    await expect(field(page)).toHaveValue(live ?? '')
  })

  test('follows a drag that starts on the track', async ({ page }) => {
    const track = await getBox(page.locator(TRACK))
    const y = track.y + track.height / 2
    await page.mouse.move(track.x + 80, y)
    await page.mouse.down()
    for (const x of [100, 120, 140]) {
      await page.mouse.move(track.x + x, y)
      await nextFrame(page)
      expect(Math.abs((await handleCenter(page)) - (track.x + x))).toBeLessThan(1)
    }
    await page.mouse.up()
  })

  test('takes the arrow keys without nudging the shape', async ({ page }) => {
    const x = page.locator('[data-slot="geometry-field"] input').first()
    const before = await x.inputValue()

    await slider(page).focus()
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('Shift+ArrowRight')

    await expect(slider(page)).toHaveAttribute('aria-valuenow', '11')
    await expect(x).toHaveValue(before)
  })

  test('moves at once under reduced motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await slider(page).focus()
    const track = await getBox(page.locator(TRACK))
    await page.keyboard.press('End')
    await nextFrame(page)
    expect(await handleCenter(page)).toBeCloseTo(track.x + track.width - 10, 0)
  })
})
