import { createStore } from 'jotai'
import { describe, expect, it } from 'vitest'

import { activeToolAtom } from '@/features/canvas/input/activeTool'
import { rectTool } from '@/features/toolbar/tools/rect'
import { selectTool } from '@/features/toolbar/tools/select'
import { activeGestureAtom } from '@/store/atoms/gestures/registry'

import { seedDraw } from './draw'
import { makeMarqueeDraft, seedMarquee } from './marquee'
import { seedMove } from './move'
import { seedNudge } from './nudge'
import { seedResize } from './resize'
import { makeRect } from './shapes'

describe('gesture fixtures: the seed is the active gesture', () => {
  it('seedMove', () => {
    const store = createStore()
    seedMove(store, { ids: ['a'], dx: 2, dy: 3 })
    expect(store.get(activeGestureAtom)).toEqual({
      kind: 'move',
      draft: { ids: ['a'], dx: 2, dy: 3 },
    })
  })

  it.each([selectTool, rectTool])('seedNudge in $id', (tool) => {
    const store = createStore()
    seedNudge(store, tool, { ids: ['a'], dx: 1, dy: 0 })
    expect(store.get(activeToolAtom)).toBe(tool.id)
    expect(store.get(activeGestureAtom)).toEqual({
      kind: 'nudge',
      draft: { ids: ['a'], dx: 1, dy: 0 },
    })
  })

  it('seedResize', () => {
    const store = createStore()
    const rect = { x: 0, y: 0, width: 8, height: 6 }
    seedResize(store, { a: rect })
    expect(store.get(activeGestureAtom)).toEqual({
      kind: 'resize',
      shapes: { a: makeRect({ id: 'a', ...rect }) },
    })
  })

  it('seedDraw', () => {
    const store = createStore()
    seedDraw(store, { x: 1, y: 2, width: 3, height: 4 })
    expect(store.get(activeToolAtom)).toBe('rect')
    expect(store.get(activeGestureAtom)).toMatchObject({
      kind: 'draw',
      shape: { x: 1, y: 2, width: 3, height: 4 },
    })
  })

  it('seedMarquee', () => {
    const store = createStore()
    seedMarquee(store, makeMarqueeDraft({ startViewBox: { x: 1, y: 1 }, current: { x: 5, y: 4 } }))
    expect(store.get(activeGestureAtom)).toEqual({
      kind: 'marquee',
      rect: { x: 1, y: 1, width: 4, height: 3 },
      previewIds: [],
      additive: false,
    })
  })

  it('a seed with null returns the tool to idle', () => {
    const store = createStore()
    seedDraw(store, { x: 1, y: 2, width: 3, height: 4 })
    seedDraw(store, null)
    expect(store.get(activeGestureAtom)).toBeNull()
  })
})
