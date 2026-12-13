import { createStore } from 'jotai'
import { describe, expect, it } from 'vitest'

import { redoCommand, undoCommand } from '@/store/commands/historyCommands'
import { addIconCommand, switchIconCommand } from '@/store/commands/iconCommands'
import { selectShapesCommand } from '@/store/commands/selectionCommands'
import { makeIcon, makeRect } from '@/test/fixtures/shapes'

import { designGridShownAtom, showDesignGridAtom } from './designGrid'
import { canRedoAtom, canUndoAtom } from './history'
import { activeIconAtom, projectAtom } from './project'

describe('showDesignGridAtom', () => {
  it('is off by default', () => {
    expect(createStore().get(showDesignGridAtom)).toBe(false)
  })

  it('stays the same when the active icon changes', () => {
    const store = createStore()
    const first = store.get(projectAtom).activeIconId
    store.set(showDesignGridAtom, true)

    store.set(addIconCommand)
    expect(store.get(showDesignGridAtom)).toBe(true)

    store.set(switchIconCommand, first)
    expect(store.get(showDesignGridAtom)).toBe(true)
  })

  it('is left alone by undo and redo and creates no history entry', () => {
    const store = createStore()
    store.set(activeIconAtom, makeIcon([makeRect({ id: 'a' })]))
    store.set(selectShapesCommand, ['a'])

    store.set(showDesignGridAtom, true)
    expect(store.get(canRedoAtom)).toBe(false)

    store.set(undoCommand)
    expect(store.get(showDesignGridAtom)).toBe(true)
    expect(store.get(canUndoAtom)).toBe(false)

    store.set(showDesignGridAtom, false)
    store.set(redoCommand)
    expect(store.get(showDesignGridAtom)).toBe(false)
  })
})

describe('designGridShownAtom', () => {
  function storeWith(viewBox: [number, number, number, number], show: boolean) {
    const store = createStore()
    store.set(activeIconAtom, { ...makeIcon([]), viewBox })
    store.set(showDesignGridAtom, show)
    return store
  }

  it('is false while the setting is off', () => {
    expect(storeWith([0, 0, 24, 24], false).get(designGridShownAtom)).toBe(false)
  })

  it('is true for a 0 0 24 24 viewBox while the setting is on', () => {
    expect(storeWith([0, 0, 24, 24], true).get(designGridShownAtom)).toBe(true)
  })

  it.each<[[number, number, number, number]]>([
    [[0, 0, 32, 32]],
    [[0, 0, 24, 16]],
    [[1, 0, 24, 24]],
    [[0, -1, 24, 24]],
  ])('is false for viewBox %j even while the setting is on', (viewBox) => {
    expect(storeWith(viewBox, true).get(designGridShownAtom)).toBe(false)
  })
})
