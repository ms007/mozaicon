import { createStore } from 'jotai'
import { describe, expect, it } from 'vitest'

import { draftShapeAtom } from '@/store/atoms/draft'
import { canRedoAtom, canUndoAtom } from '@/store/atoms/history'
import { activeIconAtom, projectAtom } from '@/store/atoms/project'
import { selectedIdsAtom } from '@/store/atoms/selection'
import { createCommand } from '@/store/commands/createCommand'
import { redoCommand, undoCommand } from '@/store/commands/historyCommands'
import {
  addIconCommand,
  deleteIconCommand,
  renameIconCommand,
  switchIconCommand,
} from '@/store/commands/iconCommands'
import { makeIcon, makeProject, makeRect } from '@/test/fixtures/shapes'
import { seedSelection } from '@/test/seedSelection'

import { beginLiveEditAtom } from './liveEdit'

const setWidthCommand = createCommand<number>('Set width', (icon, width, selection) => {
  const ids = new Set(selection)
  const shapes = icon.shapes.map((s) => (ids.has(s.id) && s.width !== width ? { ...s, width } : s))
  if (shapes.every((s, i) => s === icon.shapes[i])) return {}
  return { icon: { ...icon, shapes } }
})

const growByCommand = createCommand<number>('Grow by', (icon, delta, selection) => {
  const ids = new Set(selection)
  const shapes = icon.shapes.map((s) => {
    if (!ids.has(s.id)) return s
    const width = Math.max(0, s.width + delta)
    return width === s.width ? s : { ...s, width }
  })
  if (shapes.every((s, i) => s === icon.shapes[i])) return {}
  return { icon: { ...icon, shapes } }
})

const renameCommand = createCommand<string>('Rename', (icon, name) => ({
  icon: { ...icon, name },
}))

const widenAndSelectCommand = createCommand<string[]>('Set width', (icon, ids) => ({
  icon: { ...icon, shapes: icon.shapes.map((s) => ({ ...s, width: s.width + 1 })) },
  selection: ids,
}))

const a = makeRect({ id: 'a', width: 4 })
const b = makeRect({ id: 'b', width: 10, x: 12 })
const other = makeIcon([], { id: 'icon-other', name: 'Other' })

function makeStore() {
  const store = createStore()
  store.set(projectAtom, makeProject([makeIcon([a, b]), other]))
  seedSelection(store, ['a', 'b'])
  return store
}

function widths(store: ReturnType<typeof makeStore>) {
  return store.get(activeIconAtom).shapes.map((s) => s.width)
}

describe('Live Edit', () => {
  it('writes the document on every command while open', () => {
    const store = makeStore()
    store.set(beginLiveEditAtom)

    store.set(setWidthCommand, 5)
    expect(widths(store)).toEqual([5, 5])
    store.set(setWidthCommand, 6)
    expect(widths(store)).toEqual([6, 6])
  })

  it('commit after changes adds exactly one undo step; one undo restores the start', () => {
    const store = makeStore()
    const start = store.get(activeIconAtom)
    const end = store.set(beginLiveEditAtom)

    store.set(setWidthCommand, 5)
    store.set(setWidthCommand, 6)
    store.set(setWidthCommand, 7)
    end('commit')

    expect(widths(store)).toEqual([7, 7])
    expect(store.get(canUndoAtom)).toBe(true)
    store.set(undoCommand)
    expect(store.get(activeIconAtom)).toBe(start)
    expect(store.get(canUndoAtom)).toBe(false)
    store.set(redoCommand)
    expect(widths(store)).toEqual([7, 7])
  })

  it('commit with no net change adds no undo step', () => {
    const store = makeStore()
    const start = store.get(activeIconAtom)
    const end = store.set(beginLiveEditAtom)

    store.set(growByCommand, 3)
    store.set(growByCommand, 0)
    end('commit')

    expect(store.get(activeIconAtom)).toBe(start)
    expect(store.get(canUndoAtom)).toBe(false)
  })

  it('commit without any command adds no undo step', () => {
    const store = makeStore()
    const end = store.set(beginLiveEditAtom)

    end('commit')

    expect(store.get(canUndoAtom)).toBe(false)
  })

  it('revert restores the start and leaves undo and redo as they were', () => {
    const store = makeStore()
    store.set(renameCommand, 'One')
    store.set(renameCommand, 'Two')
    store.set(undoCommand)
    const start = store.get(activeIconAtom)

    const end = store.set(beginLiveEditAtom)
    store.set(setWidthCommand, 9)
    end('revert')

    expect(store.get(activeIconAtom)).toBe(start)
    expect(store.get(canRedoAtom)).toBe(true)
    store.set(redoCommand)
    expect(store.get(activeIconAtom).name).toBe('Two')
    store.set(undoCommand)
    store.set(undoCommand)
    expect(store.get(activeIconAtom).name).toBe('Test')
    expect(store.get(canUndoAtom)).toBe(false)
  })

  it('a committed Live Edit clears redo', () => {
    const store = makeStore()
    store.set(renameCommand, 'One')
    store.set(undoCommand)

    const end = store.set(beginLiveEditAtom)
    store.set(setWidthCommand, 9)
    end('commit')

    expect(store.get(canRedoAtom)).toBe(false)
  })

  it('a net-zero commit keeps redo', () => {
    const store = makeStore()
    store.set(renameCommand, 'One')
    store.set(undoCommand)

    const end = store.set(beginLiveEditAtom)
    store.set(growByCommand, 2)
    store.set(growByCommand, 0)
    end('commit')

    expect(store.get(canRedoAtom)).toBe(true)
  })

  it('a command with a different label commits the open Live Edit first and runs as its own step', () => {
    const store = makeStore()
    const start = store.get(activeIconAtom)
    const end = store.set(beginLiveEditAtom)
    store.set(setWidthCommand, 7)

    store.set(renameCommand, 'Renamed')
    store.set(setWidthCommand, 8)

    expect(store.get(activeIconAtom).name).toBe('Renamed')
    expect(widths(store)).toEqual([8, 8])
    store.set(undoCommand)
    expect(widths(store)).toEqual([7, 7])
    store.set(undoCommand)
    expect(widths(store)).toEqual([7, 7])
    expect(store.get(activeIconAtom).name).toBe('Test')
    store.set(undoCommand)
    expect(store.get(activeIconAtom)).toBe(start)
    expect(store.get(canUndoAtom)).toBe(false)
    end('revert')
    expect(store.get(activeIconAtom)).toBe(start)
  })

  it.each([
    [
      'add icon',
      (s: ReturnType<typeof makeStore>) => {
        s.set(addIconCommand)
      },
    ],
    [
      'rename icon',
      (s: ReturnType<typeof makeStore>) => {
        s.set(renameIconCommand, { iconId: 'icon-other', name: 'X' })
      },
    ],
    [
      'delete icon',
      (s: ReturnType<typeof makeStore>) => {
        s.set(deleteIconCommand, 'icon-other')
      },
    ],
    [
      'switch icon',
      (s: ReturnType<typeof makeStore>) => {
        s.set(switchIconCommand, 'icon-other')
      },
    ],
  ])('a project command (%s) commits the open Live Edit first, into its icon', (_name, run) => {
    const store = makeStore()
    const start = store.get(activeIconAtom)
    const end = store.set(beginLiveEditAtom)
    store.set(setWidthCommand, 7)

    run(store)
    end('revert')
    store.set(switchIconCommand, start.id)

    expect(widths(store)).toEqual([7, 7])
    store.set(undoCommand)
    expect(store.get(activeIconAtom)).toBe(start)
    expect(store.get(canUndoAtom)).toBe(false)
  })

  it('undo commits the open Live Edit first', () => {
    const store = makeStore()
    store.set(renameCommand, 'One')
    const afterRename = store.get(activeIconAtom)
    const end = store.set(beginLiveEditAtom)
    store.set(setWidthCommand, 7)

    store.set(undoCommand)

    expect(store.get(activeIconAtom)).toBe(afterRename)
    end('revert')
    expect(store.get(activeIconAtom)).toBe(afterRename)
    store.set(redoCommand)
    expect(widths(store)).toEqual([7, 7])
  })

  it('redo commits the open Live Edit first', () => {
    const store = makeStore()
    store.set(renameCommand, 'One')
    store.set(undoCommand)
    const end = store.set(beginLiveEditAtom)
    store.set(setWidthCommand, 7)

    store.set(redoCommand)

    expect(widths(store)).toEqual([7, 7])
    expect(store.get(canRedoAtom)).toBe(false)
    end('revert')
    expect(widths(store)).toEqual([7, 7])
    store.set(undoCommand)
    expect(widths(store)).toEqual([4, 10])
  })

  it('reports undo while an open Live Edit has changed the document', () => {
    const store = makeStore()
    const end = store.set(beginLiveEditAtom)
    expect(store.get(canUndoAtom)).toBe(false)

    store.set(setWidthCommand, 7)
    expect(store.get(canUndoAtom)).toBe(true)

    end('revert')
    expect(store.get(canUndoAtom)).toBe(false)
  })

  it('a second call of the end function is a no-op', () => {
    const store = makeStore()
    const end = store.set(beginLiveEditAtom)
    store.set(setWidthCommand, 7)
    end('commit')

    end('revert')

    expect(widths(store)).toEqual([7, 7])
    store.set(undoCommand)
    expect(widths(store)).toEqual([4, 10])
    expect(store.get(canUndoAtom)).toBe(false)
  })

  it('a stale end function cannot close a newer Live Edit', () => {
    const store = makeStore()
    const staleEnd = store.set(beginLiveEditAtom)
    store.set(setWidthCommand, 7)
    store.set(renameCommand, 'Renamed')

    const end = store.set(beginLiveEditAtom)
    store.set(setWidthCommand, 9)
    staleEnd('revert')
    staleEnd('commit')

    expect(widths(store)).toEqual([9, 9])
    store.set(setWidthCommand, 11)
    end('revert')
    expect(widths(store)).toEqual([7, 7])
    expect(store.get(activeIconAtom).name).toBe('Renamed')
  })

  it('a clamping command returns exactly to the start when the cumulative payload goes back', () => {
    const store = makeStore()
    const start = store.get(activeIconAtom)
    const end = store.set(beginLiveEditAtom)

    store.set(growByCommand, -6)
    expect(widths(store)).toEqual([0, 4])
    store.set(growByCommand, -2)
    expect(widths(store)).toEqual([2, 8])
    store.set(growByCommand, 0)

    expect(store.get(activeIconAtom)).toBe(start)
    end('commit')
    expect(store.get(canUndoAtom)).toBe(false)
  })

  it('computes every change from the start, so increment payloads cannot take part', () => {
    const store = makeStore()
    const end = store.set(beginLiveEditAtom)

    store.set(growByCommand, 1)
    store.set(growByCommand, 1)
    store.set(growByCommand, 1)
    end('commit')

    expect(widths(store)).toEqual([5, 11])
  })

  it('commands inside a Live Edit leave the selection unchanged', () => {
    const store = makeStore()
    seedSelection(store, ['a'])
    const end = store.set(beginLiveEditAtom)

    store.set(widenAndSelectCommand, ['b'])
    store.set(setWidthCommand, 6)

    expect(store.get(selectedIdsAtom)).toEqual(['a'])
    expect(widths(store)).toEqual([6, 10])
    end('commit')
    expect(store.get(selectedIdsAtom)).toEqual(['a'])
    store.set(undoCommand)
    expect(store.get(selectedIdsAtom)).toEqual(['a'])
    expect(widths(store)).toEqual([4, 10])
  })

  it('beginning a Live Edit while one is open commits the open one first', () => {
    const store = makeStore()
    store.set(beginLiveEditAtom)
    store.set(setWidthCommand, 7)

    const end = store.set(beginLiveEditAtom)
    store.set(setWidthCommand, 8)
    end('commit')

    store.set(undoCommand)
    expect(widths(store)).toEqual([7, 7])
    store.set(undoCommand)
    expect(widths(store)).toEqual([4, 10])
  })
  it('opens nothing during an Active Gesture, and its end function is a no-op', () => {
    const store = makeStore()
    store.set(draftShapeAtom, makeRect({ id: '__draft__', name: 'Draft' }))
    const end = store.set(beginLiveEditAtom)
    store.set(draftShapeAtom, null)

    store.set(setWidthCommand, 7)
    end('revert')

    expect(widths(store)).toEqual([7, 7])
  })
})
