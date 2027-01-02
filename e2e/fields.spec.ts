import { expect, type Page, test } from '@playwright/test'

import { CANVAS_SELECTOR, drawRect, getBox } from './helpers'

const X = '[data-slot="geometry-field"] input'
const Y = '[data-slot="geometry-field"]:nth-of-type(2) input'
const FILL = 'input[aria-label="Fill color hex"]'
const STROKE = 'input[aria-label="Stroke color hex"]'
const RENAME = '[data-slot="rename-field"]'

const first = (page: Page, selector: string) => page.locator(selector).first()

// Runs in the page with `input` and with `field`, the element that draws the field:
// the input itself, or the container around a borderless one.
const inField = <T>(page: Page, selector: string, body: string) =>
  page.evaluate<T>(`(async () => {
    const input = document.querySelector(${JSON.stringify(selector)})
    const field = input.closest('[data-slot]')
    ${body}
  })()`)

const fits = (page: Page, selector: string) =>
  inField<boolean>(page, selector, 'return input.scrollWidth <= input.clientWidth')

const shape = (page: Page, selector: string) =>
  inField<{ height: number; round: boolean }>(
    page,
    selector,
    `const { height } = field.getBoundingClientRect()
    return { height, round: parseFloat(getComputedStyle(field).borderRadius) >= height / 2 }`,
  )

const textLeft = (page: Page, selector: string) =>
  inField<number>(
    page,
    selector,
    `const { paddingLeft, borderLeftWidth } = getComputedStyle(input)
    return input.getBoundingClientRect().left + parseFloat(paddingLeft) + parseFloat(borderLeftWidth)`,
  )

type Look = Record<'borderColor' | 'backgroundColor' | 'boxShadow', string>

// The colours once every CSS transition has ended.
const look = (page: Page, selector: string) =>
  inField<Look>(
    page,
    selector,
    `await Promise.allSettled(field.getAnimations().map((animation) => animation.finished))
    const { borderColor, backgroundColor, boxShadow } = getComputedStyle(field)
    return { borderColor, backgroundColor, boxShadow }`,
  )

// No field marks itself invalid today, so the test sets the attribute.
const setInvalid = (page: Page, selector: string) =>
  inField(page, selector, `input.setAttribute('aria-invalid', 'true')`)

const renameLayer = (page: Page) =>
  page.locator('[data-slot="layer-item"]').getByText('Rect').dblclick()

test.describe('Fields', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/')
    await drawRect(page, await getBox(page.locator(CANVAS_SELECTOR)), 100, 100, 300, 250)
    await page.getByRole('button', { name: 'Add stroke' }).click()
  })

  test('are 32px high and fully rounded', async ({ page }) => {
    await renameLayer(page)
    for (const field of [X, FILL, RENAME])
      expect(await shape(page, field), field).toEqual({ height: 32, round: true })
  })

  test('show their whole value side by side in an island', async ({ page }) => {
    for (const field of [X, Y]) {
      await first(page, field).fill('-12.75')
      await first(page, field).press('Enter')
      await expect(first(page, field)).toHaveValue('-12.75')
      expect(await fits(page, field), field).toBe(true)
    }
    expect((await getBox(first(page, X))).y).toBe((await getBox(first(page, Y))).y)

    for (const field of [FILL, STROKE]) {
      await first(page, field).fill('DDDDDD')
      expect(await fits(page, field), field).toBe(true)
    }
  })

  test('keep a name in place when its rename field opens', async ({ page }) => {
    for (const row of ['[data-slot="icon-item"]', '[data-slot="layer-item"]']) {
      const name = page.locator(row).getByText(/^(Icon 1|Rect)$/)
      await expect(name).toBeVisible()
      await name.dblclick()
      const editing = await textLeft(page, RENAME)
      await page.keyboard.press('Escape')
      await expect(page.locator(RENAME)).toHaveCount(0)
      expect(await textLeft(page, `${row} span.truncate`), row).toBe(editing)
    }
  })

  // Forced colours drop box shadows and override the border colour.
  test('show focus in forced colours', async ({ page }) => {
    await page.emulateMedia({ forcedColors: 'active' })
    const outline = (selector: string) =>
      inField<string>(page, selector, 'return getComputedStyle(field).outlineStyle')

    for (const field of [X, FILL]) {
      expect(await outline(field), field).toBe('none')
      await first(page, field).click()
      expect(await outline(field), field).toBe('solid')
    }
    await renameLayer(page)
    expect(await outline(RENAME)).toBe('solid')
  })

  for (const theme of ['light', 'dark'] as const) {
    test(`share hover, focus and invalid in the ${theme} theme`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' })
      await page.mouse.move(640, 20)

      const rest = await look(page, X)
      expect(await look(page, FILL)).toEqual(rest)

      await first(page, X).hover()
      const hover = await look(page, X)
      expect(hover).not.toEqual(rest)
      await first(page, FILL).hover()
      expect(await look(page, FILL)).toEqual(hover)

      await first(page, X).click()
      const focus = await look(page, X)
      expect(focus.boxShadow).not.toBe(rest.boxShadow)
      expect(focus.borderColor).not.toBe(hover.borderColor)
      await first(page, FILL).click()
      expect(await look(page, FILL)).toEqual(focus)
      await renameLayer(page)
      expect(await look(page, RENAME)).toEqual(focus)

      await setInvalid(page, RENAME)
      const invalid = await look(page, RENAME)
      expect(invalid).not.toEqual(focus)
      for (const field of [X, FILL]) {
        await first(page, field).click()
        await setInvalid(page, field)
        expect(await look(page, field)).toEqual(invalid)
      }
    })
  }
})
