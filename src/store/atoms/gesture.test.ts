import { createStore } from 'jotai'
import { describe, expect, it } from 'vitest'

import { seedDraw } from '@/test/fixtures/draw'
import { seedMarquee } from '@/test/fixtures/marquee'
import { seedMove } from '@/test/fixtures/move'
import { seedResize } from '@/test/fixtures/resize'

import { isGestureActiveAtom } from './gesture'

const DRAW = { x: 2, y: 2, width: 8, height: 6 }

describe('isGestureActiveAtom', () => {
  it('returns false when no gesture is active', () => {
    const store = createStore()
    expect(store.get(isGestureActiveAtom)).toBe(false)
  })

  it('returns true when a draw draft is live', () => {
    const store = createStore()
    seedDraw(store, DRAW)
    expect(store.get(isGestureActiveAtom)).toBe(true)
  })

  it('returns true when resizeDraftAtom is set', () => {
    const store = createStore()
    seedResize(store, { shape1: { x: 0, y: 0, width: 10, height: 10 } })
    expect(store.get(isGestureActiveAtom)).toBe(true)
  })

  it('returns true when both a draw draft and resizeDraft are set', () => {
    const store = createStore()
    seedDraw(store, DRAW)
    seedResize(store, { shape1: { x: 0, y: 0, width: 10, height: 10 } })
    expect(store.get(isGestureActiveAtom)).toBe(true)
  })

  it('remains true when the draw draft is cleared but resizeDraft is active', () => {
    const store = createStore()
    seedDraw(store, DRAW)
    seedResize(store, { shape1: { x: 0, y: 0, width: 10, height: 10 } })
    seedDraw(store, null)
    expect(store.get(isGestureActiveAtom)).toBe(true)
  })

  it('returns false after resizeDraft is cleared', () => {
    const store = createStore()
    seedResize(store, { shape1: { x: 0, y: 0, width: 10, height: 10 } })
    seedResize(store, null)
    expect(store.get(isGestureActiveAtom)).toBe(false)
  })

  it('stays false when only marqueeDraftAtom is set (marquee does not block commands)', () => {
    const store = createStore()
    seedMarquee(store, {
      pointerId: 1,
      startScreen: { x: 0, y: 0 },
      startViewBox: { x: 0, y: 0 },
      current: { x: 5, y: 5 },
      additive: false,
      baseSelection: [],
    })
    expect(store.get(isGestureActiveAtom)).toBe(false)
  })

  it('returns true while the Select tool moves', () => {
    const store = createStore()
    seedMove(store, { ids: ['s1'], dx: 5, dy: 5 })
    expect(store.get(isGestureActiveAtom)).toBe(true)
  })

  it('returns false once the move ends', () => {
    const store = createStore()
    seedMove(store, { ids: ['s1'], dx: 5, dy: 5 })
    seedMove(store, null)
    expect(store.get(isGestureActiveAtom)).toBe(false)
  })

  it('returns false after the draw draft is cleared', () => {
    const store = createStore()
    seedDraw(store, DRAW)
    seedDraw(store, null)
    expect(store.get(isGestureActiveAtom)).toBe(false)
  })
})
