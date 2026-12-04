import { createStore } from 'jotai'
import { describe, expect, it } from 'vitest'

import { canRedoAtom, canUndoAtom } from '@/store/atoms/history'
import { activeIconAtom } from '@/store/atoms/project'
import { selectedIdsAtom } from '@/store/atoms/selection'
import { makeIcon, makeRect } from '@/test/fixtures/shapes'
import { countUndoSteps } from '@/test/history'

import { addShapeCommand } from './addShape'
import { deleteShapesCommand } from './deleteShapes'
import { redoCommand, undoCommand } from './historyCommands'
import { moveSelectionCommand } from './moveSelection'
import {
  clearSelectionCommand,
  selectShapesCommand,
  toggleSelectionCommand,
} from './selectionCommands'

function makeStore() {
  const store = createStore()
  store.set(
    activeIconAtom,
    makeIcon([
      makeRect({ id: 'a', x: 0 }),
      makeRect({ id: 'b', x: 10 }),
      makeRect({ id: 'c', x: 20 }),
    ]),
  )
  return store
}

function xOf(store: ReturnType<typeof createStore>, id: string) {
  const shape = store.get(activeIconAtom).shapes.find((s) => s.id === id)
  if (!shape) throw new Error(`shape ${id} missing`)
  return shape.x
}

function expectOnlyTheUndoneMoveInHistory(store: ReturnType<typeof createStore>) {
  expect(store.get(canRedoAtom)).toBe(true)
  store.set(redoCommand)
  expect(xOf(store, 'a')).toBe(5)
  expect(store.get(canRedoAtom)).toBe(false)
  store.set(undoCommand)
  store.set(undoCommand)
  expect(store.get(selectedIdsAtom)).toEqual([])
  expect(store.get(canUndoAtom)).toBe(false)
}

function selectThenMoveThenUndo(store: ReturnType<typeof createStore>) {
  store.set(selectShapesCommand, ['a'])
  store.set(moveSelectionCommand, { ids: ['a'], dx: 5, dy: 0 })
  store.set(undoCommand)
}

describe('selection steps with an empty redo stack', () => {
  it('click-select is an undoable step', () => {
    const store = makeStore()

    store.set(selectShapesCommand, ['a'])

    expect(countUndoSteps(store)).toBe(1)
    store.set(undoCommand)
    expect(store.get(selectedIdsAtom)).toEqual([])
  })

  it('click-deselect is an undoable step', () => {
    const store = makeStore()
    store.set(selectShapesCommand, ['a'])

    store.set(clearSelectionCommand, undefined)

    expect(countUndoSteps(store)).toBe(2)
    store.set(undoCommand)
    expect(store.get(selectedIdsAtom)).toEqual(['a'])
  })

  it('selecting the already-selected shape creates no step', () => {
    const store = makeStore()
    store.set(selectShapesCommand, ['a'])

    store.set(selectShapesCommand, ['a'])

    expect(countUndoSteps(store)).toBe(1)
  })
})

describe('selection steps while redo is available', () => {
  it('clicking a shape after an undo keeps redo and pushes no entry', () => {
    const store = makeStore()
    selectThenMoveThenUndo(store)

    store.set(selectShapesCommand, ['b'])

    expect(store.get(selectedIdsAtom)).toEqual(['b'])
    expectOnlyTheUndoneMoveInHistory(store)
  })

  it('clicking empty canvas after an undo keeps redo and pushes no entry', () => {
    const store = makeStore()
    selectThenMoveThenUndo(store)

    store.set(clearSelectionCommand, undefined)

    expect(store.get(selectedIdsAtom)).toEqual([])
    expectOnlyTheUndoneMoveInHistory(store)
  })

  it('shift-click toggling after an undo keeps redo', () => {
    const store = makeStore()
    selectThenMoveThenUndo(store)

    store.set(toggleSelectionCommand, 'c')

    expect(store.get(selectedIdsAtom)).toEqual(['a', 'c'])
    expectOnlyTheUndoneMoveInHistory(store)
  })

  it('normalises the selection written while redo is available', () => {
    const store = makeStore()
    selectThenMoveThenUndo(store)

    store.set(selectShapesCommand, ['c', 'b', 'b', 'gone'])

    expect(store.get(selectedIdsAtom)).toEqual(['b', 'c'])
  })

  it('the next redo/undo pair behaves as if the clicks had not happened', () => {
    const store = makeStore()
    selectThenMoveThenUndo(store)
    store.set(selectShapesCommand, ['b'])
    store.set(clearSelectionCommand, undefined)

    store.set(redoCommand)
    expect(xOf(store, 'a')).toBe(5)
    expect(store.get(selectedIdsAtom)).toEqual(['a'])

    store.set(undoCommand)
    expect(xOf(store, 'a')).toBe(0)
    expect(store.get(selectedIdsAtom)).toEqual(['a'])

    store.set(undoCommand)
    expect(store.get(selectedIdsAtom)).toEqual([])
    expect(store.get(canUndoAtom)).toBe(false)
  })

  it('a click after redo is exhausted is a step again', () => {
    const store = makeStore()
    selectThenMoveThenUndo(store)
    store.set(redoCommand)

    store.set(selectShapesCommand, ['b'])

    expect(countUndoSteps(store)).toBe(3)
    store.set(undoCommand)
    expect(store.get(selectedIdsAtom)).toEqual(['a'])
  })

  it('an icon edit while redo is available still pushes one entry and clears redo', () => {
    const store = makeStore()
    selectThenMoveThenUndo(store)

    store.set(moveSelectionCommand, { ids: ['b'], dx: 1, dy: 0 })

    expect(store.get(canRedoAtom)).toBe(false)
    expect(countUndoSteps(store)).toBe(2)
  })
})

describe('combined commands stay one step', () => {
  it('creating a shape is one step restoring the previous selection, also with redo available', () => {
    const store = makeStore()
    selectThenMoveThenUndo(store)

    store.set(addShapeCommand, { id: 'new', type: 'rect', x: 0, y: 0, width: 4, height: 4 })

    expect(store.get(selectedIdsAtom)).toEqual(['new'])
    expect(store.get(canRedoAtom)).toBe(false)
    expect(countUndoSteps(store)).toBe(2)
    store.set(undoCommand)
    expect(store.get(activeIconAtom).shapes.map((s) => s.id)).toEqual(['a', 'b', 'c'])
    expect(store.get(selectedIdsAtom)).toEqual(['a'])
  })

  it('deleting shapes is one step restoring the shapes and their selection', () => {
    const store = makeStore()
    store.set(selectShapesCommand, ['a', 'b'])

    store.set(deleteShapesCommand, { ids: ['a', 'b'] })

    expect(countUndoSteps(store)).toBe(2)
    store.set(undoCommand)
    expect(store.get(activeIconAtom).shapes.map((s) => s.id)).toEqual(['a', 'b', 'c'])
    expect(store.get(selectedIdsAtom)).toEqual(['a', 'b'])
  })
})
