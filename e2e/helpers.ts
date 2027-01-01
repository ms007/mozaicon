import type { Locator, Page } from '@playwright/test'

export const CANVAS_SELECTOR = 'svg[aria-label="Icon canvas"]'

// Selects only shape rects, excluding the chrome/overlay rects that share the
// `<rect>` tag: the SelectionOverlay bbox, the marquee, marquee highlights, and the
// Path Boundary and Keylines of the Design Grid.
export const SHAPE_RECT_SELECTOR =
  'rect:not([data-testid="selection-overlay"]):not([data-testid="marquee-overlay"]):not([data-testid^="marquee-highlight-"]):not([data-testid^="design-grid-"])'

export async function getBox(locator: Locator) {
  const box = await locator.boundingBox()
  if (!box) throw new Error('Canvas bounding box is null')
  return box
}

export function centerOf(box: { x: number; y: number; width: number; height: number }) {
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

export async function clickShapeCenter(page: Page, shape: Locator) {
  const { x, y } = centerOf(await getBox(shape))
  await page.mouse.click(x, y)
}

export async function shiftClickShapeCenter(page: Page, shape: Locator) {
  await page.keyboard.down('Shift')
  await clickShapeCenter(page, shape)
  await page.keyboard.up('Shift')
}

export async function dragBy(page: Page, from: { x: number; y: number }, dx: number, dy: number) {
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(from.x + dx, from.y + dy, { steps: 5 })
  await page.mouse.up()
}

// The rect tool is one-shot and the active tool defaults to null, so any test
// that needs to draw must arm the tool first.
export async function activateRectTool(page: Page) {
  await page.keyboard.press('r')
}

export async function drawRect(
  page: Page,
  box: { x: number; y: number },
  x1: number,
  y1: number,
  x2: number,
  y2: number,
) {
  await activateRectTool(page)
  await page.mouse.move(box.x + x1, box.y + y1)
  await page.mouse.down()
  await page.mouse.move(box.x + x2, box.y + y2, { steps: 5 })
  await page.mouse.up()
}

export function button(page: Page, name: string) {
  return page.getByRole('button', { name, exact: true })
}

export function tool(page: Page, name: string) {
  return page.getByRole('radio', { name, exact: true })
}

export function snapToggle(page: Page) {
  return page.getByRole('button', { name: 'Snap to pixel grid' })
}

export function designGridToggle(page: Page) {
  return page.getByRole('button', { name: 'Show design grid' })
}

// Maps viewBox units to client px the way the default preserveAspectRatio
// (xMidYMid meet) does, so a spec can aim at exact fractional positions.
export async function viewBoxToClient(page: Page, x: number, y: number) {
  const canvas = page.locator(CANVAS_SELECTOR)
  const viewBox = ((await canvas.getAttribute('viewBox')) ?? '').split(/[\s,]+/).map(Number)
  if (viewBox.length !== 4 || viewBox.some(Number.isNaN)) throw new Error('Canvas has no viewBox')
  const [minX, minY, width, height] = viewBox
  const box = await getBox(canvas)
  const scale = Math.min(box.width / width, box.height / height)
  return {
    x: box.x + (box.width - width * scale) / 2 + (x - minX) * scale,
    y: box.y + (box.height - height * scale) / 2 + (y - minY) * scale,
  }
}

export async function dragInViewBox(
  page: Page,
  from: readonly [number, number],
  to: readonly [number, number],
) {
  const start = await viewBoxToClient(page, ...from)
  const end = await viewBoxToClient(page, ...to)
  await page.mouse.move(start.x, start.y)
  await page.mouse.down()
  await page.mouse.move(end.x, end.y, { steps: 5 })
  await page.mouse.up()
}

export async function rectGeometry(rect: Locator) {
  const read = async (name: string) => Number(await rect.getAttribute(name))
  return {
    x: await read('x'),
    y: await read('y'),
    width: await read('width'),
    height: await read('height'),
  }
}
