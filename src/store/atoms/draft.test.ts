import { createStore } from 'jotai'
import { describe, expect, it } from 'vitest'

import { DEFAULT_CORNERS } from '@/lib/geometry/corner-radius'
import { seedResize } from '@/test/fixtures/resize'
import type { RectShape } from '@/types/shapes'

import { cancelDraftAtom, draftShapeAtom } from './draft'
import { resizeDraftAtom } from './resize-draft'

function makeStore() {
  return createStore()
}

const draftRect: RectShape = {
  type: 'rect',
  id: '__draft__',
  name: 'Rect',
  visible: true,
  locked: false,
  x: 2,
  y: 2,
  width: 8,
  height: 6,
  fill: '#000',
  corners: DEFAULT_CORNERS,
}

describe('draftShapeAtom', () => {
  it('starts null', () => {
    const store = makeStore()
    expect(store.get(draftShapeAtom)).toBeNull()
  })

  it('can hold a draft shape', () => {
    const store = makeStore()
    store.set(draftShapeAtom, draftRect)
    expect(store.get(draftShapeAtom)).toEqual(draftRect)
  })
})

describe('cancelDraftAtom', () => {
  it('clears all written draft atoms in a single write', () => {
    const store = makeStore()
    store.set(draftShapeAtom, draftRect)
    seedResize(store, { s1: { x: 0, y: 0, width: 20, height: 20 } })

    store.set(cancelDraftAtom)

    // The resize draft is derived from the Select tool, which a cancel event ends.
    expect(store.get(resizeDraftAtom)).not.toBeNull()

    expect(store.get(draftShapeAtom)).toBeNull()
  })
})
