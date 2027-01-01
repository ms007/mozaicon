import { describe, expect, it } from 'vitest'

import { makeRect } from '@/test/fixtures/shapes'
import type { Corners } from '@/types/shapes'

import { shapeEqual } from './shapeEqual'

const corners = (topLeft: number): Corners => ({
  radii: [topLeft, 0, 0, 0],
  style: 'rounded',
  smoothing: 0,
})

describe('shapeEqual', () => {
  it('accepts null', () => {
    expect(shapeEqual(null, null)).toBe(true)
    expect(shapeEqual(makeRect(), null)).toBe(false)
    expect(shapeEqual(null, makeRect())).toBe(false)
  })

  it('compares top-level fields', () => {
    expect(shapeEqual(makeRect({ x: 1 }), makeRect({ x: 1 }))).toBe(true)
    expect(shapeEqual(makeRect({ x: 1 }), makeRect({ x: 2 }))).toBe(false)
  })

  it('compares nested objects and arrays by value', () => {
    expect(shapeEqual(makeRect({ corners: corners(1) }), makeRect({ corners: corners(1) }))).toBe(
      true,
    )
    expect(shapeEqual(makeRect({ corners: corners(1) }), makeRect({ corners: corners(2) }))).toBe(
      false,
    )
  })

  it('treats a missing key and a key holding undefined as equal, in both directions', () => {
    expect(shapeEqual(makeRect(), makeRect({ fill: undefined }))).toBe(true)
    expect(shapeEqual(makeRect({ fill: undefined }), makeRect())).toBe(true)
  })

  it('sees a field that only one shape has, in both directions', () => {
    expect(shapeEqual(makeRect(), makeRect({ fill: '#000' }))).toBe(false)
    expect(shapeEqual(makeRect({ fill: '#000' }), makeRect())).toBe(false)
  })
})
