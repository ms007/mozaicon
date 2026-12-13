import { describe, expect, it } from 'vitest'

import { DesignGrid } from '@/features/canvas/DesignGrid'
import { CANVAS_SIZE } from '@/store/atoms/canvas'
import { activeIconAtom } from '@/store/atoms/project'
import { makeIcon } from '@/test/fixtures/shapes'
import { renderWithStore } from '@/test/renderWithStore'

const PX = 24 / CANVAS_SIZE

function renderGrid() {
  const { container } = renderWithStore(
    <svg>
      <DesignGrid />
    </svg>,
    (store) => {
      store.set(activeIconAtom, makeIcon([]))
    },
  )
  return container
}

function part(container: HTMLElement, name: string): SVGElement {
  const el = container.querySelector<SVGElement>(`[data-testid="design-grid-${name}"]`)
  if (!el) throw new Error(`Design Grid part ${name} not found`)
  return el
}

function attrs(el: Element, names: string[]): Record<string, number> {
  return Object.fromEntries(names.map((n) => [n, Number(el.getAttribute(n))]))
}

function linePositions(el: Element): { vertical: number[]; horizontal: number[] } {
  const d = el.getAttribute('d') ?? ''
  const vertical: number[] = []
  const horizontal: number[] = []
  for (const [, a, b, cmd, c] of d.matchAll(
    /M\s*(-?[\d.]+)[\s,]+(-?[\d.]+)\s*([HV])\s*(-?[\d.]+)/g,
  )) {
    if (cmd === 'V') {
      expect([Number(b), Number(c)]).toEqual([0, 24])
      vertical.push(Number(a))
    } else {
      expect([Number(a), Number(c)]).toEqual([0, 24])
      horizontal.push(Number(b))
    }
  }
  return { vertical, horizontal }
}

function shift(el: Element): [number, number] | null {
  const match = /translate\(\s*(-?[\d.e-]+)[\s,]+(-?[\d.e-]+)\s*\)/.exec(
    el.getAttribute('transform') ?? '',
  )
  return match ? [Number(match[1]), Number(match[2])] : null
}

const positions = Array.from({ length: 25 }, (_, i) => i)
const SHIFTED = [
  'fine',
  'major',
  'path-boundary',
  'axes',
  'keyline-landscape',
  'keyline-portrait',
  'keyline-square',
  'keyline-circle',
  'spacing-gauge',
]

describe('DesignGrid', () => {
  it('draws the fine grid lines at every integer position that is not a multiple of 4', () => {
    const { vertical, horizontal } = linePositions(part(renderGrid(), 'fine'))

    const expected = positions.filter((p) => p % 4 !== 0)
    expect(vertical).toEqual(expected)
    expect(horizontal).toEqual(expected)
  })

  it('draws the major grid lines at every multiple of 4, edges included', () => {
    const { vertical, horizontal } = linePositions(part(renderGrid(), 'major'))

    expect(vertical).toEqual([0, 4, 8, 12, 16, 20, 24])
    expect(horizontal).toEqual([0, 4, 8, 12, 16, 20, 24])
  })

  it('draws the axes: both centre lines and both diagonals', () => {
    const d = (part(renderGrid(), 'axes').getAttribute('d') ?? '').replace(/\s+/g, ' ')

    expect(d).toMatch(/M ?12 0 ?V ?24/)
    expect(d).toMatch(/M ?0 12 ?H ?24/)
    expect(d).toMatch(/M ?0 0 ?L ?24 24/)
    expect(d).toMatch(/M ?24 0 ?L ?0 24/)
  })

  it.each([
    ['fine', 0.25],
    ['major', 0.5],
    ['axes', 0.5],
  ])('draws the %s lines 1 screen pixel wide in the foreground colour at %s', (name, opacity) => {
    const container = renderGrid()
    const el = part(container, name)

    expect(Number(el.getAttribute('stroke-width'))).toBeCloseTo(PX)
    expect(Number(el.getAttribute('stroke-opacity'))).toBe(opacity)
    expect(el.closest('[stroke]')?.getAttribute('stroke')).toBe('currentColor')
    expect(el.closest('.text-foreground')).not.toBeNull()
  })

  it('fills the 1-unit Padding band between the edge and the square 1, 1, 22, 22', () => {
    const el = part(renderGrid(), 'padding')

    expect(el.getAttribute('d')).toBe('M0 0H24V24H0Z M1 1V23H23V1Z')
    expect(el.getAttribute('fill-rule')).toBe('evenodd')
    expect(el.getAttribute('stroke')).toBe('none')
    expect(el).toHaveClass(
      'fill-(--design-grid-padding)',
      'opacity-(--design-grid-padding-opacity)',
    )
  })

  it('draws the Path Boundary as a dashed square 2 units inside the edge', () => {
    const el = part(renderGrid(), 'path-boundary')

    expect(el.tagName).toBe('rect')
    expect(attrs(el, ['x', 'y', 'width', 'height'])).toEqual({ x: 2, y: 2, width: 20, height: 20 })
    expect(el.getAttribute('stroke-dasharray')).toBe('0.3 0.2')
    expect(Number(el.getAttribute('stroke-width'))).toBeCloseTo(1.5 * PX)
    expect(el).toHaveClass('stroke-(--design-grid-path-boundary)')
  })

  it.each([
    ['landscape', { x: 2, y: 5, width: 20, height: 14, rx: 2 }],
    ['portrait', { x: 5, y: 2, width: 14, height: 20, rx: 2 }],
    ['square', { x: 3, y: 3, width: 18, height: 18, rx: 2 }],
  ])('draws the %s Keyline', (name, box) => {
    const el = part(renderGrid(), `keyline-${name}`)

    expect(el.tagName).toBe('rect')
    expect(attrs(el, Object.keys(box))).toEqual(box)
    expect(Number(el.getAttribute('stroke-width'))).toBeCloseTo(1.5 * PX)
    expect(el).toHaveClass(`stroke-(--design-grid-keyline-${name})`)
  })

  it('draws the circle Keyline', () => {
    const el = part(renderGrid(), 'keyline-circle')

    expect(el.tagName).toBe('circle')
    expect(attrs(el, ['cx', 'cy', 'r'])).toEqual({ cx: 12, cy: 12, r: 10 })
    expect(Number(el.getAttribute('stroke-width'))).toBeCloseTo(1.5 * PX)
    expect(el).toHaveClass('stroke-(--design-grid-keyline-circle)')
  })

  it('draws the Spacing Gauge with a 1px outline and a fill at 25 %', () => {
    const el = part(renderGrid(), 'spacing-gauge')

    expect(el.tagName).toBe('circle')
    expect(attrs(el, ['cx', 'cy', 'r'])).toEqual({ cx: 12, cy: 12, r: 1 })
    expect(Number(el.getAttribute('stroke-width'))).toBeCloseTo(PX)
    expect(Number(el.getAttribute('fill-opacity'))).toBe(0.25)
    expect(el).toHaveClass(
      'stroke-(--design-grid-spacing-gauge)',
      'fill-(--design-grid-spacing-gauge)',
    )
  })

  it('draws every part at full opacity but the grid lines and axes', () => {
    const container = renderGrid()

    for (const name of ['path-boundary', 'keyline-landscape', 'keyline-circle', 'spacing-gauge']) {
      const el = part(container, name)
      expect(el.getAttribute('opacity')).toBeNull()
      expect(el.getAttribute('stroke-opacity')).toBeNull()
    }
  })

  it('draws the parts back to front: grid lines, Padding, Path Boundary, axes, Keylines, Spacing Gauge', () => {
    const container = renderGrid()

    const order = [...container.querySelectorAll('[data-testid^="design-grid-"]')].map((el) =>
      el.getAttribute('data-testid'),
    )
    expect(order).toEqual([
      'design-grid-fine',
      'design-grid-major',
      'design-grid-padding',
      'design-grid-path-boundary',
      'design-grid-axes',
      'design-grid-keyline-landscape',
      'design-grid-keyline-portrait',
      'design-grid-keyline-square',
      'design-grid-keyline-circle',
      'design-grid-spacing-gauge',
    ])
  })

  it('shifts every line half a screen pixel right and down, but not the Padding', () => {
    const container = renderGrid()

    for (const name of SHIFTED) {
      const [dx, dy] = shift(part(container, name)) ?? [0, 0]
      expect(dx).toBeCloseTo(PX / 2)
      expect(dy).toBeCloseTo(PX / 2)
    }
    expect(shift(part(container, 'padding'))).toBeNull()
  })

  it('ignores pointer events', () => {
    const container = renderGrid()

    expect(
      container.querySelector('[data-testid="design-grid"]')?.getAttribute('pointer-events'),
    ).toBe('none')
  })
})
