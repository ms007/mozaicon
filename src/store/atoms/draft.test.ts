import { createStore } from 'jotai'
import { describe, expect, it } from 'vitest'

import { DEFAULT_CORNERS } from '@/lib/geometry/corner-radius'
import { seedMarquee } from '@/test/fixtures/marquee'
import type { RectShape } from '@/types/shapes'

import { cancelDraftAtom, draftShapeAtom } from './draft'
import { marqueeDraftAtom } from './marquee-draft'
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
    seedMarquee(store, {
      pointerId: 1,
      startScreen: { x: 0, y: 0 },
      startViewBox: { x: 0, y: 0 },
      current: { x: 10, y: 10 },
      additive: false,
      baseSelection: [],
    })
    store.set(resizeDraftAtom, { s1: { x: 0, y: 0, width: 20, height: 20 } })

    store.set(cancelDraftAtom)

    // The marquee and move drafts are derived from the Select tool, which a cancel event ends.
    expect(store.get(marqueeDraftAtom)).not.toBeNull()

    expect(store.get(draftShapeAtom)).toBeNull()
    expect(store.get(resizeDraftAtom)).toBeNull()
  })
})
