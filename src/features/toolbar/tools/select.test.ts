import { createStore } from 'jotai'
import { describe, expect, it } from 'vitest'

import { isAnyGestureActiveAtom } from '@/store/atoms/gestures/registry'
import { marqueeDraftAtom, marqueeRectAtom } from '@/store/atoms/marquee-draft'
import { activeIconAtom } from '@/store/atoms/project'
import { selectedIdsAtom } from '@/store/atoms/selection'
import { deleteShapesCommand } from '@/store/commands/deleteShapes'
import { selectShapesCommand } from '@/store/commands/selectionCommands'
import { makeIcon, makeRect } from '@/test/fixtures/shapes'
import { countUndoSteps } from '@/test/history'
import {
  cancel,
  down,
  drag,
  dragStart,
  drive,
  hover,
  NO_MODS,
  pointer,
  up,
} from '@/test/toolEvents'

import { selectTool } from './select'

const a = makeRect({ id: 'a', x: 0, y: 0, width: 4, height: 4 })
const b = makeRect({ id: 'b', x: 10, y: 10, width: 4, height: 4 })
const locked = makeRect({ id: 'locked', x: 0, y: 6, width: 4, height: 4, locked: true })
const hidden = makeRect({ id: 'hidden', x: 6, y: 0, width: 4, height: 4, visible: false })

const SHIFT = { mods: { shift: true } }

function setup(selection: string[] = []) {
  const store = createStore()
  store.set(activeIconAtom, makeIcon([a, b, locked, hidden]))
  if (selection.length > 0) store.set(selectShapesCommand, selection)
  const tool = drive(selectTool, store)
  const entries = countUndoSteps(store)
  return { store, tool, newEntries: () => countUndoSteps(store) - entries }
}

describe('Select tool: idle', () => {
  it('starts idle, not busy, with the default threshold and cursor', () => {
    const { tool } = setup()

    expect(tool.state()).toEqual({ s: 'idle' })
    expect(selectTool.isBusy(tool.state())).toBe(false)
    expect(selectTool.dragThreshold(tool.state())).toBe(3)
    expect(selectTool.cursor(tool.state())).toBe('default')
    expect(selectTool.capturesKey(tool.state(), { key: 'ArrowLeft', mods: NO_MODS })).toBe(true)
    expect(selectTool.capturesKey(tool.state(), { key: 'Escape', mods: NO_MODS })).toBe(false)
  })

  it('idle ──down(empty)──► pressing-empty, holding pointer input only', () => {
    const { tool, store } = setup(['a'])

    tool.send(down([30, 30], SHIFT))

    expect(tool.state()).toEqual({ s: 'pressing-empty', origin: pointer([30, 30], SHIFT) })
    expect(selectTool.isBusy(tool.state())).toBe(true)
    expect(store.get(marqueeDraftAtom)).toBeNull()
  })

  it('idle ──down(shape)──► pressing-shape, holding pointer input only', () => {
    const { tool, store } = setup(['a'])

    tool.send(down([11, 11], { hit: { kind: 'shape', id: 'b' }, ...SHIFT }))

    expect(tool.state()).toEqual({
      s: 'pressing-shape',
      origin: pointer([11, 11], SHIFT),
      id: 'b',
    })
    expect(selectTool.isBusy(tool.state())).toBe(true)
    expect(store.get(selectedIdsAtom)).toEqual(['a'])
  })

  it('idle ──down(handle)──► pressing-handle, holding pointer input only', () => {
    const { tool, store } = setup(['a'])

    tool.send(down([4, 4], { hit: { kind: 'handle', position: 'se' } }))

    expect(tool.state()).toEqual({ s: 'pressing-handle', origin: pointer([4, 4]), handle: 'se' })
    expect(selectTool.isBusy(tool.state())).toBe(true)
    expect(store.get(selectedIdsAtom)).toEqual(['a'])
  })

  it('hover, leave, drag and up do nothing in idle', () => {
    const { tool, newEntries } = setup(['a'])
    const idle = tool.state()

    tool.send(hover([1, 1], { kind: 'shape', id: 'a' }))
    tool.send({ type: 'leave' })
    tool.send(drag([5, 5]))
    tool.send(up([5, 5]))
    tool.send(cancel())

    expect(tool.state()).toBe(idle)
    expect(newEntries()).toBe(0)
  })
})

describe('Select tool: pressing-empty', () => {
  it('S-02: ──up──► idle + clearSelection without Shift', () => {
    const { tool, store, newEntries } = setup(['a', 'b'])

    tool.send(down([30, 30]))
    tool.send(up([30, 30]))

    expect(tool.state()).toEqual({ s: 'idle' })
    expect(store.get(selectedIdsAtom)).toEqual([])
    expect(newEntries()).toBe(1)
  })

  it('S-02: with the selection already empty, the up writes no entry', () => {
    const { tool, newEntries } = setup()

    tool.send(down([30, 30]))
    tool.send(up([30, 30]))

    expect(newEntries()).toBe(0)
  })

  it('S-03: ──up──► idle, nothing committed with Shift at the down', () => {
    const { tool, store, newEntries } = setup(['a'])

    tool.send(down([30, 30], SHIFT))
    tool.send(up([30, 30]))

    expect(tool.state()).toEqual({ s: 'idle' })
    expect(store.get(selectedIdsAtom)).toEqual(['a'])
    expect(newEntries()).toBe(0)
  })

  it('S-06: ──drag-start──► marquee, Shift from the down, base selection read here', () => {
    const { tool, store } = setup(['a'])

    tool.send(down([20, 20], SHIFT))
    tool.send(dragStart([20, 20], [12, 12]))

    expect(tool.state()).toEqual({
      s: 'marquee',
      origin: pointer([20, 20], SHIFT),
      current: pointer([12, 12]),
      additive: true,
      base: ['a'],
    })
    expect(store.get(marqueeDraftAtom)).toMatchObject({
      startViewBox: { x: 20, y: 20 },
      current: { x: 12, y: 12 },
      additive: true,
      baseSelection: ['a'],
    })
  })

  it('S-06: Shift only after the down keeps the marquee plain', () => {
    const { tool } = setup(['a'])

    tool.send(down([20, 20]))
    tool.send(dragStart([20, 20], [12, 12], SHIFT))

    expect(tool.state()).toMatchObject({ s: 'marquee', additive: false, base: [] })
  })

  it('S-07: ──cancel──► idle, selection unchanged, no entry', () => {
    const { tool, store, newEntries } = setup(['a'])

    tool.send(down([30, 30]))
    tool.send(cancel('escape'))

    expect(tool.state()).toEqual({ s: 'idle' })
    expect(store.get(selectedIdsAtom)).toEqual(['a'])
    expect(newEntries()).toBe(0)
  })

  it('I11: a command between the down and drag-start is read at drag-start', () => {
    const { tool, store } = setup(['a'])

    tool.send(down([20, 20], SHIFT))
    store.set(selectShapesCommand, ['b'])

    expect(store.get(selectedIdsAtom)).toEqual(['b'])

    tool.send(dragStart([20, 20], [30, 30]))

    expect(tool.state()).toMatchObject({ s: 'marquee', base: ['b'] })
  })

  it('S-08: a press freezes nothing, so a command during it commits', () => {
    const { tool, store } = setup(['a', 'b'])

    tool.send(down([30, 30]))
    store.set(deleteShapesCommand, { ids: ['a'] })

    expect(store.get(isAnyGestureActiveAtom)).toBe(false)
    expect(store.get(activeIconAtom).shapes.map((s) => s.id)).not.toContain('a')
  })
})

describe('Select tool: marquee', () => {
  it('S-04: ──drag──► marquee, the rectangle follows the pointer', () => {
    const { tool, store } = setup()

    tool.send(down([20, 20]))
    tool.send(dragStart([20, 20], [16, 16]))
    tool.send(drag([9, 9]))

    expect(tool.state()).toMatchObject({ s: 'marquee', current: pointer([9, 9]) })
    expect(store.get(marqueeRectAtom)).toEqual({ x: 9, y: 9, width: 11, height: 11 })
  })

  it('S-04: the marquee does not freeze commands', () => {
    const { tool, store } = setup()

    tool.send(down([20, 20]))
    tool.send(dragStart([20, 20], [9, 9]))

    expect(store.get(marqueeDraftAtom)).not.toBeNull()
    expect(store.get(isAnyGestureActiveAtom)).toBe(false)
  })

  it('S-05: ──up──► idle + one selectShapes with every selectable hit at the release point', () => {
    const { tool, store, newEntries } = setup()

    tool.send(down([20, 20]))
    tool.send(dragStart([20, 20], [16, 16]))
    tool.send(drag([16, 16]))
    tool.send(up([-1, -1], { wasDrag: true }))

    expect(tool.state()).toEqual({ s: 'idle' })
    expect(store.get(marqueeDraftAtom)).toBeNull()
    expect(store.get(selectedIdsAtom)).toEqual(['a', 'b'])
    expect(newEntries()).toBe(1)
  })

  it('S-05: hidden and locked shapes are never selected', () => {
    const { tool, store } = setup()

    tool.send(down([-1, -1]))
    tool.send(dragStart([-1, -1], [11, 11]))
    tool.send(up([11, 11], { wasDrag: true }))

    expect(store.get(selectedIdsAtom)).toEqual(['a', 'b'])
  })

  it('S-06: an additive marquee commits the symmetric difference with the base', () => {
    const { tool, store } = setup(['a'])

    tool.send(down([-1, -1], SHIFT))
    tool.send(dragStart([-1, -1], [11, 11]))
    tool.send(up([11, 11], { wasDrag: true }))

    expect(store.get(selectedIdsAtom)).toEqual(['b'])
  })

  it.each(['escape', 'pointercancel', 'blur', 'deactivate'] as const)(
    'S-07: ──cancel(%s)──► idle, rectangle gone, selection unchanged, no entry',
    (reason) => {
      const { tool, store, newEntries } = setup(['a'])

      tool.send(down([20, 20]))
      tool.send(dragStart([20, 20], [9, 9]))
      tool.send(cancel(reason))

      expect(tool.state()).toEqual({ s: 'idle' })
      expect(store.get(marqueeDraftAtom)).toBeNull()
      expect(store.get(selectedIdsAtom)).toEqual(['a'])
      expect(newEntries()).toBe(0)
    },
  )
})
