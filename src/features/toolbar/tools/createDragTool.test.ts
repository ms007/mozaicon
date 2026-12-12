import { createStore } from 'jotai'
import { describe, expect, it } from 'vitest'

import type { CanvasEvent } from '@/features/canvas/input/events'
import { isGestureActiveAtom } from '@/store/atoms/gesture'
import { DRAFT_SHAPE_ID } from '@/store/atoms/gestures/draw'
import { activeHistoryAtom } from '@/store/atoms/history'
import { activeIconAtom } from '@/store/atoms/project'
import { selectedIdsAtom } from '@/store/atoms/selection'
import { styleDefaultsAtom } from '@/store/atoms/style-defaults'
import { deleteShapesCommand } from '@/store/commands/deleteShapes'
import { selectShapesCommand } from '@/store/commands/selectionCommands'
import { seedNudge } from '@/test/fixtures/nudge'
import { makeIcon, makeRect } from '@/test/fixtures/shapes'
import { cancel, down, drag, dragStart, drive, hover, NO_MODS, up } from '@/test/toolEvents'

import { drawGestureOf } from './drawFragment'
import { rectConfig, rectTool } from './rect'
import { selectTool } from './select'

const STYLES = { fill: '#123456', stroke: '#abcdef', strokeWidth: 2 }

function setup() {
  const tool = rectTool
  const store = createStore()
  store.set(activeIconAtom, makeIcon([makeRect({ id: 'existing', x: 30, y: 30 })]))
  store.set(styleDefaultsAtom, STYLES)
  const driver = drive(tool, store, { oneShot: true })
  const shapes = () => store.get(activeIconAtom).shapes
  const entries = () => store.get(activeHistoryAtom).undo.length
  return { tool, store, ...driver, shapes, entries, draft: () => store.get(tool.draftAtom) }
}

function startDrawing(t: ReturnType<typeof setup>) {
  t.send(down([2, 3]))
  t.send(dragStart([2, 3], [4, 4]))
}

describe('createDragTool (rect): contract', () => {
  it('starts in idle, idle is the only state that is not busy', () => {
    const { tool, state, send } = setup()
    expect(state()).toEqual({ s: 'idle' })
    expect(tool.isBusy(state())).toBe(false)
    send(down([1, 1]))
    expect(tool.isBusy(state())).toBe(true)
  })

  it('keeps the tool id from its config and shows a crosshair in every state', () => {
    const { tool, state, send } = setup()
    expect(tool.id).toBe('rect')
    expect(tool.cursor(state())).toBe('crosshair')
    send(down([1, 1]))
    expect(tool.cursor(state())).toBe('crosshair')
  })

  it('asks for the 3 px drag threshold and captures arrow keys for the nudge fragment', () => {
    const { tool, state } = setup()
    expect(tool.dragThreshold(state())).toBe(3)
    expect(tool.capturesKey(state(), { key: 'ArrowLeft', mods: NO_MODS })).toBe(true)
    expect(tool.capturesKey(state(), { key: 'Enter', mods: NO_MODS })).toBe(false)
  })
})

describe('createDragTool (rect): idle', () => {
  it('idle → pressing on down, holding the pointer input only', () => {
    const t = setup()
    t.send(down([2, 3], { mods: { shift: true } }))
    expect(t.state()).toEqual({
      s: 'pressing',
      origin: {
        point: { x: 2, y: 3 },
        screen: { x: 20, y: 30 },
        mods: { shift: true, alt: false, meta: false, ctrl: false },
        pointerId: 1,
      },
    })
  })

  it('R-14: a down on an existing shape starts a press like empty canvas', () => {
    const t = setup()
    t.send(down([31, 31], { hit: { kind: 'shape', id: 'existing' } }))
    expect(t.state().s).toBe('pressing')
  })

  it.each<[string, CanvasEvent]>([
    ['hover', hover([1, 1], { kind: 'shape', id: 'existing' })],
    ['leave', { type: 'leave' }],
    ['drag', drag([5, 5])],
    ['up', up([5, 5])],
    ['cancel', cancel()],
    [
      'key-down',
      {
        type: 'key-down',
        key: 'ArrowLeft',
        repeat: false,
        mods: { shift: false, alt: false, meta: false, ctrl: false },
      },
    ],
  ])('H-03: idle stays idle on %s, without a draft or an entry', (_name, ev) => {
    const t = setup()
    const before = t.state()
    t.send(ev)
    expect(t.state()).toBe(before)
    expect(t.draft()).toBeNull()
    expect(t.entries()).toBe(0)
  })
})

describe('createDragTool (rect): pressing', () => {
  it('pressing shows no draft and does not freeze commands', () => {
    const t = setup()
    t.send(down([2, 3]))
    expect(t.draft()).toBeNull()
    expect(t.store.get(isGestureActiveAtom)).toBe(false)
  })

  it('R-05: up below the threshold commits a 4×4 rect at the press point, selected', () => {
    const t = setup()
    t.send(down([2, 3]))
    const result = t.send(up([2, 3]))

    expect(t.state()).toEqual({ s: 'idle' })
    expect(t.entries()).toBe(1)
    const added = t.shapes().at(-1)
    expect(added).toMatchObject({ type: 'rect', x: 2, y: 3, width: 4, height: 4, ...STYLES })
    expect(t.store.get(selectedIdsAtom)).toEqual([added?.id])
    expect(result.completed).toBe(true)
  })

  it('pressing → drawing on drag-start, origin from the down', () => {
    const t = setup()
    t.send(down([2, 3]))
    t.send(dragStart([2, 3], [6, 8]))
    expect(t.state()).toMatchObject({
      s: 'drawing',
      origin: { point: { x: 2, y: 3 } },
      current: { point: { x: 6, y: 8 } },
    })
  })

  it.each(['escape', 'pointercancel', 'deactivate', 'blur'] as const)(
    'R-09, R-10, R-11: cancel (%s) while pressing returns to idle and commits nothing',
    (reason) => {
      const t = setup()
      t.send(down([2, 3]))
      const result = t.send(cancel(reason))
      expect(t.state()).toEqual({ s: 'idle' })
      expect(t.shapes()).toHaveLength(1)
      expect(t.entries()).toBe(0)
      expect(result.completed).toBe(false)
    },
  )

  it('R-12: a second down while pressing changes nothing', () => {
    const t = setup()
    t.send(down([2, 3]))
    const before = t.state()
    t.send(down([9, 9], { pointerId: 2 }))
    expect(t.state()).toBe(before)
  })
})

describe('createDragTool (rect): drawing', () => {
  it('R-02: drawing shows a live draft with the commit styles, at least 1 unit, and freezes commands', () => {
    const t = setup()
    startDrawing(t)
    expect(t.draft()).toMatchObject({ type: 'rect', x: 2, y: 3, width: 2, height: 1, ...STYLES })
    expect(t.store.get(isGestureActiveAtom)).toBe(true)

    t.store.set(selectShapesCommand, ['existing'])
    expect(t.entries()).toBe(0)
  })

  it('drawing → drawing on drag, the draft follows the pointer', () => {
    const t = setup()
    startDrawing(t)
    t.send(drag([10, 9]))
    expect(t.state().s).toBe('drawing')
    expect(t.draft()).toMatchObject({ x: 2, y: 3, width: 8, height: 6 })
  })

  it('keeps the same draft object while the geometry does not change', () => {
    const t = setup()
    startDrawing(t)
    t.send(drag([10, 9]))
    const first = t.draft()
    t.send(drag([10, 9], { screen: [101, 90] }))
    expect(t.draft()).toBe(first)
  })

  it('R-03: Shift on a drag frame squares the draft', () => {
    const t = setup()
    startDrawing(t)
    t.send(drag([10, 5], { mods: { shift: true } }))
    expect(t.draft()).toMatchObject({ x: 2, y: 3, width: 8, height: 8 })
  })

  it('R-04: Alt on a drag frame centres the draft on the origin', () => {
    const t = setup()
    startDrawing(t)
    t.send(drag([5, 5], { mods: { alt: true } }))
    expect(t.draft()).toMatchObject({ x: -1, y: 1, width: 6, height: 4 })
  })

  it('R-06: up commits one addShape at the release point, the new shape selected', () => {
    const t = setup()
    startDrawing(t)
    t.send(drag([6, 6]))
    const result = t.send(up([10, 9], { wasDrag: true }))

    expect(t.state()).toEqual({ s: 'idle' })
    expect(t.draft()).toBeNull()
    expect(t.entries()).toBe(1)
    const added = t.shapes().at(-1)
    expect(added).toMatchObject({ type: 'rect', x: 2, y: 3, width: 8, height: 6, ...STYLES })
    expect(t.store.get(selectedIdsAtom)).toEqual([added?.id])
    expect(result.completed).toBe(true)
  })

  it('R-03 at the release: the modifiers of the up decide the committed geometry', () => {
    const t = setup()
    startDrawing(t)
    t.send(up([10, 5], { wasDrag: true, mods: { shift: true } }))
    expect(t.shapes().at(-1)).toMatchObject({ width: 8, height: 8 })
  })

  it.each(['escape', 'pointercancel', 'deactivate', 'blur'] as const)(
    'R-09, R-10, R-11: cancel (%s) while drawing clears the draft and commits nothing',
    (reason) => {
      const t = setup()
      startDrawing(t)
      t.send(drag([10, 9]))
      const result = t.send(cancel(reason))

      expect(t.state()).toEqual({ s: 'idle' })
      expect(t.draft()).toBeNull()
      expect(t.store.get(isGestureActiveAtom)).toBe(false)
      expect(t.shapes()).toHaveLength(1)
      expect(t.entries()).toBe(0)
      expect(result.completed).toBe(false)
    },
  )

  it('R-12: a second down while drawing changes nothing', () => {
    const t = setup()
    startDrawing(t)
    const before = t.state()
    t.send(down([9, 9], { pointerId: 2 }))
    expect(t.state()).toBe(before)
  })

  it('R-08: an up after a cancel commits nothing and keeps a one-shot tool active', () => {
    const t = setup()
    startDrawing(t)
    t.send(cancel())
    expect(t.send(up([10, 9], { wasDrag: true })).completed).toBe(false)
    expect(t.shapes()).toHaveLength(1)
  })

  it('R-08: a commit swallowed by another freezing draft keeps a one-shot tool active', () => {
    const t = setup()
    startDrawing(t)
    seedNudge(t.store, selectTool, { ids: ['existing'], dx: 1, dy: 0 })

    const result = t.send(up([10, 9], { wasDrag: true }))

    expect(t.state()).toEqual({ s: 'idle' })
    expect(t.shapes()).toHaveLength(1)
    expect(result.completed).toBe(false)
  })
})

describe('createDragTool (rect): I11', () => {
  it('a command between down and drag-start runs, and the gesture builds on the changed document', () => {
    const t = setup()
    t.store.set(selectShapesCommand, ['existing'])
    t.send(down([2, 3]))

    t.store.set(deleteShapesCommand, { ids: ['existing'] })
    expect(t.shapes()).toHaveLength(0)

    t.send(dragStart([2, 3], [6, 6]))
    t.send(up([6, 6], { wasDrag: true }))

    expect(t.shapes()).toHaveLength(1)
    expect(t.shapes()[0]).toMatchObject({ x: 2, y: 3, width: 4, height: 3 })
    expect(t.entries()).toBe(3)
  })

  it('style defaults changed during the press reach the draft and the commit', () => {
    const t = setup()
    t.send(down([2, 3]))
    t.store.set(styleDefaultsAtom, { ...STYLES, fill: '#ff0000' })
    t.send(dragStart([2, 3], [6, 6]))
    expect(t.draft()).toMatchObject({ fill: '#ff0000' })
    t.send(up([6, 6], { wasDrag: true }))
    expect(t.shapes().at(-1)).toMatchObject({ fill: '#ff0000' })
  })
})

describe('createDragTool (rect): drawGestureOf', () => {
  it('is null in pressing', () => {
    const t = setup()
    t.send(down([2, 3]))
    expect(drawGestureOf(rectConfig, t.state(), t.store.get)).toBeNull()
  })

  it('is a draw whose shape is the draft shape in drawing', () => {
    const t = setup()
    startDrawing(t)
    t.send(drag([7, 9], { mods: { shift: true } }))
    const gesture = drawGestureOf(rectConfig, t.state(), t.store.get)
    expect(gesture).toEqual({ kind: 'draw', shape: t.draft() })
    expect(gesture).toMatchObject({
      kind: 'draw',
      shape: { id: DRAFT_SHAPE_ID, x: 2, y: 3, width: 6, height: 6, fill: '#123456' },
    })
  })
})
