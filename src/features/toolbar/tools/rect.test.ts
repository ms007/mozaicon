import { describe, expect, it } from 'vitest'

import type { Modifiers } from '@/features/canvas/input/events'

import { geometryFromDrag } from './rect'

const NO_MODIFIERS: Modifiers = { shift: false, alt: false, meta: false, ctrl: false }
const SHIFT: Modifiers = { ...NO_MODIFIERS, shift: true }
const ALT: Modifiers = { ...NO_MODIFIERS, alt: true }
const SHIFT_ALT: Modifiers = { ...NO_MODIFIERS, shift: true, alt: true }

// --- geometryFromDrag (pure) ---

describe('geometryFromDrag', () => {
  it('computes basic rect from top-left to bottom-right', () => {
    expect(geometryFromDrag({ x: 2, y: 3 }, { x: 10, y: 7 }, NO_MODIFIERS)).toEqual({
      x: 2,
      y: 3,
      width: 8,
      height: 4,
    })
  })

  it('normalizes negative drag (bottom-right to top-left)', () => {
    expect(geometryFromDrag({ x: 10, y: 10 }, { x: 2, y: 3 }, NO_MODIFIERS)).toEqual({
      x: 2,
      y: 3,
      width: 8,
      height: 7,
    })
  })

  it('normalizes partial negative drag (right to left, top to bottom)', () => {
    expect(geometryFromDrag({ x: 10, y: 3 }, { x: 2, y: 7 }, NO_MODIFIERS)).toEqual({
      x: 2,
      y: 3,
      width: 8,
      height: 4,
    })
  })

  it('clamps width and height to 1', () => {
    const result = geometryFromDrag({ x: 5, y: 5 }, { x: 5, y: 5 }, NO_MODIFIERS)
    expect(result.width).toBe(1)
    expect(result.height).toBe(1)
  })

  it('shift constrains to square (longer axis wins)', () => {
    const result = geometryFromDrag({ x: 0, y: 0 }, { x: 10, y: 3 }, SHIFT)
    expect(result).toEqual({ x: 0, y: 0, width: 10, height: 10 })
  })

  it('shift preserves direction sign', () => {
    const result = geometryFromDrag({ x: 10, y: 10 }, { x: 5, y: 2 }, SHIFT)
    expect(result.width).toBe(8)
    expect(result.height).toBe(8)
    expect(result.x).toBe(2)
    expect(result.y).toBe(2)
  })

  it('shift handles zero dx', () => {
    const result = geometryFromDrag({ x: 5, y: 0 }, { x: 5, y: 8 }, SHIFT)
    expect(result).toEqual({ x: 5, y: 0, width: 8, height: 8 })
  })

  it('shift handles zero dy', () => {
    const result = geometryFromDrag({ x: 0, y: 5 }, { x: 8, y: 5 }, SHIFT)
    expect(result).toEqual({ x: 0, y: 5, width: 8, height: 8 })
  })

  it('alt anchors at center', () => {
    const result = geometryFromDrag({ x: 10, y: 10 }, { x: 14, y: 12 }, ALT)
    expect(result).toEqual({ x: 6, y: 8, width: 8, height: 4 })
  })

  it('alt handles negative drag', () => {
    const result = geometryFromDrag({ x: 10, y: 10 }, { x: 6, y: 7 }, ALT)
    expect(result).toEqual({ x: 6, y: 7, width: 8, height: 6 })
  })

  it('shift+alt produces square from center', () => {
    const result = geometryFromDrag({ x: 10, y: 10 }, { x: 14, y: 12 }, SHIFT_ALT)
    expect(result).toEqual({ x: 6, y: 6, width: 8, height: 8 })
  })

  it('shift+alt with negative drag direction', () => {
    const result = geometryFromDrag({ x: 10, y: 10 }, { x: 6, y: 8 }, SHIFT_ALT)
    expect(result).toEqual({ x: 6, y: 6, width: 8, height: 8 })
  })

  it('alt with zero-length drag clamps to 1×1 centered at start', () => {
    const result = geometryFromDrag({ x: 5, y: 5 }, { x: 5, y: 5 }, ALT)
    expect(result).toEqual({ x: 5, y: 5, width: 1, height: 1 })
  })

  it('handles fractional coordinates', () => {
    const result = geometryFromDrag({ x: 1.5, y: 2.5 }, { x: 4.5, y: 6.5 }, NO_MODIFIERS)
    expect(result).toEqual({ x: 1.5, y: 2.5, width: 3, height: 4 })
  })
})
