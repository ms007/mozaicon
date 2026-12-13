import { describe, expect, it } from 'vitest'

import { snapPoint, snapToGrid } from './snap'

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
