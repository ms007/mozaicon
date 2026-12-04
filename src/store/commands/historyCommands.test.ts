import { createStore } from 'jotai'
import { describe, expect, it } from 'vitest'

import { DEFAULT_CORNERS } from '@/lib/geometry/corner-radius'
import { draftShapeAtom } from '@/store/atoms/draft'
import { canRedoAtom, canUndoAtom } from '@/store/atoms/history'
import { activeIconAtom } from '@/store/atoms/project'
import { selectedIdsAtom } from '@/store/atoms/selection'
import { countRedoSteps, peekRedo } from '@/test/history'
import type { Icon } from '@/types/shapes'

import { createCommand } from './createCommand'
import { redoCommand, undoCommand } from './historyCommands'

const emptyDoc: Icon = {
  id: 'doc-test',
  name: 'A',
  viewBox: [0, 0, 24, 24],
  shapes: [],
}

const renameCommand = createCommand<string>('Rename', (doc, name) => ({
  icon: { ...doc, name },
}))

function makeStore() {
  const store = createStore()
  store.set(activeIconAtom, emptyDoc)
  return store
}

describe('undoCommand', () => {
  it('restores the previous document and moves the entry onto the redo stack', () => {
    const store = makeStore()
    store.set(renameCommand, 'B')

    store.set(undoCommand)

    expect(store.get(activeIconAtom).name).toBe('A')
    expect(store.get(canUndoAtom)).toBe(false)
    expect(store.get(canRedoAtom)).toBe(true)
    expect(countRedoSteps(store)).toBe(1)
    expect(peekRedo(store).icon.name).toBe('B')
  })

  it('is a no-op when the undo stack is empty', () => {
    const store = makeStore()
    const before = store.get(activeIconAtom)

    store.set(undoCommand)

    expect(store.get(activeIconAtom)).toBe(before)
    expect(store.get(canUndoAtom)).toBe(false)
    expect(store.get(canRedoAtom)).toBe(false)
  })

  it('peels entries one at a time', () => {
    const store = makeStore()
    store.set(renameCommand, 'B')
    store.set(renameCommand, 'C')

    store.set(undoCommand)
    expect(store.get(activeIconAtom).name).toBe('B')

    store.set(undoCommand)
    expect(store.get(activeIconAtom).name).toBe('A')
  })

  it('restores selection on undo', () => {
    const selectCommand = createCommand<string[]>('Select', (_doc, ids) => ({
      selection: ids,
    }))
    const store = makeStore()
    store.set(activeIconAtom, {
      ...emptyDoc,
      shapes: [
        {
          id: 's1',
          name: 'S1',
          visible: true,
          locked: false,
          type: 'rect',
          x: 0,
          y: 0,
          width: 5,
          height: 5,
          corners: DEFAULT_CORNERS,
        },
      ],
    })
    store.set(selectCommand, ['s1'])

    store.set(undoCommand)

    expect(store.get(selectedIdsAtom)).toEqual([])
  })

  it('is a no-op during active gesture', () => {
    const store = makeStore()
    store.set(renameCommand, 'B')
    store.set(draftShapeAtom, {
      type: 'rect',
      id: '__draft__',
      name: 'Draft',
      visible: true,
      locked: false,
      x: 0,
      y: 0,
      width: 5,
      height: 5,
      corners: DEFAULT_CORNERS,
    })

    store.set(undoCommand)

    expect(store.get(activeIconAtom).name).toBe('B')
  })
})

describe('redoCommand', () => {
  it('reapplies the next entry and moves it back onto the undo stack', () => {
    const store = makeStore()
    store.set(renameCommand, 'B')
    store.set(undoCommand)

    store.set(redoCommand)

    expect(store.get(activeIconAtom).name).toBe('B')
    expect(store.get(canUndoAtom)).toBe(true)
    expect(store.get(canRedoAtom)).toBe(false)
  })

  it('is a no-op when the redo stack is empty', () => {
    const store = makeStore()
    store.set(renameCommand, 'B')
    const before = store.get(activeIconAtom)

    store.set(redoCommand)

    expect(store.get(activeIconAtom)).toBe(before)
    expect(store.get(canRedoAtom)).toBe(false)
  })

  it('restores selection on redo', () => {
    const selectCommand = createCommand<string[]>('Select', (_doc, ids) => ({
      selection: ids,
    }))
    const store = makeStore()
    store.set(activeIconAtom, {
      ...emptyDoc,
      shapes: [
        {
          id: 's1',
          name: 'S1',
          visible: true,
          locked: false,
          type: 'rect',
          x: 0,
          y: 0,
          width: 5,
          height: 5,
          corners: DEFAULT_CORNERS,
        },
      ],
    })
    store.set(selectCommand, ['s1'])
    store.set(undoCommand)

    store.set(redoCommand)

    expect(store.get(selectedIdsAtom)).toEqual(['s1'])
  })

  it('is a no-op during active gesture', () => {
    const store = makeStore()
    store.set(renameCommand, 'B')
    store.set(undoCommand)
    store.set(draftShapeAtom, {
      type: 'rect',
      id: '__draft__',
      name: 'Draft',
      visible: true,
      locked: false,
      x: 0,
      y: 0,
      width: 5,
      height: 5,
      corners: DEFAULT_CORNERS,
    })

    store.set(redoCommand)

    expect(store.get(activeIconAtom).name).toBe('A')
  })
})

describe('canUndoAtom / canRedoAtom', () => {
  it('canUndoAtom is false when stack is empty', () => {
    const store = makeStore()
    expect(store.get(canUndoAtom)).toBe(false)
  })

  it('canUndoAtom is true when stack is non-empty', () => {
    const store = makeStore()
    store.set(renameCommand, 'B')
    expect(store.get(canUndoAtom)).toBe(true)
  })

  it('canUndoAtom is false during active gesture even with stack', () => {
    const store = makeStore()
    store.set(renameCommand, 'B')
    store.set(draftShapeAtom, {
      type: 'rect',
      id: '__draft__',
      name: 'Draft',
      visible: true,
      locked: false,
      x: 0,
      y: 0,
      width: 5,
      height: 5,
      corners: DEFAULT_CORNERS,
    })
    expect(store.get(canUndoAtom)).toBe(false)
  })

  it('canRedoAtom is false during active gesture even with stack', () => {
    const store = makeStore()
    store.set(renameCommand, 'B')
    store.set(undoCommand)
    store.set(draftShapeAtom, {
      type: 'rect',
      id: '__draft__',
      name: 'Draft',
      visible: true,
      locked: false,
      x: 0,
      y: 0,
      width: 5,
      height: 5,
      corners: DEFAULT_CORNERS,
    })
    expect(store.get(canRedoAtom)).toBe(false)
  })
})
