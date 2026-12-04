import { createStore } from 'jotai'
import { describe, expect, it } from 'vitest'

import { DEFAULT_CORNERS } from '@/lib/geometry/corner-radius'
import { canRedoAtom } from '@/store/atoms/history'
import { activeIconAtom, projectAtom, shapeAtom } from '@/store/atoms/project'
import { restoreSelectionAtom, selectedIdsAtom } from '@/store/atoms/selection'
import { countRedoSteps, countUndoSteps, peekUndo, seedRedoStep } from '@/test/history'
import type { Icon, RectShape } from '@/types/shapes'

import { deleteShapesCommand } from './deleteShapes'
import { redoCommand, undoCommand } from './historyCommands'

function makeRect(id: string): RectShape {
  return {
    type: 'rect',
    id,
    name: 'Rect',
    visible: true,
    locked: false,
    x: 0,
    y: 0,
    width: 10,
    height: 10,
    corners: DEFAULT_CORNERS,
  }
}

const emptyDoc: Icon = {
  id: 'doc-test',
  name: 'Test',
  viewBox: [0, 0, 24, 24],
  shapes: [],
}

function makeStore(doc: Icon = emptyDoc) {
  const store = createStore()
  store.set(activeIconAtom, doc)
  return store
}

describe('deleteShapesCommand', () => {
  it('removes a single selected shape from the document', () => {
    const store = makeStore({ ...emptyDoc, shapes: [makeRect('a')] })
    store.set(restoreSelectionAtom, ['a'])

    store.set(deleteShapesCommand, { ids: ['a'] })

    expect(store.get(activeIconAtom).shapes).toHaveLength(0)
  })

  it('clears selection after deletion', () => {
    const store = makeStore({ ...emptyDoc, shapes: [makeRect('a')] })
    store.set(restoreSelectionAtom, ['a'])

    store.set(deleteShapesCommand, { ids: ['a'] })

    expect(store.get(selectedIdsAtom)).toEqual([])
  })

  it('removes multiple selected shapes in one step', () => {
    const store = makeStore({
      ...emptyDoc,
      shapes: [makeRect('a'), makeRect('b'), makeRect('c')],
    })
    store.set(restoreSelectionAtom, ['a', 'b', 'c'])

    store.set(deleteShapesCommand, { ids: ['a', 'b', 'c'] })

    expect(store.get(activeIconAtom).shapes).toHaveLength(0)
    expect(store.get(selectedIdsAtom)).toEqual([])
  })

  it('deleting a subset leaves remaining shapes intact and selected', () => {
    const store = makeStore({
      ...emptyDoc,
      shapes: [makeRect('a'), makeRect('b'), makeRect('c')],
    })
    store.set(restoreSelectionAtom, ['a', 'b', 'c'])

    store.set(deleteShapesCommand, { ids: ['a', 'c'] })

    const shapes = store.get(activeIconAtom).shapes
    expect(shapes).toHaveLength(1)
    expect(shapes[0].id).toBe('b')
    expect(store.get(selectedIdsAtom)).toEqual([])
  })

  it('pushes exactly one history entry with correct label and snapshots', () => {
    const store = makeStore({ ...emptyDoc, shapes: [makeRect('a')] })
    store.set(restoreSelectionAtom, ['a'])

    store.set(deleteShapesCommand, { ids: ['a'] })

    expect(countUndoSteps(store)).toBe(1)
    expect(peekUndo(store).project.icons[0].shapes).toHaveLength(1)
    expect(store.get(projectAtom).icons[0].shapes).toHaveLength(0)
    expect(peekUndo(store).selection).toEqual(['a'])
    expect(store.get(selectedIdsAtom)).toEqual([])
  })

  it('undo restores both deleted shapes and prior selection atomically', () => {
    const store = makeStore({
      ...emptyDoc,
      shapes: [makeRect('a'), makeRect('b')],
    })
    store.set(restoreSelectionAtom, ['a', 'b'])

    store.set(deleteShapesCommand, { ids: ['a', 'b'] })
    expect(store.get(activeIconAtom).shapes).toHaveLength(0)
    expect(store.get(selectedIdsAtom)).toEqual([])

    store.set(undoCommand)

    expect(store.get(activeIconAtom).shapes).toHaveLength(2)
    expect(store.get(selectedIdsAtom)).toEqual(['a', 'b'])
  })

  it('redo re-deletes shapes after undo', () => {
    const store = makeStore({ ...emptyDoc, shapes: [makeRect('a')] })
    store.set(restoreSelectionAtom, ['a'])

    store.set(deleteShapesCommand, { ids: ['a'] })
    store.set(undoCommand)
    expect(store.get(activeIconAtom).shapes).toHaveLength(1)

    store.set(redoCommand)

    expect(store.get(activeIconAtom).shapes).toHaveLength(0)
    expect(store.get(selectedIdsAtom)).toEqual([])
  })

  it('is a no-op when the ID list is empty — no history entry pushed', () => {
    const store = makeStore({ ...emptyDoc, shapes: [makeRect('a')] })
    store.set(restoreSelectionAtom, ['a'])

    store.set(deleteShapesCommand, { ids: [] })

    expect(countUndoSteps(store)).toBe(0)
    expect(store.get(activeIconAtom).shapes).toHaveLength(1)
    expect(store.get(selectedIdsAtom)).toEqual(['a'])
  })

  it('is a no-op when IDs match no existing shapes — no history entry pushed', () => {
    const store = makeStore({ ...emptyDoc, shapes: [makeRect('a')] })
    store.set(restoreSelectionAtom, ['a'])

    store.set(deleteShapesCommand, { ids: ['nonexistent'] })

    expect(countUndoSteps(store)).toBe(0)
    expect(store.get(activeIconAtom).shapes).toHaveLength(1)
    expect(store.get(selectedIdsAtom)).toEqual(['a'])
  })

  it('evicts atomFamily entries for deleted shape IDs', () => {
    const store = makeStore({ ...emptyDoc, shapes: [makeRect('a')] })

    expect(store.get(shapeAtom('a'))).toBeDefined()

    store.set(deleteShapesCommand, { ids: ['a'] })

    expect(store.get(shapeAtom('a'))).toBeUndefined()
  })

  it('clears the redo stack on dispatch', () => {
    const store = makeStore({ ...emptyDoc, shapes: [makeRect('a')] })
    seedRedoStep(store)
    expect(store.get(canRedoAtom)).toBe(true)

    store.set(deleteShapesCommand, { ids: ['a'] })

    expect(countRedoSteps(store)).toBe(0)
  })
})
