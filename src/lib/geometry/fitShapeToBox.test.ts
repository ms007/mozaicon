import fc from 'fast-check'
import { describe, expect, it } from 'vitest'

import { bboxOf } from '@/lib/svg/bbox'
import { makeRect } from '@/test/fixtures/shapes'

import { fitShapeToBox } from './fitShapeToBox'

const coord = fc.double({ min: -1000, max: 1000, noNaN: true })
const size = fc.oneof(fc.constant(0), fc.double({ min: 0, max: 1000, noNaN: true }))
const box = fc.record({ x: coord, y: coord, width: size, height: size })

describe('fitShapeToBox', () => {
  it('gives a rect the target box and leaves every other field unchanged', () => {
    const style = {
      fill: '#123456',
      strokeWidth: 2,
      corners: {
        radii: [1, 2, 3, 4] as [number, number, number, number],
        style: 'smooth' as const,
        smoothing: 60,
      },
    }
    fc.assert(
      fc.property(box, box, (from, to) => {
        const fitted = fitShapeToBox(makeRect({ ...style, ...from }), to)
        expect(bboxOf(fitted)).toEqual(to)
        expect(fitted).toEqual(makeRect({ ...style, ...to }))
      }),
    )
  })

  it.each([
    ['0 to 10', 10],
    ['0 to 0', 0],
  ])('takes width and height from %s', (_name, target) => {
    const flat = makeRect({ x: 1, y: 2, width: 0, height: 0 })
    const to = { x: 3, y: 4, width: target, height: target }
    expect(bboxOf(fitShapeToBox(flat, to))).toEqual(to)
  })

  it('ignores a flip, because a mirrored rect is the same rect', () => {
    const rect = makeRect({ x: 1, y: 2, width: 5, height: 6 })
    expect(fitShapeToBox(rect, bboxOf(rect), { x: true, y: true })).toEqual(rect)
  })

  it('does not change the shape it is given', () => {
    const rect = Object.freeze(makeRect())
    expect(fitShapeToBox(rect, { x: 1, y: 1, width: 1, height: 1 })).not.toBe(rect)
    expect(rect).toEqual(makeRect())
  })
})
