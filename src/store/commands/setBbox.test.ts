import { createStore } from 'jotai'
import { describe, expect, it } from 'vitest'

import { bboxOf } from '@/lib/svg/bbox'
import { canUndoAtom, liveEditAtom } from '@/store/atoms/history'
import { activeIconAtom } from '@/store/atoms/project'
import { makeIcon, makeRect } from '@/test/fixtures/shapes'
import { countUndoSteps, peekUndo } from '@/test/history'

import { beginLiveEditAtom } from './liveEdit'
import { setBboxCommand } from './setBbox'

const a = makeRect({ id: 'a', x: 1, y: 2, width: 10, height: 6, fill: '#000', strokeWidth: 2 })
const b = makeRect({ id: 'b', x: 12, y: 12, width: 4, height: 4 })

function makeStore() {
  const store = createStore()
  store.set(activeIconAtom, makeIcon([a, b]))
  return store
}

function shapes(store: ReturnType<typeof makeStore>) {
  return store.get(activeIconAtom).shapes
}

describe('setBboxCommand', () => {
  it('fits each shape into its own target as one undo step', () => {
    const store = makeStore()

    store.set(setBboxCommand, {
      a: { x: 3, y: 4, width: 20, height: 8 },
      b: { x: 0, y: 1, width: 2, height: 3 },
    })

    expect(shapes(store)).toEqual([
      { ...a, x: 3, y: 4, width: 20, height: 8 },
      { ...b, x: 0, y: 1, width: 2, height: 3 },
    ])
    expect(countUndoSteps(store)).toBe(1)
    expect(peekUndo(store).icon.shapes).toEqual([a, b])
  })

  it('rounds the target to two decimals', () => {
    const store = makeStore()
    store.set(setBboxCommand, { a: { x: 2.001, y: 3.456, width: 16.006, height: 11.994 } })
    expect(bboxOf(shapes(store)[0])).toEqual({ x: 2, y: 3.46, width: 16.01, height: 11.99 })
  })

  it('keeps shapes without a target and shapes already in their target by reference', () => {
    const store = makeStore()
    const c = makeRect({ id: 'c' })
    store.set(activeIconAtom, makeIcon([a, b, c]))

    store.set(setBboxCommand, { a: { x: 0, y: 0, width: 1, height: 1 }, b: bboxOf(b) })

    expect(shapes(store)[1]).toBe(b)
    expect(shapes(store)[2]).toBe(c)
  })

  it.each([
    ['an empty payload', {}],
    ['an unknown id', { missing: { x: 0, y: 0, width: 1, height: 1 } }],
    ['the current boxes', { a: bboxOf(a), b: bboxOf(b) }],
  ])('is a no-op for %s', (_name, payload) => {
    const store = makeStore()
    const before = store.get(activeIconAtom)

    store.set(setBboxCommand, payload)

    expect(store.get(activeIconAtom)).toBe(before)
    expect(countUndoSteps(store)).toBe(0)
  })

  it('binds a Live Edit under the label "Set geometry"', () => {
    const store = makeStore()
    store.set(beginLiveEditAtom)
    store.set(setBboxCommand, { a: { ...bboxOf(a), width: 9 } })
    expect(store.get(liveEditAtom)?.label).toBe('Set geometry')
  })

  it('computes from the base in a Live Edit: W from 10 to 0 and back leaves no trace', () => {
    const store = makeStore()
    const base = store.get(activeIconAtom)
    const end = store.set(beginLiveEditAtom)

    for (const width of [9, 8, 7, 6, 5, 4, 3, 2, 1, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9]) {
      store.set(setBboxCommand, { a: { ...bboxOf(a), width } })
      expect(bboxOf(shapes(store)[0])).toEqual({ x: 1, y: 2, width, height: 6 })
    }
    store.set(setBboxCommand, { a: bboxOf(a) })
    end('commit')

    expect(store.get(activeIconAtom)).toBe(base)
    expect(store.get(canUndoAtom)).toBe(false)
  })
})
