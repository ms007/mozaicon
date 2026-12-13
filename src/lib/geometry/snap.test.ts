import { describe, expect, it } from 'vitest'

import { quantize } from '@/lib/util/number'

import { snapDragPoint, snapPoint, snapToGrid } from './snap'

describe('snapToGrid', () => {
  it.each([
    [3.4, 3],
    [5.7, 6],
    [2.5, 3],
    [-2.5, -2],
    [-3.6, -4],
    [1.9999999999999998, 2],
    [7, 7],
  ])('snaps %d to the nearest grid position %d', (value, expected) => {
    expect(snapToGrid(value)).toBe(expected)
  })

  it('normalises -0 to 0', () => {
    expect(Object.is(snapToGrid(-0.3), 0)).toBe(true)
    expect(Object.is(snapToGrid(-0), 0)).toBe(true)
  })
})

describe('snapPoint', () => {
  it('snaps both coordinates', () => {
    expect(snapPoint({ x: 10.3, y: -0.4 })).toEqual({ x: 10, y: 0 })
    expect(Object.is(snapPoint({ x: 1, y: -0.4 }).y, 0)).toBe(true)
  })
})

describe('snapDragPoint', () => {
  const origin = { x: 10, y: 10 }

  it('adjusts the current point so the dragged reference lands on an integer', () => {
    const current = snapDragPoint({ x: 2, y: 2 }, origin, { x: 13.4, y: 11.6 })
    expect(current).toEqual({ x: 13, y: 12 })
  })

  it('rounds halves up like the drawing does', () => {
    expect(snapDragPoint({ x: 2, y: 2 }, origin, { x: 10.5, y: 9.5 })).toEqual({ x: 11, y: 10 })
  })

  it('snaps references and drags in negative coordinates', () => {
    const current = snapDragPoint({ x: -2.3, y: -0.4 }, origin, { x: 8.4, y: 9.4 })
    expect({ x: quantize(current.x), y: quantize(current.y) }).toEqual({ x: 8.3, y: 9.4 })
    expect(snapDragPoint({ x: 2, y: 2 }, origin, { x: 6.4, y: 7.5 })).toEqual({ x: 6, y: 8 })
  })

  it('never returns -0', () => {
    const current = snapDragPoint({ x: 0, y: 0 }, { x: 0, y: 0 }, { x: -0.3, y: -0 })
    expect(Object.is(current.x, 0)).toBe(true)
    expect(Object.is(current.y, 0)).toBe(true)
  })

  it('an off-grid reference lands on the grid once the drift is quantized', () => {
    const current = snapDragPoint({ x: 2.3, y: 2.3 }, { x: 0, y: 0 }, { x: 1, y: 0 })
    expect(quantize(current.x)).toBe(0.7)
    expect(quantize(current.y)).toBe(-0.3)
    expect(2.3 + quantize(current.x)).toBe(3)
  })
})
