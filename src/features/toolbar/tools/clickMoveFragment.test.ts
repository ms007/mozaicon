import { createStore } from 'jotai'
import { describe, expect, it } from 'vitest'

import type { Hit } from '@/features/canvas/input/events'
import type { CancelReason } from '@/features/canvas/input/events'
import { moveDraftAtom, moveDraftForShapeAtom } from '@/store/atoms/gestures/move'
import { isAnyGestureActiveAtom } from '@/store/atoms/gestures/registry'
import { activeIconAtom } from '@/store/atoms/project'
import { selectedIdsAtom } from '@/store/atoms/selection'
import { deleteShapesCommand } from '@/store/commands/deleteShapes'
import { selectShapesCommand } from '@/store/commands/selectionCommands'
import { toggleShapeVisibilityCommand } from '@/store/commands/toggleShapeVisibility'
import { seedNudge } from '@/test/fixtures/nudge'
import { makeIcon, makeRect } from '@/test/fixtures/shapes'
import { countUndoSteps, peekUndo } from '@/test/history'
import { seedSelection } from '@/test/seedSelection'
import { cancel, down, drag, dragStart, drive, hover, pointer, up } from '@/test/toolEvents'

import { moveGestureOf } from './clickMoveFragment'
import { rectTool } from './rect'
import { selectTool } from './select'

const a = makeRect({ id: 'a', x: 0, y: 0, width: 4, height: 4 })
const b = makeRect({ id: 'b', x: 10, y: 10, width: 4, height: 4 })
const c = makeRect({ id: 'c', x: 20, y: 0, width: 4, height: 4 })
const locked = makeRect({ id: 'locked', x: 0, y: 6, width: 4, height: 4, locked: true })

const SHIFT = { mods: { shift: true } }
const REASONS: CancelReason[] = ['escape', 'pointercancel', 'blur', 'deactivate']

const on = (id: string): { hit: Hit } => ({ hit: { kind: 'shape', id } })

function setup(selection: string[] = []) {
  const store = createStore()
  store.set(activeIconAtom, makeIcon([a, b, c, locked]))
  seedSelection(store, selection)
  const tool = drive(selectTool, store)
  const entries = countUndoSteps(store)
  const positions = () => store.get(activeIconAtom).shapes.map((s) => [s.x, s.y])
  return { store, tool, positions, newEntries: () => countUndoSteps(store) - entries }
}

type Setup = ReturnType<typeof setup>

function startMove({ tool }: Setup, id: string, opts: { shift?: boolean } = {}) {
  const mods = opts.shift ? SHIFT : {}
  tool.send(down([11, 11], { ...on(id), ...mods }))
  tool.send(dragStart([11, 11], [12, 11], { ...on(id), ...mods }))
}

const POSITIONS = [
  [0, 0],
  [10, 10],
  [20, 0],
  [0, 6],
]

describe('click and move: pressing-shape ──up──► idle + click semantics', () => {
  it('S-10: a click on an unselected shape selects it, one entry', () => {
    const { tool, store, newEntries } = setup(['a'])

    tool.send(down([11, 11], on('b')))
    tool.send(up([11, 11]))

    expect(tool.state()).toEqual({ s: 'idle' })
    expect(store.get(selectedIdsAtom)).toEqual(['b'])
    expect(newEntries()).toBe(1)
  })

  it('S-11: a click on the only selected shape commits nothing', () => {
    const { tool, store, newEntries } = setup(['b'])

    tool.send(down([11, 11], on('b')))
    tool.send(up([11, 11]))

    expect(store.get(selectedIdsAtom)).toEqual(['b'])
    expect(newEntries()).toBe(0)
  })

  it('S-11: a click on one shape of a multi-selection selects only that shape', () => {
    const { tool, store, newEntries } = setup(['a', 'b'])

    tool.send(down([11, 11], on('b')))
    tool.send(up([11, 11]))

    expect(store.get(selectedIdsAtom)).toEqual(['b'])
    expect(newEntries()).toBe(1)
  })

  it('S-12: Shift-click toggles an unselected shape in', () => {
    const { tool, store, newEntries } = setup(['a'])

    tool.send(down([11, 11], { ...on('b'), ...SHIFT }))
    tool.send(up([11, 11]))

    expect(store.get(selectedIdsAtom)).toEqual(['a', 'b'])
    expect(newEntries()).toBe(1)
  })

  it('S-12: Shift-click toggles a selected shape out, Shift read at the down', () => {
    const { tool, store, newEntries } = setup(['a', 'b'])

    tool.send(down([11, 11], { ...on('b'), ...SHIFT }))
    tool.send(up([11, 11]))

    expect(store.get(selectedIdsAtom)).toEqual(['a'])
    expect(newEntries()).toBe(1)
  })

  it('a press below the threshold freezes nothing and shows no draft', () => {
    const { tool, store } = setup(['a'])

    tool.send(down([11, 11], on('b')))

    expect(store.get(moveDraftAtom)).toBeNull()
    expect(store.get(isAnyGestureActiveAtom)).toBe(false)
    expect(store.get(selectedIdsAtom)).toEqual(['a'])
  })
})

describe('click and move: the pressed shape stops being selectable (S-15)', () => {
  it.each([
    [
      'deleted',
      (s: Setup) => {
        s.store.set(deleteShapesCommand, { ids: ['b'] })
      },
    ],
    [
      'hidden',
      (s: Setup) => {
        s.store.set(toggleShapeVisibilityCommand, { id: 'b' })
      },
    ],
    [
      'locked',
      (s: Setup) => {
        s.store.set(activeIconAtom, makeIcon([a, { ...b, locked: true }, c, locked]))
      },
    ],
  ])('%s during the press, the up commits nothing', (_name, change) => {
    const s = setup(['a'])
    s.tool.send(down([11, 11], on('b')))
    change(s)
    const selection = s.store.get(selectedIdsAtom)
    const entries = s.newEntries()

    s.tool.send(up([11, 11]))

    expect(s.tool.state()).toEqual({ s: 'idle' })
    expect(s.store.get(selectedIdsAtom)).toEqual(selection)
    expect(s.newEntries()).toBe(entries)
  })

  it('locked during the press, drag-start stays a press and the up does nothing', () => {
    const s = setup(['a'])
    s.tool.send(down([11, 11], on('b')))
    s.store.set(activeIconAtom, makeIcon([a, { ...b, locked: true }, c, locked]))
    const pressing = s.tool.state()

    s.tool.send(dragStart([11, 11], [20, 11], on('b')))

    expect(s.tool.state()).toBe(pressing)
    expect(s.store.get(moveDraftAtom)).toBeNull()

    s.tool.send(drag([30, 11]))
    s.tool.send(up([30, 11], { wasDrag: true }))

    expect(s.tool.state()).toEqual({ s: 'idle' })
    expect(s.store.get(selectedIdsAtom)).toEqual(['a'])
    expect(s.newEntries()).toBe(0)
  })

  it('deleted during the press, a cancel commits nothing', () => {
    const s = setup(['a'])
    s.tool.send(down([11, 11], on('b')))
    s.store.set(deleteShapesCommand, { ids: ['b'] })
    const selection = s.store.get(selectedIdsAtom)

    s.tool.send(cancel('escape'))

    expect(s.tool.state()).toEqual({ s: 'idle' })
    expect(s.store.get(selectedIdsAtom)).toEqual(selection)
    expect(s.newEntries()).toBe(1)
  })
})

describe('click and move: pressing-shape ──drag-start──► moving', () => {
  it('S-13: on a shape of a multi-selection, the whole selection moves and stays', () => {
    const s = setup(['a', 'b'])

    startMove(s, 'b')

    expect(s.tool.state()).toEqual({
      s: 'moving',
      origin: pointer([11, 11]),
      current: pointer([12, 11]),
      ids: ['a', 'b'],
      pending: null,
    })
    expect(s.store.get(moveDraftAtom)).toEqual({ ids: ['a', 'b'], dx: 1, dy: 0 })
    expect(s.store.get(selectedIdsAtom)).toEqual(['a', 'b'])
  })

  it('S-14: on an unselected shape, the pending selection shows and only it moves', () => {
    const s = setup(['a'])

    startMove(s, 'b')

    expect(s.tool.state()).toMatchObject({ s: 'moving', ids: ['b'], pending: ['b'] })
    expect(s.store.get(moveDraftAtom)).toEqual({ ids: ['b'], dx: 1, dy: 0, selection: ['b'] })
    expect(s.store.get(selectedIdsAtom)).toEqual(['b'])
  })

  it('S-14: with Shift, the pending selection toggles the shape in and moves it all', () => {
    const s = setup(['a'])

    startMove(s, 'b', { shift: true })

    expect(s.tool.state()).toMatchObject({ ids: ['a', 'b'], pending: ['a', 'b'] })
    expect(s.store.get(selectedIdsAtom)).toEqual(['a', 'b'])
  })

  it('S-14: locked shapes of the pending selection are left out of the move set', () => {
    const s = setup(['locked'])

    startMove(s, 'b', { shift: true })

    expect(s.tool.state()).toMatchObject({ ids: ['b'], pending: ['b', 'locked'] })
  })

  it('G-01: moving freezes commands', () => {
    const s = setup(['a'])

    startMove(s, 'b')

    expect(s.store.get(isAnyGestureActiveAtom)).toBe(true)
  })

  it('I11: a command between the down and drag-start is read at drag-start', () => {
    const s = setup(['a'])
    s.tool.send(down([11, 11], on('b')))
    s.store.set(selectShapesCommand, ['b', 'c'])

    s.tool.send(dragStart([11, 11], [12, 11], on('b')))

    expect(s.tool.state()).toMatchObject({ ids: ['b', 'c'], pending: null })
  })

  it('S-16: another gesture draft (a nudge) keeps the press a press', () => {
    const s = setup(['a'])
    s.tool.send(down([11, 11], on('b')))
    seedNudge(s.store, rectTool, { ids: ['a'], dx: 1, dy: 0 })
    const pressing = s.tool.state()

    s.tool.send(dragStart([11, 11], [12, 11], on('b')))

    expect(s.tool.state()).toBe(pressing)
    expect(s.store.get(moveDraftAtom)).toBeNull()
  })
})

describe('click and move: moving', () => {
  it('S-17: ──drag──► moving, the draft follows the pointer', () => {
    const s = setup(['b'])
    startMove(s, 'b')

    s.tool.send(drag([16, 14]))

    expect(s.store.get(moveDraftAtom)).toEqual({ ids: ['b'], dx: 5, dy: 3 })
    expect(s.store.get(moveDraftForShapeAtom('b'))).toEqual({ dx: 5, dy: 3 })
    expect(s.store.get(moveDraftForShapeAtom('a'))).toBeNull()
  })

  it('S-17: Shift on a pointer frame locks the dominant axis since the origin', () => {
    const s = setup(['b'])
    startMove(s, 'b')

    s.tool.send(drag([16, 14], SHIFT))
    expect(s.store.get(moveDraftAtom)).toMatchObject({ dx: 5, dy: 0 })

    s.tool.send(drag([13, 18], SHIFT))
    expect(s.store.get(moveDraftAtom)).toMatchObject({ dx: 0, dy: 7 })

    s.tool.send(drag([13, 18]))
    expect(s.store.get(moveDraftAtom)).toMatchObject({ dx: 2, dy: 7 })
  })

  it('S-18: ──up──► idle + one moveSelection at the exact release point', () => {
    const s = setup(['b'])
    startMove(s, 'b')
    s.tool.send(drag([14, 11]))

    s.tool.send(up([21, 13], { wasDrag: true }))

    expect(s.tool.state()).toEqual({ s: 'idle' })
    expect(s.store.get(moveDraftAtom)).toBeNull()
    expect(s.positions()[1]).toEqual([20, 12])
    expect(s.newEntries()).toBe(1)
  })

  it('S-18: the up uses Shift at the release', () => {
    const s = setup(['b'])
    startMove(s, 'b')

    s.tool.send(up([21, 13], { wasDrag: true, ...SHIFT }))

    expect(s.positions()[1]).toEqual([20, 10])
  })

  it('S-18: a move of the selection back to its origin commits nothing', () => {
    const s = setup(['b'])
    startMove(s, 'b')

    s.tool.send(up([11, 11], { wasDrag: true }))

    expect(s.positions()).toEqual(POSITIONS)
    expect(s.newEntries()).toBe(0)
  })

  it('S-18: a select-and-move commits one selectAndMove', () => {
    const s = setup(['a'])
    startMove(s, 'b')

    s.tool.send(up([21, 11], { wasDrag: true }))

    expect(s.positions()[1]).toEqual([20, 10])
    expect(s.store.get(selectedIdsAtom)).toEqual(['b'])
    expect(s.newEntries()).toBe(1)
    expect(peekUndo(s.store)).toMatchObject({ selection: ['a'] })
  })

  it('S-18: a select-and-move back to its origin is a pure selection step', () => {
    const s = setup(['a'])
    startMove(s, 'b')

    s.tool.send(up([11, 11], { wasDrag: true }))

    expect(s.positions()).toEqual(POSITIONS)
    expect(s.store.get(selectedIdsAtom)).toEqual(['b'])
    expect(s.newEntries()).toBe(1)
  })

  it('S-18: the move quantizes to 0.01', () => {
    const s = setup(['b'])
    startMove(s, 'b')

    s.tool.send(up([11 + 10 / 3, 11], { wasDrag: true }))

    expect(s.positions()[1]).toEqual([13.33, 10])
  })

  it('a press, hover or leave while moving changes nothing', () => {
    const s = setup(['b'])
    startMove(s, 'b')
    const moving = s.tool.state()

    s.tool.send(down([0, 0], on('a')))
    s.tool.send(hover([0, 0], { kind: 'shape', id: 'a' }))
    s.tool.send({ type: 'leave' })

    expect(s.tool.state()).toBe(moving)
    expect(selectTool.isBusy(moving)).toBe(true)
    expect(selectTool.cursor(moving)).toBe('default')
  })
})

describe('click and move: cancel', () => {
  it.each(REASONS)(
    'S-19, S-20: cancel (%s) below the threshold commits the pending selection as one step',
    (reason) => {
      const s = setup(['a'])
      s.tool.send(down([11, 11], on('b')))

      s.tool.send(cancel(reason))

      expect(s.tool.state()).toEqual({ s: 'idle' })
      expect(s.store.get(selectedIdsAtom)).toEqual(['b'])
      expect(s.positions()).toEqual(POSITIONS)
      expect(s.newEntries()).toBe(1)
      expect(peekUndo(s.store)).toMatchObject({ selection: ['a'] })
    },
  )

  it('S-19: cancel below the threshold with Shift commits the toggled-in selection', () => {
    const s = setup(['a'])
    s.tool.send(down([11, 11], { ...on('b'), ...SHIFT }))

    s.tool.send(cancel('escape'))

    expect(s.store.get(selectedIdsAtom)).toEqual(['a', 'b'])
  })

  it('S-19: cancel below the threshold on a selected shape commits nothing, never deselects', () => {
    const s = setup(['a', 'b'])
    s.tool.send(down([11, 11], { ...on('b'), ...SHIFT }))

    s.tool.send(cancel('escape'))

    expect(s.store.get(selectedIdsAtom)).toEqual(['a', 'b'])
    expect(s.newEntries()).toBe(0)
  })

  it.each(REASONS)(
    'S-19, S-20: cancel (%s) during a select-and-move drops the draft and commits the pending selection',
    (reason) => {
      const s = setup(['a'])
      startMove(s, 'b')
      s.tool.send(drag([21, 11]))

      s.tool.send(cancel(reason))

      expect(s.tool.state()).toEqual({ s: 'idle' })
      expect(s.store.get(moveDraftAtom)).toBeNull()
      expect(s.positions()).toEqual(POSITIONS)
      expect(s.store.get(selectedIdsAtom)).toEqual(['b'])
      expect(s.newEntries()).toBe(1)
      expect(peekUndo(s.store)).toMatchObject({ selection: ['a'] })
    },
  )

  it.each(REASONS)(
    'S-19, S-20: cancel (%s) during a move of the selection commits nothing',
    (reason) => {
      const s = setup(['b'])
      startMove(s, 'b')
      s.tool.send(drag([21, 11]))

      s.tool.send(cancel(reason))

      expect(s.store.get(moveDraftAtom)).toBeNull()
      expect(s.positions()).toEqual(POSITIONS)
      expect(s.store.get(selectedIdsAtom)).toEqual(['b'])
      expect(s.newEntries()).toBe(0)
    },
  )
})

describe('click and move: moveGestureOf', () => {
  it('is null in pressing-shape', () => {
    const { tool } = setup(['a'])
    tool.send(down([11, 11], on('b')))
    expect(moveGestureOf(tool.state())).toBeNull()
  })

  it('is a move with the Move Set, the offset and the pending selection in moving', () => {
    const s = setup(['a'])
    startMove(s, 'b')
    expect(moveGestureOf(s.tool.state())).toEqual({
      kind: 'move',
      draft: { ids: ['b'], dx: 1, dy: 0, selection: ['b'] },
    })
  })

  it('carries no selection when the pressed shape was already selected', () => {
    const s = setup(['a', 'b'])
    startMove(s, 'b')
    s.tool.send(drag([13, 14]))
    expect(moveGestureOf(s.tool.state())).toEqual({
      kind: 'move',
      draft: { ids: ['a', 'b'], dx: 2, dy: 3 },
    })
  })
})
