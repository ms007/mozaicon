import { createStore } from 'jotai'
import { describe, expect, it } from 'vitest'

import { draftShapeAtom } from '@/store/atoms/draft'
import { canRedoAtom, canUndoAtom } from '@/store/atoms/history'
import { activeIconAtom, iconListAtom, projectAtom, shapeAtom } from '@/store/atoms/project'
import { selectedIdsAtom } from '@/store/atoms/selection'
import { makeIcon, makeProject, makeRect } from '@/test/fixtures/shapes'
import { countRedoSteps, countUndoSteps, seedRedoStep } from '@/test/history'
import { seedSelection } from '@/test/seedSelection'

import { addShapeCommand } from './addShape'
import { redoCommand, undoCommand } from './historyCommands'
import {
  addIconCommand,
  deleteIconCommand,
  renameIconCommand,
  switchIconCommand,
} from './iconCommands'

function makeStore(
  icons?: Parameters<typeof makeProject>[0],
  overrides?: Parameters<typeof makeProject>[1],
) {
  const store = createStore()
  store.set(projectAtom, makeProject(icons, overrides))
  return store
}

describe('addIconCommand', () => {
  it('appends a new icon and makes it active', () => {
    const store = makeStore()

    store.set(addIconCommand)

    const list = store.get(iconListAtom)
    expect(list).toHaveLength(2)
    expect(store.get(projectAtom).activeIconId).toBe(list[1].id)
  })

  it('assigns a default name using nextIconNumber', () => {
    const store = makeStore()

    store.set(addIconCommand)

    const list = store.get(iconListAtom)
    expect(list[1].name).toBe('Icon 1')
  })

  it('bumps nextIconNumber monotonically', () => {
    const store = makeStore()

    store.set(addIconCommand)
    store.set(addIconCommand)

    const project = store.get(projectAtom)
    expect(project.nextIconNumber).toBe(3)
    const list = store.get(iconListAtom)
    expect(list[1].name).toBe('Icon 1')
    expect(list[2].name).toBe('Icon 2')
  })

  it('never reuses a number after a delete', () => {
    const store = makeStore()

    store.set(addIconCommand)
    const firstAddedId = store.get(projectAtom).activeIconId
    expect(store.get(iconListAtom)[1].name).toBe('Icon 1')

    store.set(deleteIconCommand, firstAddedId)
    store.set(addIconCommand)

    const list = store.get(iconListAtom)
    expect(list[1].name).toBe('Icon 2')
  })

  it('undo after add neither removes the icon nor rewinds the number', () => {
    const store = makeStore()

    store.set(addIconCommand)
    store.set(undoCommand)
    store.set(addIconCommand)

    expect(store.get(iconListAtom).map((i) => i.name)).toEqual(['Test', 'Icon 1', 'Icon 2'])
    expect(store.get(projectAtom).nextIconNumber).toBe(3)
  })

  it('inherits viewBox from the previously active icon', () => {
    const customViewBox = makeIcon([], { id: 'custom', viewBox: [0, 0, 48, 48] })
    const store = makeStore([customViewBox])

    store.set(addIconCommand)

    const newIcon = store.get(activeIconAtom)
    expect(newIcon.viewBox).toEqual([0, 0, 48, 48])
  })

  it('creates an icon with no shapes', () => {
    const withShapes = makeIcon([makeRect()], { id: 'has-shapes' })
    const store = makeStore([withShapes])

    store.set(addIconCommand)

    expect(store.get(activeIconAtom).shapes).toEqual([])
  })

  it('clears the current selection', () => {
    const doc = makeIcon([makeRect({ id: 's1' })], { id: 'icon-a' })
    const store = makeStore([doc])
    seedSelection(store, ['s1'])

    store.set(addIconCommand)

    expect(store.get(selectedIdsAtom)).toEqual([])
  })

  it('pushes no history entry', () => {
    const store = makeStore()

    store.set(addIconCommand)

    expect(countUndoSteps(store)).toBe(0)
    expect(countRedoSteps(store)).toBe(0)
  })

  it('starts the new icon with no undo or redo', () => {
    const store = makeStore()
    seedRedoStep(store)

    store.set(addIconCommand)

    expect(store.get(canUndoAtom)).toBe(false)
    expect(store.get(canRedoAtom)).toBe(false)
  })

  it('leaves the previous icon’s redo intact', () => {
    const store = makeStore()
    const firstId = store.get(projectAtom).activeIconId
    seedRedoStep(store)

    store.set(addIconCommand)
    store.set(switchIconCommand, firstId)

    expect(store.get(canRedoAtom)).toBe(true)
  })

  it('is a no-op during an active gesture', () => {
    const store = makeStore()
    store.set(draftShapeAtom, makeRect({ id: '__draft__' }))

    store.set(addIconCommand)

    expect(store.get(iconListAtom)).toHaveLength(1)
    store.set(draftShapeAtom, null)
    expect(countUndoSteps(store)).toBe(0)
  })
})

describe('switchIconCommand', () => {
  it('switches the active icon', () => {
    const iconA = makeIcon([], { id: 'a', name: 'A' })
    const iconB = makeIcon([], { id: 'b', name: 'B' })
    const store = makeStore([iconA, iconB])

    store.set(switchIconCommand, 'b')

    expect(store.get(projectAtom).activeIconId).toBe('b')
    expect(store.get(activeIconAtom).name).toBe('B')
  })

  it('shows an empty selection in a target icon with nothing remembered', () => {
    const iconA = makeIcon([makeRect({ id: 's1' })], { id: 'a' })
    const iconB = makeIcon([], { id: 'b' })
    const store = makeStore([iconA, iconB])
    seedSelection(store, ['s1'])

    store.set(switchIconCommand, 'b')

    expect(store.get(selectedIdsAtom)).toEqual([])
  })

  it('pushes no history entry', () => {
    const iconA = makeIcon([], { id: 'a' })
    const iconB = makeIcon([], { id: 'b' })
    const store = makeStore([iconA, iconB])

    store.set(switchIconCommand, 'b')

    expect(countUndoSteps(store)).toBe(0)
    store.set(switchIconCommand, 'a')
    expect(countUndoSteps(store)).toBe(0)
  })

  it('clears no redo, neither the source’s nor the target’s', () => {
    const iconA = makeIcon([], { id: 'a' })
    const iconB = makeIcon([], { id: 'b' })
    const store = makeStore([iconA, iconB])
    seedRedoStep(store)
    store.set(switchIconCommand, 'b')
    seedRedoStep(store)

    store.set(switchIconCommand, 'a')
    expect(store.get(canRedoAtom)).toBe(true)
    store.set(switchIconCommand, 'b')
    expect(store.get(canRedoAtom)).toBe(true)
  })

  it('is a no-op when switching to the already active icon', () => {
    const iconA = makeIcon([], { id: 'a' })
    const store = makeStore([iconA])

    store.set(switchIconCommand, 'a')

    expect(countUndoSteps(store)).toBe(0)
  })

  it('is a no-op when target icon does not exist', () => {
    const store = makeStore()

    store.set(switchIconCommand, 'nonexistent')

    expect(countUndoSteps(store)).toBe(0)
  })

  it('undo after a switch does not switch back', () => {
    const iconA = makeIcon([], { id: 'a', name: 'A' })
    const iconB = makeIcon([], { id: 'b', name: 'B' })
    const store = makeStore([iconA, iconB])

    store.set(switchIconCommand, 'b')
    store.set(undoCommand)

    expect(store.get(projectAtom).activeIconId).toBe('b')
  })

  it('is a no-op during an active gesture', () => {
    const iconA = makeIcon([], { id: 'a' })
    const iconB = makeIcon([], { id: 'b' })
    const store = makeStore([iconA, iconB])
    store.set(draftShapeAtom, makeRect({ id: '__draft__' }))

    store.set(switchIconCommand, 'b')

    expect(store.get(projectAtom).activeIconId).toBe('a')
    store.set(draftShapeAtom, null)
    expect(countUndoSteps(store)).toBe(0)
  })
})

describe('renameIconCommand', () => {
  it('renames the target icon', () => {
    const iconA = makeIcon([], { id: 'a', name: 'Old Name' })
    const store = makeStore([iconA])

    store.set(renameIconCommand, { iconId: 'a', name: 'New Name' })

    expect(store.get(iconListAtom)[0].name).toBe('New Name')
  })

  it('pushes exactly one history entry', () => {
    const iconA = makeIcon([], { id: 'a', name: 'Old' })
    const store = makeStore([iconA])

    store.set(renameIconCommand, { iconId: 'a', name: 'New' })

    expect(countUndoSteps(store)).toBe(1)
  })

  it('undo restores the previous name', () => {
    const iconA = makeIcon([], { id: 'a', name: 'Old' })
    const store = makeStore([iconA])

    store.set(renameIconCommand, { iconId: 'a', name: 'New' })
    store.set(undoCommand)

    expect(store.get(iconListAtom)[0].name).toBe('Old')
  })

  it('redo restores the renamed value', () => {
    const iconA = makeIcon([], { id: 'a', name: 'Old' })
    const store = makeStore([iconA])

    store.set(renameIconCommand, { iconId: 'a', name: 'New' })
    store.set(undoCommand)
    store.set(redoCommand)

    expect(store.get(iconListAtom)[0].name).toBe('New')
  })

  it('is a no-op when name is unchanged', () => {
    const iconA = makeIcon([], { id: 'a', name: 'Same' })
    const store = makeStore([iconA])

    store.set(renameIconCommand, { iconId: 'a', name: 'Same' })

    expect(countUndoSteps(store)).toBe(0)
  })

  it('is a no-op when target icon does not exist', () => {
    const store = makeStore()

    store.set(renameIconCommand, { iconId: 'nonexistent', name: 'X' })

    expect(countUndoSteps(store)).toBe(0)
  })

  it('is a no-op during an active gesture', () => {
    const iconA = makeIcon([], { id: 'a', name: 'Old' })
    const store = makeStore([iconA])
    store.set(draftShapeAtom, makeRect({ id: '__draft__' }))

    store.set(renameIconCommand, { iconId: 'a', name: 'New' })

    expect(store.get(iconListAtom)[0].name).toBe('Old')
    store.set(draftShapeAtom, null)
    expect(countUndoSteps(store)).toBe(0)
  })

  it('clears the redo stack', () => {
    const iconA = makeIcon([], { id: 'a', name: 'Old' })
    const store = makeStore([iconA])
    seedRedoStep(store)
    expect(store.get(canRedoAtom)).toBe(true)

    store.set(renameIconCommand, { iconId: 'a', name: 'New' })

    expect(store.get(canRedoAtom)).toBe(false)
  })

  it('preserves selection through rename', () => {
    const iconA = makeIcon([makeRect({ id: 's1' })], { id: 'a', name: 'Old' })
    const store = makeStore([iconA])
    seedSelection(store, ['s1'])

    store.set(renameIconCommand, { iconId: 'a', name: 'New' })

    expect(store.get(selectedIdsAtom)).toEqual(['s1'])
  })
})

describe('deleteIconCommand', () => {
  it('removes the target icon', () => {
    const iconA = makeIcon([], { id: 'a', name: 'A' })
    const iconB = makeIcon([], { id: 'b', name: 'B' })
    const store = makeStore([iconA, iconB])

    store.set(deleteIconCommand, 'b')

    expect(store.get(iconListAtom)).toHaveLength(1)
    expect(store.get(iconListAtom)[0].id).toBe('a')
  })

  it('is a no-op when only one icon remains (>=1 invariant)', () => {
    const store = makeStore()

    store.set(deleteIconCommand, store.get(projectAtom).icons[0].id)

    expect(store.get(iconListAtom)).toHaveLength(1)
    expect(countUndoSteps(store)).toBe(0)
  })

  it('selects previous sibling when deleting the active icon', () => {
    const iconA = makeIcon([], { id: 'a', name: 'A' })
    const iconB = makeIcon([], { id: 'b', name: 'B' })
    const iconC = makeIcon([], { id: 'c', name: 'C' })
    const store = makeStore([iconA, iconB, iconC], { activeIconId: 'b' })

    store.set(deleteIconCommand, 'b')

    expect(store.get(projectAtom).activeIconId).toBe('a')
  })

  it('selects next sibling when deleting the first active icon', () => {
    const iconA = makeIcon([], { id: 'a', name: 'A' })
    const iconB = makeIcon([], { id: 'b', name: 'B' })
    const iconC = makeIcon([], { id: 'c', name: 'C' })
    const store = makeStore([iconA, iconB, iconC], { activeIconId: 'a' })

    store.set(deleteIconCommand, 'a')

    expect(store.get(projectAtom).activeIconId).toBe('b')
  })

  it('keeps the active icon unchanged when deleting a non-active icon', () => {
    const iconA = makeIcon([], { id: 'a', name: 'A' })
    const iconB = makeIcon([], { id: 'b', name: 'B' })
    const store = makeStore([iconA, iconB])

    store.set(deleteIconCommand, 'b')

    expect(store.get(projectAtom).activeIconId).toBe('a')
  })

  it('shows the successor’s empty selection when deleting the active icon', () => {
    const iconA = makeIcon([makeRect({ id: 's1' })], { id: 'a' })
    const iconB = makeIcon([], { id: 'b' })
    const store = makeStore([iconA, iconB])
    seedSelection(store, ['s1'])

    store.set(deleteIconCommand, 'a')

    expect(store.get(selectedIdsAtom)).toEqual([])
  })

  it('pushes no history entry', () => {
    const iconA = makeIcon([], { id: 'a' })
    const iconB = makeIcon([], { id: 'b' })
    const store = makeStore([iconA, iconB])

    store.set(deleteIconCommand, 'a')

    expect(countUndoSteps(store)).toBe(0)
    expect(countRedoSteps(store)).toBe(0)
  })

  it('undo cannot bring the deleted icon back', () => {
    const iconA = makeIcon([], { id: 'a', name: 'A' })
    const iconB = makeIcon([], { id: 'b', name: 'B' })
    const store = makeStore([iconA, iconB])

    store.set(deleteIconCommand, 'b')
    store.set(undoCommand)
    store.set(redoCommand)

    expect(store.get(iconListAtom).map((i) => i.id)).toEqual(['a'])
  })

  it('leaves the remaining icon’s redo intact', () => {
    const iconA = makeIcon([], { id: 'a' })
    const iconB = makeIcon([], { id: 'b' })
    const store = makeStore([iconA, iconB])
    seedRedoStep(store)
    expect(store.get(canRedoAtom)).toBe(true)

    store.set(deleteIconCommand, 'b')

    expect(store.get(canRedoAtom)).toBe(true)
  })

  it('discards the deleted icon’s history', () => {
    const iconA = makeIcon([], { id: 'a', name: 'A' })
    const iconB = makeIcon([], { id: 'b', name: 'B' })
    const store = makeStore([iconA, iconB], { activeIconId: 'b' })
    store.set(renameIconCommand, { iconId: 'b', name: 'B2' })
    seedRedoStep(store)

    store.set(deleteIconCommand, 'b')

    expect(store.get(projectAtom).activeIconId).toBe('a')
    expect(store.get(canUndoAtom)).toBe(false)
    expect(store.get(canRedoAtom)).toBe(false)
  })

  it('is a no-op when target icon does not exist', () => {
    const iconA = makeIcon([], { id: 'a' })
    const iconB = makeIcon([], { id: 'b' })
    const store = makeStore([iconA, iconB])

    store.set(deleteIconCommand, 'nonexistent')

    expect(store.get(iconListAtom)).toHaveLength(2)
    expect(countUndoSteps(store)).toBe(0)
  })

  it('is a no-op during an active gesture', () => {
    const iconA = makeIcon([], { id: 'a' })
    const iconB = makeIcon([], { id: 'b' })
    const store = makeStore([iconA, iconB])
    store.set(draftShapeAtom, makeRect({ id: '__draft__' }))

    store.set(deleteIconCommand, 'b')

    expect(store.get(iconListAtom)).toHaveLength(2)
    store.set(draftShapeAtom, null)
    expect(countUndoSteps(store)).toBe(0)
  })

  it('evicts atomFamily entries for the deleted icon’s shape IDs', () => {
    const iconA = makeIcon([makeRect({ id: 's1' })], { id: 'a' })
    const iconB = makeIcon([], { id: 'b' })
    const store = makeStore([iconA, iconB])

    expect(store.get(shapeAtom('s1'))).toBeDefined()

    store.set(deleteIconCommand, 'a')

    expect(store.get(shapeAtom('s1'))).toBeUndefined()
  })
})

describe('deleteIconCommand — successor edge cases', () => {
  it('selects previous sibling when deleting the last icon in the list', () => {
    const iconA = makeIcon([], { id: 'a', name: 'A' })
    const iconB = makeIcon([], { id: 'b', name: 'B' })
    const iconC = makeIcon([], { id: 'c', name: 'C' })
    const store = makeStore([iconA, iconB, iconC], { activeIconId: 'c' })

    store.set(deleteIconCommand, 'c')

    expect(store.get(projectAtom).activeIconId).toBe('b')
    expect(store.get(iconListAtom)).toHaveLength(2)
  })

  it('undo after deleting the active icon stays on the successor', () => {
    const iconA = makeIcon([], { id: 'a', name: 'A' })
    const iconB = makeIcon([], { id: 'b', name: 'B' })
    const store = makeStore([iconA, iconB], { activeIconId: 'b' })

    store.set(deleteIconCommand, 'b')
    expect(store.get(projectAtom).activeIconId).toBe('a')

    store.set(undoCommand)
    expect(store.get(projectAtom).activeIconId).toBe('a')
    expect(store.get(iconListAtom)).toHaveLength(1)
  })

  it('preserves selection when deleting a non-active icon', () => {
    const iconA = makeIcon([makeRect({ id: 's1' })], { id: 'a', name: 'A' })
    const iconB = makeIcon([], { id: 'b', name: 'B' })
    const store = makeStore([iconA, iconB])
    seedSelection(store, ['s1'])

    store.set(deleteIconCommand, 'b')

    expect(store.get(selectedIdsAtom)).toEqual(['s1'])
    expect(store.get(projectAtom).activeIconId).toBe('a')
  })

  it('works correctly when deleting down to exactly 2 → 1 icons', () => {
    const iconA = makeIcon([], { id: 'a', name: 'A' })
    const iconB = makeIcon([], { id: 'b', name: 'B' })
    const store = makeStore([iconA, iconB])

    store.set(deleteIconCommand, 'b')
    expect(store.get(iconListAtom)).toHaveLength(1)

    store.set(deleteIconCommand, 'a')
    expect(store.get(iconListAtom)).toHaveLength(1)
    expect(countUndoSteps(store)).toBe(0)
  })
})

describe('history roundtrip across icon switch', () => {
  it('undo stays inside the active icon and restores its own selection', () => {
    const shapeA = makeRect({ id: 'sa' })
    const iconA = makeIcon([shapeA], { id: 'a', name: 'A' })
    const iconB = makeIcon([], { id: 'b', name: 'B' })
    const store = makeStore([iconA, iconB])

    seedSelection(store, ['sa'])

    store.set(addShapeCommand, { type: 'rect', id: 'sb', x: 0, y: 0, width: 5, height: 5 })

    store.set(switchIconCommand, 'b')
    expect(store.get(projectAtom).activeIconId).toBe('b')
    expect(store.get(selectedIdsAtom)).toEqual([])

    store.set(addShapeCommand, { type: 'rect', id: 'sc', x: 0, y: 0, width: 5, height: 5 })
    expect(store.get(selectedIdsAtom)).toEqual(['sc'])

    store.set(undoCommand)
    expect(store.get(activeIconAtom).shapes).toHaveLength(0)
    expect(store.get(selectedIdsAtom)).toEqual([])
    expect(store.get(canUndoAtom)).toBe(false)

    store.set(undoCommand)
    expect(store.get(projectAtom).activeIconId).toBe('b')

    store.set(switchIconCommand, 'a')
    expect(store.get(activeIconAtom).shapes.map((s) => s.id)).toEqual(['sa', 'sb'])
    store.set(undoCommand)
    expect(store.get(activeIconAtom).shapes.map((s) => s.id)).toEqual(['sa'])
    expect(store.get(selectedIdsAtom)).toEqual(['sa'])
    expect(store.get(canUndoAtom)).toBe(false)
  })
})
