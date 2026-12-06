import { createStore } from 'jotai'
import { describe, expect, it } from 'vitest'

import { draftShapeAtom } from '@/store/atoms/draft'
import { canRedoAtom, canUndoAtom } from '@/store/atoms/history'
import { activeIconAtom, projectAtom } from '@/store/atoms/project'
import { selectedIdsAtom } from '@/store/atoms/selection'
import { makeIcon, makeRect } from '@/test/fixtures/shapes'
import { countUndoSteps, peekUndo, seedRedoStep } from '@/test/history'
import { seedSelection } from '@/test/seedSelection'
import type { Icon, Shape } from '@/types/shapes'

import { createCommand } from './createCommand'

const shapeA = makeRect({ id: 'a', name: 'A' })
const shapeB = makeRect({ id: 'b', name: 'B', x: 10, y: 10 })

const emptyDoc = makeIcon()
const twoShapeDoc = makeIcon([shapeA, shapeB])

function makeStore(doc: Icon = emptyDoc) {
  const store = createStore()
  store.set(activeIconAtom, doc)
  return store
}

describe('createCommand', () => {
  it('writes the next document and records a history entry on change', () => {
    const renameCommand = createCommand<string>('Rename', (doc, name) => ({
      icon: { ...doc, name },
    }))
    const store = makeStore()

    store.set(renameCommand, 'Next')

    expect(store.get(activeIconAtom).name).toBe('Next')
    expect(countUndoSteps(store)).toBe(1)
    expect(peekUndo(store).icon.name).toBe('Test')
  })

  it('short-circuits when apply returns empty result (no-op on both axes)', () => {
    const noopCommand = createCommand<null>('Noop', () => ({}))
    const store = makeStore()
    const before = store.get(activeIconAtom)

    store.set(noopCommand, null)

    expect(store.get(activeIconAtom)).toBe(before)
    expect(store.get(canUndoAtom)).toBe(false)
  })

  it('clears the redo stack on every dispatch', () => {
    const bumpCommand = createCommand<null>('Bump', (doc) => ({
      icon: { ...doc, name: `${doc.name}!` },
    }))
    const store = makeStore()
    seedRedoStep(store)
    expect(store.get(canRedoAtom)).toBe(true)

    store.set(bumpCommand, null)

    expect(store.get(canRedoAtom)).toBe(false)
  })

  it('is a no-op during active gesture', () => {
    const renameCommand = createCommand<string>('Rename', (doc, name) => ({
      icon: { ...doc, name },
    }))
    const store = makeStore()
    store.set(draftShapeAtom, makeRect({ id: '__draft__', name: 'Draft' }))

    store.set(renameCommand, 'Next')

    expect(store.get(activeIconAtom).name).toBe('Test')
    expect(store.get(canUndoAtom)).toBe(false)
  })

  it('handles selection-only commands', () => {
    const selectCommand = createCommand<string[]>('Select', (_doc, ids) => ({
      selection: ids,
    }))
    const store = makeStore(twoShapeDoc)
    const project = store.get(projectAtom)

    store.set(selectCommand, ['a'])

    expect(store.get(selectedIdsAtom)).toEqual(['a'])
    expect(store.get(projectAtom)).toBe(project)
    expect(countUndoSteps(store)).toBe(1)
    const undone = peekUndo(store)
    expect(undone.selection).toEqual([])
    expect(undone.project).toBe(project)
  })

  it('handles combined commands (icon + selection)', () => {
    const addAndSelect = createCommand<Shape>('Add & Select', (doc, shape) => ({
      icon: { ...doc, shapes: [...doc.shapes, shape] },
      selection: [shape.id],
    }))
    const store = makeStore()

    store.set(addAndSelect, shapeA)

    expect(store.get(activeIconAtom).shapes).toHaveLength(1)
    expect(store.get(selectedIdsAtom)).toEqual(['a'])
    expect(countUndoSteps(store)).toBe(1)
    const undone = peekUndo(store)
    expect(undone.selection).toEqual([])
    expect(undone.icon.shapes).toEqual([])
  })

  it('is a no-op when selection resolves to same value after normalization', () => {
    const selectCommand = createCommand<string[]>('Select', (_doc, ids) => ({
      selection: ids,
    }))
    const store = makeStore(twoShapeDoc)
    seedSelection(store, ['a'])

    store.set(selectCommand, ['a'])

    expect(countUndoSteps(store)).toBe(0)
  })

  it('normalizes selection: dedup, z-order sort, drop stale ids', () => {
    const selectCommand = createCommand<string[]>('Select', (_doc, ids) => ({
      selection: ids,
    }))
    const store = makeStore(twoShapeDoc)

    store.set(selectCommand, ['b', 'a', 'a', 'nonexistent'])

    expect(store.get(selectedIdsAtom)).toEqual(['a', 'b'])
  })
})
