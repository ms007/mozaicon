import { createStore } from 'jotai'
import { describe, expect, it } from 'vitest'

import { canUndoAtom } from '@/store/atoms/history'
import { activeIconAtom } from '@/store/atoms/project'
import { selectedIdsAtom } from '@/store/atoms/selection'
import { selectShapesCommand } from '@/store/commands/selectionCommands'
import { makeIcon, makeRect } from '@/test/fixtures/shapes'
import { countUndoSteps } from '@/test/history'
import type { Icon } from '@/types/shapes'

import { undoCommand } from './historyCommands'
import { moveSelectionCommand, selectAndMoveCommand } from './moveSelection'

const testDoc = makeIcon([
  makeRect({ id: 'a', name: 'A', x: 0, y: 0, width: 5, height: 5 }),
  makeRect({ id: 'b', name: 'B', x: 10, y: 10, width: 5, height: 5 }),
  makeRect({ id: 'c', name: 'C', x: 20, y: 20, width: 5, height: 5 }),
])

function makeStore(doc: Icon = testDoc) {
  const store = createStore()
  store.set(activeIconAtom, doc)
  return store
}

describe('moveSelectionCommand', () => {
  it('translates a rect by dx, dy', () => {
    const store = makeStore()

    store.set(moveSelectionCommand, { ids: ['a'], dx: 5, dy: 3 })

    const doc = store.get(activeIconAtom)
    const shape = doc.shapes.find((s) => s.id === 'a')
    expect(shape).toBeDefined()
    expect(shape?.x).toBe(5)
    expect(shape?.y).toBe(3)
  })

  it('translates multiple shapes', () => {
    const store = makeStore()

    store.set(moveSelectionCommand, { ids: ['a', 'b'], dx: 2, dy: 2 })

    const doc = store.get(activeIconAtom)
    const a = doc.shapes.find((s) => s.id === 'a')
    const b = doc.shapes.find((s) => s.id === 'b')
    expect(a?.x).toBe(2)
    expect(a?.y).toBe(2)
    expect(b?.x).toBe(12)
    expect(b?.y).toBe(12)
  })

  it('does not modify shapes not in ids', () => {
    const store = makeStore()
    const before = store.get(activeIconAtom)

    store.set(moveSelectionCommand, { ids: ['a'], dx: 5, dy: 5 })

    const doc = store.get(activeIconAtom)
    const c = doc.shapes.find((s) => s.id === 'c')
    const cBefore = before.shapes.find((s) => s.id === 'c')
    expect(c).toBe(cBefore)
  })

  it('pushes a history entry labelled "Move selection"', () => {
    const store = makeStore()

    store.set(moveSelectionCommand, { ids: ['a'], dx: 1, dy: 1 })

    expect(countUndoSteps(store)).toBe(1)
  })

  it('is a no-op on empty ids', () => {
    const store = makeStore()

    store.set(moveSelectionCommand, { ids: [], dx: 5, dy: 5 })

    expect(store.get(canUndoAtom)).toBe(false)
  })

  it('is a no-op on zero delta', () => {
    const store = makeStore()

    store.set(moveSelectionCommand, { ids: ['a'], dx: 0, dy: 0 })

    expect(store.get(canUndoAtom)).toBe(false)
  })

  it('is a no-op when ids contain only non-existent shapes', () => {
    const store = makeStore()

    store.set(moveSelectionCommand, { ids: ['nonexistent', 'also-gone'], dx: 5, dy: 5 })

    expect(store.get(canUndoAtom)).toBe(false)
  })

  it('undo restores shape positions', () => {
    const store = makeStore()
    const before = store.get(activeIconAtom)

    store.set(moveSelectionCommand, { ids: ['a', 'b'], dx: 10, dy: 10 })
    store.set(undoCommand)

    expect(store.get(activeIconAtom)).toBe(before)
  })

  it('undo restores selection', () => {
    const store = makeStore()
    store.set(selectShapesCommand, ['a', 'b'])

    store.set(moveSelectionCommand, { ids: ['a', 'b'], dx: 5, dy: 5 })
    store.set(undoCommand)

    expect(store.get(selectedIdsAtom)).toEqual(['a', 'b'])
  })

  it('translates with negative delta', () => {
    const store = makeStore()

    store.set(moveSelectionCommand, { ids: ['b'], dx: -3, dy: -7 })

    const doc = store.get(activeIconAtom)
    const b = doc.shapes.find((s) => s.id === 'b')
    expect(b?.x).toBe(7)
    expect(b?.y).toBe(3)
  })

  it('translates with fractional delta', () => {
    const store = makeStore()

    store.set(moveSelectionCommand, { ids: ['a'], dx: 0.5, dy: 1.5 })

    const doc = store.get(activeIconAtom)
    const a = doc.shapes.find((s) => s.id === 'a')
    expect(a?.x).toBe(0.5)
    expect(a?.y).toBe(1.5)
  })

  it('quantizes the resulting position to 2 decimal places', () => {
    const store = makeStore()

    store.set(moveSelectionCommand, { ids: ['a'], dx: 1.2345, dy: 6.789 })

    const doc = store.get(activeIconAtom)
    const a = doc.shapes.find((s) => s.id === 'a')
    expect(a?.x).toBe(1.23)
    expect(a?.y).toBe(6.79)
  })
})

describe('selectAndMoveCommand', () => {
  it('moves the shapes and sets the selection as one undo step', () => {
    const store = makeStore()
    store.set(selectShapesCommand, ['b'])
    const before = store.get(activeIconAtom)
    const stepsBefore = countUndoSteps(store)

    store.set(selectAndMoveCommand, { ids: ['a'], dx: 4, dy: 6, selection: ['a'] })

    const a = store.get(activeIconAtom).shapes.find((s) => s.id === 'a')
    expect(a?.x).toBe(4)
    expect(a?.y).toBe(6)
    expect(store.get(selectedIdsAtom)).toEqual(['a'])
    expect(countUndoSteps(store)).toBe(stepsBefore + 1)

    store.set(undoCommand)

    expect(store.get(activeIconAtom)).toBe(before)
    expect(store.get(selectedIdsAtom)).toEqual(['b'])
  })

  it('is a no-op on zero delta when the selection is already set', () => {
    const store = makeStore()
    store.set(selectShapesCommand, ['a'])
    const before = store.get(activeIconAtom)
    const stepsBefore = countUndoSteps(store)

    store.set(selectAndMoveCommand, { ids: ['a'], dx: 0, dy: 0, selection: ['a'] })

    expect(store.get(activeIconAtom)).toBe(before)
    expect(store.get(selectedIdsAtom)).toEqual(['a'])
    expect(countUndoSteps(store)).toBe(stepsBefore)
  })

  it('is a no-op on empty ids when the selection is already set', () => {
    const store = makeStore()
    store.set(selectShapesCommand, ['a'])
    const before = store.get(activeIconAtom)
    const stepsBefore = countUndoSteps(store)

    store.set(selectAndMoveCommand, { ids: [], dx: 5, dy: 5, selection: ['a'] })

    expect(store.get(activeIconAtom)).toBe(before)
    expect(countUndoSteps(store)).toBe(stepsBefore)
  })

  it('is a selection-only step on zero delta with a new selection', () => {
    const store = makeStore()
    store.set(selectShapesCommand, ['b'])
    const before = store.get(activeIconAtom)
    const stepsBefore = countUndoSteps(store)

    store.set(selectAndMoveCommand, { ids: ['a'], dx: 0, dy: 0, selection: ['a'] })

    expect(store.get(activeIconAtom)).toBe(before)
    expect(store.get(selectedIdsAtom)).toEqual(['a'])
    expect(countUndoSteps(store)).toBe(stepsBefore + 1)

    store.set(undoCommand)

    expect(store.get(activeIconAtom)).toBe(before)
    expect(store.get(selectedIdsAtom)).toEqual(['b'])
  })
})
