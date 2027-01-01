import { describe, expect, it } from 'vitest'

import { makeIcon, makeRect } from '@/test/fixtures/shapes'

import { replaceShapes } from './replaceShapes'

const a = makeRect({ id: 'a', x: 1, fill: '#000' })
const b = makeRect({ id: 'b', x: 5 })

describe('replaceShapes', () => {
  it('replaces the whole stored shape, not only its geometry', () => {
    const override = makeRect({ id: 'a', x: 3, width: 20 })
    const icon = makeIcon([a, b])
    const next = replaceShapes(icon, { a: override })
    expect(next).toEqual({ ...icon, shapes: [override, b] })
    expect(next.shapes[0].fill).toBeUndefined()
  })

  it('rounds each override to two decimals', () => {
    const next = replaceShapes(makeIcon([a]), { a: { ...a, x: 2.001, width: 16.006 } })
    expect(next.shapes).toEqual([{ ...a, x: 2, width: 16.01 }])
  })

  it('keeps a shape without an override and an equal shape by reference', () => {
    const c = makeRect({ id: 'c' })
    const next = replaceShapes(makeIcon([a, b, c]), { a: { ...a, x: 9 }, b: { ...b, x: 5.001 } })
    expect(next.shapes[1]).toBe(b)
    expect(next.shapes[2]).toBe(c)
  })

  it.each([
    ['no overrides', {}],
    ['an unknown id', { missing: makeRect({ id: 'missing' }) }],
    ['overrides equal to the stored shapes', { a: { ...a }, b: { ...b } }],
  ])('returns the same icon for %s', (_name, overrides) => {
    const icon = makeIcon([a, b])
    expect(replaceShapes(icon, overrides)).toBe(icon)
  })
})
