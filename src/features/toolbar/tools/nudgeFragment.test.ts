import { createStore } from 'jotai'
import { describe, expect, it } from 'vitest'

import { activeToolAtom, sendToTool, switchTool } from '@/features/canvas/input/activeTool'
import { toolStateAtom } from '@/features/canvas/input/applyTransition'
import { getToolById } from '@/features/toolbar/registry'
import { paintPreviewDraftAtom } from '@/store/atoms/gestures/paintPreview'
import { isFrozenAtom } from '@/store/atoms/gestures/registry'
import { activeIconAtom } from '@/store/atoms/project'
import { selectedIdsAtom } from '@/store/atoms/selection'
import { selectShapesCommand } from '@/store/commands/selectionCommands'
import { makeIcon, makeRect } from '@/test/fixtures/shapes'
import { nudgeDraftAtom } from '@/test/gestureViews'
import { countUndoSteps, peekUndo } from '@/test/history'
import { cancel, down, dragStart, drive, keyDown, keyUp, NO_MODS, up } from '@/test/toolEvents'
import type { Icon } from '@/types/shapes'

import { nudgeGestureOf } from './nudgeFragment'
import { rectTool } from './rect'
import { selectTool } from './select'
import type { AnyTool } from './types'

const testDoc = makeIcon([
  makeRect({ id: 'a', x: 0, y: 0, width: 5, height: 5 }),
  makeRect({ id: 'b', x: 10, y: 10, width: 5, height: 5 }),
])

const lockedDoc = makeIcon([
  makeRect({ id: 'a', x: 0, y: 0, width: 5, height: 5 }),
  makeRect({ id: 'b', x: 10, y: 10, width: 5, height: 5, locked: true }),
])

const hiddenDoc = makeIcon([
  makeRect({ id: 'a', x: 0, y: 0, width: 5, height: 5 }),
  makeRect({ id: 'b', x: 10, y: 10, width: 5, height: 5, visible: false }),
])

const allLockedDoc = makeIcon([
  makeRect({ id: 'a', x: 0, y: 0, width: 5, height: 5, locked: true }),
  makeRect({ id: 'b', x: 10, y: 10, width: 5, height: 5, locked: true }),
])

const SHIFT = { mods: { shift: true } }
const ALT = { mods: { alt: true } }

describe.each([
  ['select', selectTool as AnyTool],
  ['rect', rectTool as AnyTool],
])('nudge fragment in the %s tool', (_name, tool) => {
  function setup(selectedIds: string[] = ['a'], doc: Icon = testDoc) {
    const store = createStore()
    store.set(activeIconAtom, doc)
    if (selectedIds.length > 0) store.set(selectShapesCommand, selectedIds)
    switchTool(store, tool.id)
    const entries = countUndoSteps(store)
    const driver = drive(tool, store)
    // The keyboard router hands a key over only when the tool captures it.
    const send = (ev: Parameters<typeof driver.send>[0]) => {
      if (ev.type === 'key-down' || ev.type === 'key-up') {
        if (!tool.capturesKey(driver.state(), ev)) return
      }
      driver.send(ev)
    }
    const shape = (id: string) => store.get(activeIconAtom).shapes.find((s) => s.id === id)
    return {
      store,
      send,
      state: driver.state,
      shape,
      newEntries: () => countUndoSteps(store) - entries,
    }
  }

  function tap(send: ReturnType<typeof setup>['send'], key: string, opts = {}) {
    send(keyDown(key, opts))
    send(keyUp(key, opts))
  }

  it('K-06: moves a shape by 1 unit on a single ArrowRight tap', () => {
    const t = setup()

    tap(t.send, 'ArrowRight')

    expect(t.shape('a')).toMatchObject({ x: 1, y: 0 })
  })

  it('K-06: maps Up=-y, Down=+y, Left=-x, Right=+x', () => {
    const t = setup()

    tap(t.send, 'ArrowUp')
    expect(t.shape('a')).toMatchObject({ x: 0, y: -1 })

    tap(t.send, 'ArrowDown')
    expect(t.shape('a')?.y).toBe(0)

    tap(t.send, 'ArrowLeft')
    expect(t.shape('a')?.x).toBe(-1)
  })

  it('K-06, K-07: accumulates auto-repeat key-downs into one undo step', () => {
    const t = setup()

    t.send(keyDown('ArrowRight'))
    t.send(keyDown('ArrowRight', { repeat: true }))
    t.send(keyDown('ArrowRight', { repeat: true }))
    t.send(keyUp('ArrowRight'))

    expect(t.shape('a')?.x).toBe(3)
    expect(t.newEntries()).toBe(1)
    expect(peekUndo(t.store).icon.shapes.find((s) => s.id === 'a')?.x).toBe(0)
  })

  it('K-06: moves multiple selected shapes by the same delta', () => {
    const t = setup(['a', 'b'])

    t.send(keyDown('ArrowDown'))
    t.send(keyDown('ArrowDown', { repeat: true }))
    t.send(keyUp('ArrowDown'))

    expect(t.shape('a')?.y).toBe(2)
    expect(t.shape('b')?.y).toBe(12)
  })

  it('K-06: is a no-op when the selection is empty', () => {
    const t = setup([])

    tap(t.send, 'ArrowRight')

    expect(t.state().s).toBe('idle')
    expect(t.newEntries()).toBe(0)
    expect(t.store.get(nudgeDraftAtom)).toBeNull()
  })

  it.each(['input', 'textarea', 'contentEditable'])(
    'K-09: captures only arrow keys, so typing (here: into an %s) never reaches the fragment',
    () => {
      const t = setup()

      for (const key of ['a', '1', 'Enter', 'Backspace', 'Escape', 'Tab']) {
        expect(tool.capturesKey(t.state(), { key, code: '', mods: NO_MODS })).toBe(false)
      }
      expect(tool.capturesKey(t.state(), { key: 'ArrowRight', code: '', mods: NO_MODS })).toBe(true)
    },
  )

  it('K-06: derives the nudge draft during the run and clears it on commit', () => {
    const t = setup()

    t.send(keyDown('ArrowRight'))
    expect(t.store.get(nudgeDraftAtom)).toEqual({ ids: ['a'], dx: 1, dy: 0 })
    expect(t.store.get(isFrozenAtom)).toBe(true)

    t.send(keyDown('ArrowRight', { repeat: true }))
    expect(t.store.get(nudgeDraftAtom)).toEqual({ ids: ['a'], dx: 2, dy: 0 })

    t.send(keyUp('ArrowRight'))
    expect(t.store.get(nudgeDraftAtom)).toBeNull()
    expect(t.state()).toEqual(tool.initial)
  })

  it('K-06: does not change the selection', () => {
    const t = setup(['a'])

    tap(t.send, 'ArrowRight')

    expect(t.store.get(selectedIdsAtom)).toEqual(['a'])
  })

  it('K-08, G-08: cancels the run when the window loses focus', () => {
    const t = setup()

    t.send(keyDown('ArrowRight'))
    t.send(keyDown('ArrowRight', { repeat: true }))
    expect(t.store.get(nudgeDraftAtom)).toEqual({ ids: ['a'], dx: 2, dy: 0 })

    t.send(cancel('blur'))

    expect(t.store.get(nudgeDraftAtom)).toBeNull()
    expect(t.shape('a')?.x).toBe(0)
    expect(t.newEntries()).toBe(0)
  })

  it('K-08: blur while idle is a no-op', () => {
    const t = setup()

    t.send(cancel('blur'))

    expect(t.state()).toEqual(tool.initial)
    expect(t.newEntries()).toBe(0)
    expect(t.store.get(nudgeDraftAtom)).toBeNull()
  })

  it('K-07: skips the command when opposite arrows cancel to a zero delta', () => {
    const t = setup()

    t.send(keyDown('ArrowRight'))
    t.send(keyDown('ArrowLeft'))
    t.send(keyUp('ArrowRight'))
    t.send(keyUp('ArrowLeft'))

    expect(t.state()).toEqual(tool.initial)
    expect(t.store.get(nudgeDraftAtom)).toBeNull()
    expect(t.shape('a')).toMatchObject({ x: 0, y: 0 })
    expect(t.newEntries()).toBe(0)
  })

  it('K-08: Escape cancels mid-nudge without committing', () => {
    const t = setup()

    t.send(keyDown('ArrowRight'))
    t.send(keyDown('ArrowRight', { repeat: true }))
    expect(t.store.get(nudgeDraftAtom)).toEqual({ ids: ['a'], dx: 2, dy: 0 })

    t.send(cancel('escape'))

    expect(t.store.get(nudgeDraftAtom)).toBeNull()
    expect(t.shape('a')?.x).toBe(0)
    expect(t.newEntries()).toBe(0)
  })

  it('K-08: a key-up after Escape does not commit the cancelled delta', () => {
    const t = setup()

    t.send(keyDown('ArrowRight'))
    t.send(keyDown('ArrowRight', { repeat: true }))
    t.send(cancel('escape'))
    t.send(keyUp('ArrowRight'))

    expect(t.store.get(nudgeDraftAtom)).toBeNull()
    expect(t.shape('a')?.x).toBe(0)
    expect(t.newEntries()).toBe(0)
  })

  it('K-11: does not start a nudge while a pointer gesture is active', () => {
    const t = setup()

    t.send(down([30, 30]))
    expect(tool.capturesKey(t.state(), { key: 'ArrowRight', code: '', mods: NO_MODS })).toBe(false)
    t.send(dragStart([30, 30], [40, 40]))
    expect(tool.capturesKey(t.state(), { key: 'ArrowRight', code: '', mods: NO_MODS })).toBe(false)
    const pointerState = t.state()
    expect(tool.reduce(pointerState, keyDown('ArrowRight'), t.store.get).state).toBe(pointerState)
    tap(t.send, 'ArrowRight')

    expect(t.state()).toBe(pointerState)
    expect(t.store.get(nudgeDraftAtom)).toBeNull()
    expect(t.shape('a')?.x).toBe(0)
  })

  it('G-02: does not start a nudge while a paint preview is open', () => {
    const t = setup()
    t.store.set(paintPreviewDraftAtom, { a: { fill: '#ff0000' } })

    t.send(keyDown('ArrowRight'))

    expect(t.store.get(nudgeDraftAtom)).toBeNull()
    t.store.set(paintPreviewDraftAtom, null)
    t.send(keyUp('ArrowRight'))
    expect(t.newEntries()).toBe(0)
  })

  it('K-07: a multi-axis hold commits only once every arrow key is up', () => {
    const t = setup()

    t.send(keyDown('ArrowRight'))
    t.send(keyDown('ArrowDown'))
    expect(t.store.get(nudgeDraftAtom)).toEqual({ ids: ['a'], dx: 1, dy: 1 })

    t.send(keyUp('ArrowRight'))
    expect(t.store.get(nudgeDraftAtom)).not.toBeNull()

    t.send(keyUp('ArrowDown'))
    expect(t.store.get(nudgeDraftAtom)).toBeNull()
    expect(t.shape('a')).toMatchObject({ x: 1, y: 1 })
    expect(t.newEntries()).toBe(1)
  })

  describe('modifier steps', () => {
    it('K-06: Shift multiplies the step by 10', () => {
      const t = setup()

      tap(t.send, 'ArrowRight', SHIFT)

      expect(t.shape('a')).toMatchObject({ x: 10, y: 0 })
    })

    it('K-06: Alt multiplies the step by 0.1', () => {
      const t = setup()

      tap(t.send, 'ArrowDown', ALT)

      expect(t.shape('a')?.x).toBe(0)
      expect(t.shape('a')?.y).toBeCloseTo(0.1)
    })

    it('K-06: accumulates mixed modifier steps in one run', () => {
      const t = setup()

      t.send(keyDown('ArrowRight'))
      t.send(keyDown('ArrowRight', { repeat: true, ...SHIFT }))
      t.send(keyDown('ArrowRight', { repeat: true, ...ALT }))
      t.send(keyUp('ArrowRight'))

      expect(t.shape('a')?.x).toBeCloseTo(11.1)
      expect(t.newEntries()).toBe(1)
    })

    it('K-06: Shift wins over Alt', () => {
      const t = setup()

      tap(t.send, 'ArrowLeft', { mods: { shift: true, alt: true } })

      expect(t.shape('a')?.x).toBe(-10)
    })

    it('K-06: the draft reflects the scaled delta during a Shift hold', () => {
      const t = setup()

      t.send(keyDown('ArrowUp', SHIFT))
      expect(t.store.get(nudgeDraftAtom)).toEqual({ ids: ['a'], dx: 0, dy: -10 })

      t.send(keyUp('ArrowUp', SHIFT))
      expect(t.store.get(nudgeDraftAtom)).toBeNull()
    })
  })

  it('K-08: Escape mid-run restores the position', () => {
    const t = setup()

    t.send(keyDown('ArrowRight'))
    t.send(keyDown('ArrowRight', { repeat: true }))
    t.send(keyDown('ArrowRight', { repeat: true }))
    expect(t.store.get(nudgeDraftAtom)).toEqual({ ids: ['a'], dx: 3, dy: 0 })

    t.send(cancel('escape'))

    expect(t.store.get(nudgeDraftAtom)).toBeNull()
    expect(t.shape('a')).toMatchObject({ x: 0, y: 0 })
    expect(t.newEntries()).toBe(0)
  })

  it('K-08, G-08: window blur mid-run restores the position', () => {
    const t = setup()

    t.send(keyDown('ArrowDown'))
    t.send(keyDown('ArrowDown', { repeat: true }))
    expect(t.store.get(nudgeDraftAtom)).toEqual({ ids: ['a'], dx: 0, dy: 2 })

    t.send(cancel('blur'))

    expect(t.store.get(nudgeDraftAtom)).toBeNull()
    expect(t.shape('a')).toMatchObject({ x: 0, y: 0 })
    expect(t.newEntries()).toBe(0)
  })

  it('K-08, G-08: a hidden tab (cancel blur) mid-run restores the position', () => {
    const t = setup()

    t.send(keyDown('ArrowLeft'))
    t.send(keyDown('ArrowLeft', { repeat: true }))
    expect(t.store.get(nudgeDraftAtom)).toEqual({ ids: ['a'], dx: -2, dy: 0 })

    t.send(cancel('blur'))

    expect(t.state()).toEqual(tool.initial)
    expect(t.shape('a')).toMatchObject({ x: 0, y: 0 })
    expect(t.newEntries()).toBe(0)
  })

  it('K-06: pointer and hover events leave a running nudge untouched', () => {
    const t = setup()

    t.send(keyDown('ArrowRight'))
    const nudging = t.state()
    t.send({ type: 'leave' })
    t.send(down([30, 30]))
    t.send(up([30, 30]))

    expect(t.state()).toBe(nudging)
    t.send(keyUp('ArrowRight'))
    expect(t.shape('a')?.x).toBe(1)
    expect(t.newEntries()).toBe(1)
  })

  it('K-06: starts a fresh run after a cancel', () => {
    const t = setup()

    t.send(keyDown('ArrowRight'))
    t.send(keyDown('ArrowRight', { repeat: true }))
    t.send(cancel('escape'))
    expect(t.newEntries()).toBe(0)

    tap(t.send, 'ArrowDown')

    expect(t.shape('a')).toMatchObject({ x: 0, y: 1 })
    expect(t.newEntries()).toBe(1)
  })

  it('K-08: a cancel with no run is a no-op', () => {
    const t = setup()
    const before = t.state()

    t.send(cancel('escape'))

    expect(t.state()).toBe(before)
    expect(t.newEntries()).toBe(0)
    expect(t.store.get(nudgeDraftAtom)).toBeNull()
  })

  it('K-08: ignores stale key-ups after a cancel during a multi-key hold', () => {
    const t = setup()

    t.send(keyDown('ArrowRight'))
    t.send(keyDown('ArrowDown'))
    expect(t.store.get(nudgeDraftAtom)).toEqual({ ids: ['a'], dx: 1, dy: 1 })

    t.send(cancel('escape'))
    t.send(keyUp('ArrowRight'))
    t.send(keyUp('ArrowDown'))

    expect(t.store.get(nudgeDraftAtom)).toBeNull()
    expect(t.newEntries()).toBe(0)
    expect(t.shape('a')).toMatchObject({ x: 0, y: 0 })
  })

  it('K-06: excludes locked shapes from the run', () => {
    const t = setup(['a', 'b'], lockedDoc)

    tap(t.send, 'ArrowRight')

    expect(t.shape('a')?.x).toBe(1)
    expect(t.shape('b')?.x).toBe(10)
    expect(t.newEntries()).toBe(1)
  })

  it('K-06: excludes hidden shapes from the run', () => {
    const t = setup(['a', 'b'], hiddenDoc)

    tap(t.send, 'ArrowRight')

    expect(t.shape('a')?.x).toBe(1)
    expect(t.shape('b')?.x).toBe(10)
    expect(t.newEntries()).toBe(1)
  })

  it('K-06: blocks the run when every selected shape is locked', () => {
    const t = setup(['a', 'b'], allLockedDoc)

    tap(t.send, 'ArrowRight')

    expect(t.store.get(nudgeDraftAtom)).toBeNull()
    expect(t.newEntries()).toBe(0)
    expect(t.shape('a')?.x).toBe(0)
    expect(t.shape('b')?.x).toBe(10)
  })

  it('K-06: an arrow key with nothing to move keeps the same state object, so the router can let it through', () => {
    const t = setup(['a', 'b'], allLockedDoc)
    const idle = t.state()

    const { state } = tool.reduce(idle, keyDown('ArrowRight'), t.store.get)

    expect(state).toBe(idle)
  })

  it('K-06, I11: freezes the filtered id set at the first key-down for the whole run', () => {
    const t = setup(['a', 'b'], lockedDoc)

    t.send(keyDown('ArrowRight'))
    expect(t.store.get(nudgeDraftAtom)).toEqual({ ids: ['a'], dx: 1, dy: 0 })

    t.send(keyDown('ArrowRight', { repeat: true }))
    expect(t.store.get(nudgeDraftAtom)).toEqual({ ids: ['a'], dx: 2, dy: 0 })

    t.send(keyUp('ArrowRight'))
    expect(t.store.get(nudgeDraftAtom)).toBeNull()
    expect(t.shape('a')?.x).toBe(2)
  })

  it('is busy while nudging, captures arrow keys and keeps its cursor', () => {
    const t = setup()
    const idleCursor = tool.cursor(t.state())

    t.send(keyDown('ArrowRight'))

    expect(t.state().s).toBe('nudging')
    expect(tool.isBusy(t.state())).toBe(true)
    expect(tool.capturesKey(t.state(), { key: 'ArrowLeft', code: '', mods: NO_MODS })).toBe(true)
    expect(tool.capturesKey(t.state(), { key: 'Escape', code: '', mods: NO_MODS })).toBe(false)
    expect(tool.cursor(t.state())).toBe(idleCursor)
    expect(t.store.get(toolStateAtom(tool))).toBe(t.state())
  })

  describe('nudgeGestureOf', () => {
    it('is a nudge with the Nudge Set and the accumulated delta in nudging', () => {
      const t = setup(['a', 'b'])
      t.send(keyDown('ArrowRight'))
      t.send(keyDown('ArrowDown', SHIFT))
      expect(nudgeGestureOf(t.state())).toEqual({
        kind: 'nudge',
        draft: { ids: ['a', 'b'], dx: 1, dy: 10 },
      })
    })

    it('is null once the last arrow key is up', () => {
      const t = setup(['a'])
      t.send(keyDown('ArrowLeft'))
      t.send(keyUp('ArrowLeft'))
      expect(nudgeGestureOf(t.state())).toBeNull()
    })
  })
})

describe('nudge fragment and one-shot', () => {
  it('R-08, K-06: a one-shot draw tool stays active after a nudge commits', () => {
    const store = createStore()
    store.set(activeIconAtom, testDoc)
    store.set(selectShapesCommand, ['a'])
    switchTool(store, 'rect')
    const descriptor = getToolById('rect')
    if (!descriptor) throw new Error('rect is registered')
    expect(descriptor.mode).toBe('oneShot')

    sendToTool(store, descriptor, keyDown('ArrowRight'))
    sendToTool(store, descriptor, keyUp('ArrowRight'))

    expect(store.get(activeIconAtom).shapes.find((s) => s.id === 'a')?.x).toBe(1)
    expect(store.get(activeToolAtom)).toBe('rect')
  })

  it('R-07: the same tool still switches to Select after it draws', () => {
    const store = createStore()
    store.set(activeIconAtom, testDoc)
    switchTool(store, 'rect')
    const descriptor = getToolById('rect')
    if (!descriptor) throw new Error('rect is registered')

    sendToTool(store, descriptor, down([30, 30]))
    sendToTool(store, descriptor, up([30, 30]))

    expect(store.get(activeToolAtom)).toBe('select')
  })
})
