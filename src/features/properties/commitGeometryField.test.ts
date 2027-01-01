import { createStore } from 'jotai'
import { describe, expect, it } from 'vitest'

import { DEFAULT_CORNERS } from '@/lib/geometry/corner-radius'
import { canUndoAtom } from '@/store/atoms/history'
import { activeIconAtom } from '@/store/atoms/project'
import { beginLiveEditAtom } from '@/store/commands/liveEdit'
import { resizeShapeCommand } from '@/store/commands/resizeShape'
import { selectShapesCommand } from '@/store/commands/selectionCommands'
import { seedMarquee } from '@/test/fixtures/marquee'
import { countUndoSteps } from '@/test/history'
import type { Icon } from '@/types/shapes'

import { commitGeometryFieldAtom } from './commitGeometryField'

const testDoc: Icon = {
  id: 'doc-test',
  name: 'Test',
  viewBox: [0, 0, 24, 24],
  shapes: [
    {
      id: 'r1',
      name: 'Rect 1',
      visible: true,
      locked: false,
      type: 'rect',
      x: 2,
      y: 3,
      width: 10,
      height: 8,
      corners: DEFAULT_CORNERS,
    },
    {
      id: 'r2',
      name: 'Rect 2',
      visible: true,
      locked: false,
      type: 'rect',
      x: 5,
      y: 7,
      width: 10,
      height: 12,
      corners: DEFAULT_CORNERS,
    },
  ],
}

function makeStore(doc: Icon = testDoc) {
  const store = createStore()
  store.set(activeIconAtom, doc)
  return store
}

describe('commitGeometryFieldAtom', () => {
  it('sets x on a single selected shape', () => {
    const store = makeStore()
    store.set(selectShapesCommand, ['r1'])

    store.set(commitGeometryFieldAtom, { field: 'x', value: 100 })

    const shape = store.get(activeIconAtom).shapes[0]
    expect(shape).toMatchObject({ id: 'r1', x: 100, y: 3, width: 10, height: 8 })
  })

  it('sets the field on all selected shapes (multi-selection)', () => {
    const store = makeStore()
    store.set(selectShapesCommand, ['r1', 'r2'])

    store.set(commitGeometryFieldAtom, { field: 'x', value: 42 })

    const shapes = store.get(activeIconAtom).shapes
    expect(shapes[0]).toMatchObject({ id: 'r1', x: 42 })
    expect(shapes[1]).toMatchObject({ id: 'r2', x: 42 })
  })

  it('preserves unrelated geometry fields', () => {
    const store = makeStore()
    store.set(selectShapesCommand, ['r1'])

    store.set(commitGeometryFieldAtom, { field: 'width', value: 20 })

    const shape = store.get(activeIconAtom).shapes[0]
    expect(shape).toMatchObject({ x: 2, y: 3, width: 20, height: 8 })
  })

  it('pushes exactly one undo entry', () => {
    const store = makeStore()
    store.set(selectShapesCommand, ['r1', 'r2'])

    store.set(commitGeometryFieldAtom, { field: 'y', value: 0 })

    expect(countUndoSteps(store)).toBe(2) // 1 for selection + 1 for geometry
    expect(store.get(canUndoAtom)).toBe(true)
  })

  it('does nothing when no shapes are selected', () => {
    const store = makeStore()
    const before = store.get(activeIconAtom)

    store.set(commitGeometryFieldAtom, { field: 'x', value: 100 })

    expect(store.get(activeIconAtom)).toBe(before)
  })

  it('commits while a marquee draft is active (blur during background click)', () => {
    const store = makeStore()
    store.set(selectShapesCommand, ['r1'])
    seedMarquee(store, {
      pointerId: 1,
      startScreen: { x: 0, y: 0 },
      startViewBox: { x: 0, y: 0 },
      current: { x: 0, y: 0 },
      additive: false,
      baseSelection: [],
    })

    store.set(commitGeometryFieldAtom, { field: 'x', value: 100 })

    expect(store.get(activeIconAtom).shapes[0]).toMatchObject({ id: 'r1', x: 100 })
  })

  it('is a no-op when the value is already current', () => {
    const store = makeStore()
    store.set(selectShapesCommand, ['r1'])
    const stackBefore = countUndoSteps(store)

    store.set(commitGeometryFieldAtom, { field: 'x', value: 2 })

    expect(countUndoSteps(store)).toBe(stackBefore)
  })

  it('does not share a Live Edit with a resize', () => {
    const store = makeStore()
    store.set(selectShapesCommand, ['r1'])
    const stackBefore = countUndoSteps(store)
    store.set(beginLiveEditAtom)

    store.set(commitGeometryFieldAtom, { field: 'width', value: 20 })
    store.set(resizeShapeCommand, {
      r2: { ...testDoc.shapes[1], x: 0, y: 0, width: 4, height: 4 },
    })

    expect(store.get(activeIconAtom).shapes).toMatchObject([
      { id: 'r1', width: 20 },
      { id: 'r2', width: 4 },
    ])
    expect(countUndoSteps(store)).toBe(stackBefore + 2)
  })
})
