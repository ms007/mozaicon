import { createStore } from 'jotai'
import { describe, expect, it } from 'vitest'

import { seedDraw } from '@/test/fixtures/draw'

import { DRAFT_SHAPE_ID } from './draft'
import { drawToolDraftAtom } from './gestures/drawTool'

describe('drawToolDraftAtom', () => {
  it('starts null', () => {
    const store = createStore()
    expect(store.get(drawToolDraftAtom)).toBeNull()
  })

  it('derives the draft shape from the drawing state', () => {
    const store = createStore()
    seedDraw(store, { x: 2, y: 2, width: 8, height: 6 })
    expect(store.get(drawToolDraftAtom)).toMatchObject({
      id: DRAFT_SHAPE_ID,
      type: 'rect',
      x: 2,
      y: 2,
      width: 8,
      height: 6,
    })
  })

  it('is null again once the tool is back in idle', () => {
    const store = createStore()
    seedDraw(store, { x: 2, y: 2, width: 8, height: 6 })
    seedDraw(store, null)
    expect(store.get(drawToolDraftAtom)).toBeNull()
  })
})
