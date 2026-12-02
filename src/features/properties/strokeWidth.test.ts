import { createStore } from 'jotai'
import { describe, expect, it } from 'vitest'

import { canUndoAtom } from '@/store/atoms/history'
import { activeIconAtom } from '@/store/atoms/project'
import { commitSelectionAtom } from '@/store/atoms/selection'
import type { Icon, RectShape } from '@/types/shapes'

import { commitStrokeWidthAtom } from './commitStrokeWidth'

const baseRect: RectShape = {
  id: 'r1',
  type: 'rect',
  name: 'Rect',
  visible: true,
  locked: false,
  x: 0,
  y: 0,
  width: 10,
  height: 8,
  corners: { radii: [0, 0, 0, 0], style: 'rounded', smoothing: 0 },
  stroke: '#000',
  strokeWidth: 2,
}

const testDoc: Icon = {
  id: 'doc-test',
  name: 'Test',
  viewBox: [0, 0, 24, 24],
  shapes: [baseRect, { ...baseRect, id: 'r2', strokeWidth: 3 }],
}

function makeStore(doc: Icon = testDoc) {
  const store = createStore()
  store.set(activeIconAtom, doc)
  return store
}

describe('commitStrokeWidthAtom', () => {
  it('sets strokeWidth on selected shapes and pushes one undo entry', () => {
    const store = makeStore()
    store.set(commitSelectionAtom, { ids: ['r1'], doc: testDoc })

    store.set(commitStrokeWidthAtom, 8)

    const shape = store.get(activeIconAtom).shapes[0]
    expect(shape.strokeWidth).toBe(8)
    expect(store.get(canUndoAtom)).toBe(true)
  })

  it('does nothing when no shapes are selected', () => {
    const store = makeStore()
    const before = store.get(activeIconAtom)

    store.set(commitStrokeWidthAtom, 8)

    expect(store.get(activeIconAtom)).toBe(before)
  })
})
