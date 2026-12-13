import { act } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { PixelGrid } from '@/features/canvas/PixelGrid'
import { CANVAS_SIZE } from '@/store/atoms/canvas'
import { activeIconAtom } from '@/store/atoms/project'
import { readGridLines, readTranslate } from '@/test/gridPaths'
import { renderWithStore } from '@/test/renderWithStore'
import type { Icon } from '@/types/shapes'

type ViewBox = [number, number, number, number]

function makeDoc(viewBox: ViewBox): Icon {
  return { id: 'doc-test', name: 'Test', viewBox, shapes: [] }
}

function renderGrid(viewBox: ViewBox = [0, 0, 24, 24]) {
  return renderWithStore(
    <svg>
      <PixelGrid />
    </svg>,
    (store) => {
      store.set(activeIconAtom, makeDoc(viewBox))
    },
  )
}

function getGrid(container: HTMLElement): SVGElement {
  const el = container.querySelector<SVGElement>('[data-testid="pixel-grid"]')
  if (!el) throw new Error('Pixel grid not found')
  return el
}

function readLines(container: HTMLElement) {
  return readGridLines(getGrid(container))
}

function range(from: number, to: number): number[] {
  return Array.from({ length: to - from + 1 }, (_, i) => from + i)
}

describe('PixelGrid', () => {
  it('draws one line per integer position, both edges included, across the viewBox', () => {
    const { container } = renderGrid([0, 0, 24, 24])

    const { vertical, horizontal } = readLines(container)
    expect(vertical.map((l) => l.x)).toEqual(range(0, 24))
    expect(horizontal.map((l) => l.y)).toEqual(range(0, 24))
    for (const l of vertical) expect([l.y1, l.y2]).toEqual([0, 24])
    for (const l of horizontal) expect([l.x1, l.x2]).toEqual([0, 24])
  })

  it('draws the lines of a viewBox with a non-zero origin', () => {
    const { container } = renderGrid([-4, -2, 8, 6])

    const { vertical, horizontal } = readLines(container)
    expect(vertical.map((l) => l.x)).toEqual(range(-4, 4))
    expect(horizontal.map((l) => l.y)).toEqual(range(-2, 4))
    for (const l of vertical) expect([l.y1, l.y2]).toEqual([-2, 4])
    for (const l of horizontal) expect([l.x1, l.x2]).toEqual([-4, 4])
  })

  it('redraws the lines when the viewBox changes', () => {
    const { container, store } = renderGrid([0, 0, 24, 24])

    act(() => {
      store.set(activeIconAtom, makeDoc([0, 0, 32, 32]))
    })

    const { vertical, horizontal } = readLines(container)
    expect(vertical.map((l) => l.x)).toEqual(range(0, 32))
    expect(horizontal.map((l) => l.y)).toEqual(range(0, 32))
  })

  it('draws solid lines, not a dot pattern', () => {
    const { container } = renderGrid()

    expect(container.querySelector('pattern')).toBeNull()
    expect(container.querySelector('circle')).toBeNull()
    const grid = getGrid(container)
    expect(grid.getAttribute('fill')).toBe('none')
    expect(grid.getAttribute('stroke')).toBe('currentColor')
    expect(grid.getAttribute('stroke-dasharray')).toBeNull()
  })

  it.each<[ViewBox]>([[[0, 0, 24, 24]], [[0, 0, 48, 48]], [[0, 0, 16, 16]]])(
    'keeps the lines 1 screen pixel wide for viewBox %j',
    (viewBox) => {
      const { container } = renderGrid(viewBox)

      const unitsPerPixel = viewBox[2] / CANVAS_SIZE
      const strokeWidth = Number(getGrid(container).getAttribute('stroke-width'))
      expect(strokeWidth).toBeCloseTo(unitsPerPixel)
    },
  )

  it('shifts the lines by half a screen pixel right and down', () => {
    const { container } = renderGrid([0, 0, 48, 48])

    const half = 0.5 * (48 / CANVAS_SIZE)
    const [dx, dy] = readTranslate(getGrid(container)) ?? [0, 0]
    expect(dx).toBeCloseTo(half)
    expect(dy).toBeCloseTo(half)
  })

  it('renders the same number of DOM nodes for any viewBox size', () => {
    const small = renderGrid([0, 0, 8, 8]).container.querySelectorAll('svg *').length
    const large = renderGrid([0, 0, 256, 256]).container.querySelectorAll('svg *').length

    expect(large).toBe(small)
  })

  it('ignores pointer events', () => {
    const { container } = renderGrid()

    expect(container.querySelector('g')?.getAttribute('pointer-events')).toBe('none')
  })
})
