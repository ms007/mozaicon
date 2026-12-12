import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { DEFAULT_CORNERS } from '@/lib/geometry/corner-radius'
import type { RectShape } from '@/types/shapes'

import { LayerThumbnail } from './LayerThumbnail'

const rect: RectShape = {
  id: 'r1',
  name: 'Rect 1',
  visible: true,
  locked: false,
  type: 'rect',
  x: 2,
  y: 3,
  width: 10,
  height: 8,
  corners: { ...DEFAULT_CORNERS, radii: [2, 2, 2, 2] },
}

function querySvg(container: HTMLElement) {
  const svg = container.querySelector('svg')
  if (!svg) throw new Error('svg not found')
  return svg
}

describe('LayerThumbnail', () => {
  it('renders a fitted svg with preserveAspectRatio', () => {
    const { container } = render(<LayerThumbnail shape={rect} />)
    const svg = querySvg(container)
    expect(svg.getAttribute('preserveAspectRatio')).toBe('xMidYMid meet')
    expect(svg.getAttribute('aria-hidden')).toBe('true')
  })

  it('outlines a shape that has a fill and no stroke', () => {
    const { container } = render(<LayerThumbnail shape={{ ...rect, fill: '#ff0000' }} />)
    const rectEl = container.querySelector('rect')
    expect(rectEl).toBeTruthy()
    expect(rectEl?.getAttribute('fill')).toBe('none')
    expect(rectEl?.getAttribute('stroke')).toBe('currentColor')
    expect(rectEl?.getAttribute('vector-effect')).toBe('non-scaling-stroke')
    expect(rectEl?.getAttribute('rx')).toBe('2')
  })

  it.each([1, 13, 500])('insets a shape of size %d by the same 1.5px', (size) => {
    const shape: RectShape = { ...rect, width: size, height: size }
    const { container } = render(<LayerThumbnail shape={shape} />)
    const [x, , width] = (querySvg(container).getAttribute('viewBox') ?? '').split(' ').map(Number)
    expect(((shape.x - x) * 16) / width).toBeCloseTo(1.5)
  })

  it.each([
    { width: 0, height: 8, drawn: ['1', '8'] },
    { width: 10, height: 0, drawn: ['10', '1'] },
    { width: 0, height: 0, drawn: ['1', '1'] },
  ])('draws a $width x $height rect with sides of at least 1', ({ width, height, drawn }) => {
    const { container } = render(<LayerThumbnail shape={{ ...rect, width, height }} />)
    const rectEl = container.querySelector('rect')
    expect([rectEl?.getAttribute('width'), rectEl?.getAttribute('height')]).toEqual(drawn)
  })

  it('renders a rect with uniform radii as <rect>', () => {
    const shape: RectShape = { ...rect, corners: { ...DEFAULT_CORNERS, radii: [3, 3, 3, 3] } }
    const { container } = render(<LayerThumbnail shape={shape} />)
    const rectEl = container.querySelector('rect')
    expect(rectEl).toBeTruthy()
    expect(rectEl?.getAttribute('rx')).toBe('3')
  })

  it('renders a path for per-corner radii', () => {
    const shape: RectShape = { ...rect, corners: { ...DEFAULT_CORNERS, radii: [1, 2, 3, 4] } }
    const { container } = render(<LayerThumbnail shape={shape} />)
    const path = container.querySelector('path')
    expect(path).toBeTruthy()
    expect(path?.getAttribute('fill')).toBe('none')
    expect(path?.getAttribute('stroke')).toBe('currentColor')
    expect(path?.getAttribute('vector-effect')).toBe('non-scaling-stroke')
    expect(container.querySelector('rect')).toBeNull()
  })

  it('renders a path when style is smooth even with smoothing 0', () => {
    const shape: RectShape = {
      ...rect,
      corners: { radii: [3, 3, 3, 3], style: 'smooth', smoothing: 0 },
    }
    const { container } = render(<LayerThumbnail shape={shape} />)
    expect(container.querySelector('path')).toBeTruthy()
    expect(container.querySelector('rect')).toBeNull()
  })

  it('ignores residual smoothing when style is rounded', () => {
    const shape: RectShape = {
      ...rect,
      corners: { ...DEFAULT_CORNERS, radii: [3, 3, 3, 3], smoothing: 60 },
    }
    const { container } = render(<LayerThumbnail shape={shape} />)
    const rectEl = container.querySelector('rect')
    expect(rectEl).toBeTruthy()
    expect(rectEl?.getAttribute('rx')).toBe('3')
    expect(container.querySelector('path')).toBeNull()
  })
})
