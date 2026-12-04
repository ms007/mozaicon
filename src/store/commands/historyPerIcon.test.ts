import { createStore } from 'jotai'
import { describe, expect, it } from 'vitest'

import { draftShapeAtom } from '@/store/atoms/draft'
import { canRedoAtom, canUndoAtom } from '@/store/atoms/history'
import { activeIconAtom, iconListAtom, projectAtom } from '@/store/atoms/project'
import { selectedIdsAtom } from '@/store/atoms/selection'
import { makeIcon, makeProject, makeRect } from '@/test/fixtures/shapes'
import { countRedoSteps, countUndoSteps } from '@/test/history'

import { createCommand } from './createCommand'
import { redoCommand, undoCommand } from './historyCommands'
import {
  addIconCommand,
  deleteIconCommand,
  renameIconCommand,
  switchIconCommand,
} from './iconCommands'
import { beginLiveEditAtom } from './liveEdit'
import { selectShapesCommand } from './selectionCommands'

const setWidthCommand = createCommand<number>('Set width', (icon, width) => ({
  icon: { ...icon, shapes: icon.shapes.map((s) => ({ ...s, width })) },
}))

function iconById(store: ReturnType<typeof createStore>, id: string) {
  const icon = store.get(projectAtom).icons.find((i) => i.id === id)
  if (!icon) throw new Error(`icon ${id} missing`)
  return icon
}

function widthIn(store: ReturnType<typeof createStore>, iconId: string) {
  return iconById(store, iconId).shapes[0].width
}

function makeStore() {
  const store = createStore()
  store.set(
    projectAtom,
    makeProject([
      makeIcon([makeRect({ id: 'ra', width: 1 })], { id: 'a', name: 'A' }),
      makeIcon([makeRect({ id: 'rb', width: 1 })], { id: 'b', name: 'B' }),
    ]),
  )
  return store
}

describe('undo history per icon', () => {
  it('undo in A reverts only A’s last edit, never B’s', () => {
    const store = makeStore()
    store.set(setWidthCommand, 2)
    store.set(switchIconCommand, 'b')
    store.set(setWidthCommand, 3)
    store.set(switchIconCommand, 'a')

    store.set(undoCommand)

    expect(store.get(projectAtom).activeIconId).toBe('a')
    expect(widthIn(store, 'a')).toBe(1)
    expect(widthIn(store, 'b')).toBe(3)
  })

  it('redo in A never changes B', () => {
    const store = makeStore()
    store.set(setWidthCommand, 2)
    store.set(undoCommand)
    store.set(switchIconCommand, 'b')
    store.set(setWidthCommand, 5)
    store.set(switchIconCommand, 'a')

    store.set(redoCommand)

    expect(widthIn(store, 'a')).toBe(2)
    expect(widthIn(store, 'b')).toBe(5)
  })

  it('keeps A’s redo across a switch to B and back', () => {
    const store = makeStore()
    store.set(setWidthCommand, 2)
    store.set(undoCommand)

    store.set(switchIconCommand, 'b')
    expect(store.get(canRedoAtom)).toBe(false)
    store.set(setWidthCommand, 9)
    store.set(switchIconCommand, 'a')

    expect(store.get(canRedoAtom)).toBe(true)
    store.set(redoCommand)
    expect(widthIn(store, 'a')).toBe(2)
  })

  it('switching icons is not an undo step', () => {
    const store = makeStore()

    store.set(switchIconCommand, 'b')

    expect(store.get(canUndoAtom)).toBe(false)
    store.set(switchIconCommand, 'a')
    expect(store.get(canUndoAtom)).toBe(false)
  })

  it('canUndoAtom / canRedoAtom reflect the active icon only', () => {
    const store = makeStore()
    store.set(setWidthCommand, 2)
    store.set(setWidthCommand, 3)
    store.set(undoCommand)
    expect(store.get(canUndoAtom)).toBe(true)
    expect(store.get(canRedoAtom)).toBe(true)

    store.set(switchIconCommand, 'b')

    expect(store.get(canUndoAtom)).toBe(false)
    expect(store.get(canRedoAtom)).toBe(false)
    expect(countUndoSteps(store)).toBe(0)

    store.set(switchIconCommand, 'a')
    expect(countUndoSteps(store)).toBe(1)
    expect(countRedoSteps(store)).toBe(1)
  })

  it('renaming an icon is one undo step in that icon', () => {
    const store = makeStore()

    store.set(renameIconCommand, { iconId: 'b', name: 'Bee' })

    expect(store.get(canUndoAtom)).toBe(false)
    store.set(switchIconCommand, 'b')
    expect(countUndoSteps(store)).toBe(1)
    store.set(undoCommand)
    expect(iconById(store, 'b').name).toBe('B')
    store.set(redoCommand)
    expect(iconById(store, 'b').name).toBe('Bee')
  })

  it('adding an icon is not an undo step; undo inside the new icon never removes it', () => {
    const store = makeStore()
    store.set(setWidthCommand, 2)

    store.set(addIconCommand)
    const addedId = store.get(projectAtom).activeIconId

    expect(store.get(canUndoAtom)).toBe(false)
    store.set(undoCommand)
    expect(store.get(iconListAtom)).toHaveLength(3)
    expect(store.get(projectAtom).activeIconId).toBe(addedId)
    expect(widthIn(store, 'a')).toBe(2)
  })

  it('deleting an icon is not an undo step and discards its history', () => {
    const store = makeStore()
    store.set(switchIconCommand, 'b')
    store.set(setWidthCommand, 4)
    store.set(switchIconCommand, 'a')
    store.set(setWidthCommand, 2)

    store.set(deleteIconCommand, 'b')

    expect(store.get(iconListAtom).map((i) => i.id)).toEqual(['a'])
    expect(countUndoSteps(store)).toBe(1)
    store.set(undoCommand)
    store.set(redoCommand)
    store.set(undoCommand)
    expect(store.get(iconListAtom).map((i) => i.id)).toEqual(['a'])
    expect(widthIn(store, 'a')).toBe(1)
  })

  it('deleting the active icon moves to the successor without an undo step', () => {
    const store = makeStore()
    store.set(setWidthCommand, 2)
    store.set(switchIconCommand, 'b')
    store.set(setWidthCommand, 3)

    store.set(deleteIconCommand, 'b')

    expect(store.get(projectAtom).activeIconId).toBe('a')
    expect(countUndoSteps(store)).toBe(1)
    store.set(undoCommand)
    expect(store.get(iconListAtom).map((i) => i.id)).toEqual(['a'])
    expect(widthIn(store, 'a')).toBe(1)
  })

  it('an open Live Edit commits into the icon it began in before a switch', () => {
    const store = makeStore()
    const end = store.set(beginLiveEditAtom)
    store.set(setWidthCommand, 7)

    store.set(switchIconCommand, 'b')
    end('revert')

    expect(widthIn(store, 'a')).toBe(7)
    expect(store.get(canUndoAtom)).toBe(false)
    store.set(switchIconCommand, 'a')
    expect(countUndoSteps(store)).toBe(1)
    store.set(undoCommand)
    expect(widthIn(store, 'a')).toBe(1)
    expect(widthIn(store, 'b')).toBe(1)
  })

  it('undo restores the selection that went with the icon’s entry', () => {
    const store = makeStore()
    store.set(selectShapesCommand, ['ra'])
    store.set(switchIconCommand, 'b')
    store.set(switchIconCommand, 'a')
    expect(store.get(selectedIdsAtom)).toEqual(['ra'])

    store.set(undoCommand)
    expect(store.get(selectedIdsAtom)).toEqual([])
    store.set(redoCommand)
    expect(store.get(selectedIdsAtom)).toEqual(['ra'])
  })

  it('undo/redo stay frozen while a gesture is in flight', () => {
    const store = makeStore()
    store.set(setWidthCommand, 2)
    store.set(setWidthCommand, 3)
    store.set(undoCommand)
    store.set(draftShapeAtom, makeRect({ id: '__draft__' }))

    expect(store.get(canUndoAtom)).toBe(false)
    expect(store.get(canRedoAtom)).toBe(false)
    store.set(undoCommand)
    store.set(redoCommand)
    store.set(switchIconCommand, 'b')

    expect(widthIn(store, 'a')).toBe(2)
    expect(store.get(activeIconAtom).id).toBe('a')
    store.set(draftShapeAtom, null)
    expect(countUndoSteps(store)).toBe(1)
    expect(countRedoSteps(store)).toBe(1)
  })
})

describe('selection memory per icon', () => {
  it('restores A’s selection after switching to B and back', () => {
    const store = makeStore()
    store.set(selectShapesCommand, ['ra'])
    store.set(switchIconCommand, 'b')
    expect(store.get(selectedIdsAtom)).toEqual([])

    store.set(selectShapesCommand, ['rb'])
    store.set(switchIconCommand, 'a')
    expect(store.get(selectedIdsAtom)).toEqual(['ra'])

    store.set(switchIconCommand, 'b')
    expect(store.get(selectedIdsAtom)).toEqual(['rb'])
  })

  it('drops remembered ids whose shapes no longer exist', () => {
    const store = createStore()
    store.set(
      projectAtom,
      makeProject([
        makeIcon([makeRect({ id: 'r1' }), makeRect({ id: 'r2' })], { id: 'a' }),
        makeIcon([], { id: 'b' }),
      ]),
    )
    store.set(selectShapesCommand, ['r1', 'r2'])
    store.set(switchIconCommand, 'b')
    store.set(projectAtom, (draft) => {
      const a = draft.icons.find((i) => i.id === 'a')
      if (a) a.shapes = a.shapes.filter((s) => s.id !== 'r2')
    })

    store.set(switchIconCommand, 'a')

    expect(store.get(selectedIdsAtom)).toEqual(['r1'])
  })

  it('a new icon starts with nothing selected and keeps the source’s selection', () => {
    const store = makeStore()
    store.set(selectShapesCommand, ['ra'])

    store.set(addIconCommand)
    expect(store.get(selectedIdsAtom)).toEqual([])

    store.set(switchIconCommand, 'a')
    expect(store.get(selectedIdsAtom)).toEqual(['ra'])
  })

  it('deleting the active icon restores the successor’s remembered selection', () => {
    const store = makeStore()
    store.set(selectShapesCommand, ['ra'])
    store.set(switchIconCommand, 'b')
    store.set(selectShapesCommand, ['rb'])

    store.set(deleteIconCommand, 'b')

    expect(store.get(projectAtom).activeIconId).toBe('a')
    expect(store.get(selectedIdsAtom)).toEqual(['ra'])
  })

  it('deleting an icon discards its remembered selection', () => {
    const store = makeStore()
    store.set(switchIconCommand, 'b')
    store.set(selectShapesCommand, ['rb'])
    store.set(switchIconCommand, 'a')
    store.set(deleteIconCommand, 'b')

    store.set(
      projectAtom,
      makeProject(
        [
          makeIcon([makeRect({ id: 'ra', width: 1 })], { id: 'a', name: 'A' }),
          makeIcon([makeRect({ id: 'rb', width: 1 })], { id: 'b', name: 'B' }),
        ],
        { activeIconId: 'a' },
      ),
    )
    store.set(switchIconCommand, 'b')

    expect(store.get(selectedIdsAtom)).toEqual([])
  })

  it('restoring a selection on switch is no undo step and clears no redo', () => {
    const store = makeStore()
    store.set(selectShapesCommand, ['ra'])
    store.set(setWidthCommand, 2)
    store.set(undoCommand)

    store.set(switchIconCommand, 'b')
    store.set(switchIconCommand, 'a')

    expect(store.get(selectedIdsAtom)).toEqual(['ra'])
    expect(countUndoSteps(store)).toBe(1)
    expect(countRedoSteps(store)).toBe(1)
  })

  it('renaming a non-active icon records its remembered selection', () => {
    const store = makeStore()
    store.set(selectShapesCommand, ['ra'])
    store.set(switchIconCommand, 'b')
    store.set(renameIconCommand, { iconId: 'a', name: 'A2' })
    store.set(switchIconCommand, 'a')

    store.set(undoCommand)

    expect(iconById(store, 'a').name).toBe('A')
    expect(store.get(selectedIdsAtom)).toEqual(['ra'])
  })
})
