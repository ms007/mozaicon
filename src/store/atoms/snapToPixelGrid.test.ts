import { createStore } from 'jotai'
import { describe, expect, it } from 'vitest'

import { redoCommand, undoCommand } from '@/store/commands/historyCommands'
import { addIconCommand, switchIconCommand } from '@/store/commands/iconCommands'
import { selectShapesCommand } from '@/store/commands/selectionCommands'
import { makeIcon, makeRect } from '@/test/fixtures/shapes'

import { canRedoAtom, canUndoAtom } from './history'
import { activeIconAtom, projectAtom } from './project'
import { snapToPixelGridAtom } from './snapToPixelGrid'

describe('snapToPixelGridAtom', () => {
  it('is off by default', () => {
    expect(createStore().get(snapToPixelGridAtom)).toBe(false)
  })

  it('stays the same when the active icon changes', () => {
    const store = createStore()
    const first = store.get(projectAtom).activeIconId
    store.set(snapToPixelGridAtom, true)

    store.set(addIconCommand)
    expect(store.get(snapToPixelGridAtom)).toBe(true)

    store.set(switchIconCommand, first)
    expect(store.get(snapToPixelGridAtom)).toBe(true)
  })

  it('is left alone by undo and redo and creates no history entry', () => {
    const store = createStore()
    store.set(activeIconAtom, makeIcon([makeRect({ id: 'a' })]))
    store.set(selectShapesCommand, ['a'])

    store.set(snapToPixelGridAtom, true)
    expect(store.get(canRedoAtom)).toBe(false)

    store.set(undoCommand)
    expect(store.get(snapToPixelGridAtom)).toBe(true)
    expect(store.get(canUndoAtom)).toBe(false)

    store.set(snapToPixelGridAtom, false)
    store.set(redoCommand)
    expect(store.get(snapToPixelGridAtom)).toBe(false)
  })
})
