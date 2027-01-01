import { createStore } from 'jotai'
import { describe, expect, it } from 'vitest'

import type { CancelReason, Hit } from '@/features/canvas/input/events'
import type { HandlePosition } from '@/features/canvas/resizeGeometry'
import { isFrozenAtom } from '@/store/atoms/gestures/registry'
import { activeIconAtom } from '@/store/atoms/project'
import { selectedIdsAtom } from '@/store/atoms/selection'
import { deleteShapesCommand } from '@/store/commands/deleteShapes'
import { selectShapesCommand } from '@/store/commands/selectionCommands'
import { makeIcon, makeRect } from '@/test/fixtures/shapes'
import { resizeDraftAtom } from '@/test/gestureViews'
import { countUndoSteps, peekUndo } from '@/test/history'
import { seedSelection } from '@/test/seedSelection'
import { cancel, down, drag, dragStart, drive, pointer, up } from '@/test/toolEvents'

import { resizeGestureOf } from './resizeFragment'
import { selectTool } from './select'

const a = makeRect({ id: 'a', x: 0, y: 0, width: 10, height: 10 })
const b = makeRect({ id: 'b', x: 20, y: 20, width: 10, height: 10 })

const REASONS: CancelReason[] = ['escape', 'pointercancel', 'blur', 'deactivate']
const SE: [number, number] = [10, 10]

const on = (position: HandlePosition): { hit: Hit } => ({ hit: { kind: 'handle', position } })

function setup(selection: string[] = ['a']) {
  const store = createStore()
  store.set(activeIconAtom, makeIcon([a, b]))
  seedSelection(store, selection)
  const tool = drive(selectTool, store)
  const entries = countUndoSteps(store)
  const geometry = (id = 'a') => {
    const shape = store.get(activeIconAtom).shapes.find((s) => s.id === id)
    return shape ? [shape.x, shape.y, shape.width, shape.height] : null
  }
  const draft = (id = 'a') => {
    const rect = store.get(resizeDraftAtom)?.[id]
    return rect ? [rect.x, rect.y, rect.width, rect.height] : null
  }
  return { store, tool, geometry, draft, newEntries: () => countUndoSteps(store) - entries }
}

type Setup = ReturnType<typeof setup>

function startResize({ tool }: Setup, at: [number, number] = [12, 12], handle = on('se')) {
  tool.send(down(SE, handle))
  tool.send(dragStart(SE, at, handle))
}

describe('resize: idle ──down(handle)──► pressing-handle', () => {
  it('holds pointer input only, busy but frozen nothing and no draft', () => {
    const { tool, store } = setup()

    tool.send(down(SE, on('se')))

    expect(tool.state()).toEqual({
      s: 'pressing-handle',
      origin: pointer(SE),
      handle: 'se',
      invertSnap: false,
    })
    expect(selectTool.isBusy(tool.state())).toBe(true)
    expect(store.get(resizeDraftAtom)).toBeNull()
    expect(store.get(isFrozenAtom)).toBe(false)
  })

  it('S-31: asks for a threshold of about 5 screen px', () => {
    const { tool } = setup()

    tool.send(down(SE, on('se')))

    expect(selectTool.dragThreshold(tool.state())).toBe(5)
  })

  it("S-37: shows the handle's resize cursor", () => {
    const { tool } = setup()

    tool.send(down([10, 5], on('e')))

    expect(selectTool.cursor(tool.state())).toBe('ew-resize')
  })
})

describe('resize: pressing-handle ──up──► idle, no commit (O6)', () => {
  it('S-31: a release below the threshold commits nothing', () => {
    const { tool, geometry, newEntries } = setup()

    tool.send(down(SE, on('se')))
    tool.send(up([11, 10]))

    expect(tool.state()).toEqual({ s: 'idle' })
    expect(geometry()).toEqual([0, 0, 10, 10])
    expect(newEntries()).toBe(0)
  })
})

describe('resize: pressing-handle ──drag-start──► resizing', () => {
  it('S-31: the draft starts at drag-start, measured from the down', () => {
    const s = setup()

    startResize(s)

    expect(s.tool.state().s).toBe('resizing')
    expect(s.draft()).toEqual([0, 0, 12, 12])
    expect(s.store.get(isFrozenAtom)).toBe(true)
  })

  it('S-37: keeps the resize cursor while resizing', () => {
    const s = setup()

    startResize(s, [12, 12], on('nw'))

    expect(selectTool.cursor(s.tool.state())).toBe('nwse-resize')
  })

  it('I11: reads the selection at drag-start, not at the down', () => {
    const s = setup(['a'])

    s.tool.send(down(SE, on('se')))
    s.store.set(selectShapesCommand, ['a', 'b'])
    s.tool.send(dragStart(SE, [12, 12], on('se')))

    expect(s.draft('b')).not.toBeNull()
  })

  it('S-15 analogue: an empty selection at drag-start keeps the press, the up commits nothing', () => {
    const s = setup(['a'])

    s.tool.send(down(SE, on('se')))
    s.store.set(deleteShapesCommand, { ids: ['a'] })
    const entries = countUndoSteps(s.store)
    s.tool.send(dragStart(SE, [12, 12], on('se')))

    expect(s.tool.state().s).toBe('pressing-handle')
    expect(s.store.get(resizeDraftAtom)).toBeNull()

    s.tool.send(up([12, 12], { wasDrag: true }))

    expect(s.tool.state()).toEqual({ s: 'idle' })
    expect(countUndoSteps(s.store)).toBe(entries)
  })
})

describe('resize: resizing ──drag──► resizing (S-32)', () => {
  it('a corner anchors on the opposite corner', () => {
    const s = setup()

    startResize(s)
    s.tool.send(drag([14, 12]))

    expect(s.draft()).toEqual([0, 0, 14, 12])
  })

  it('an edge scales one axis only', () => {
    const s = setup()

    s.tool.send(down([10, 5], on('e')))
    s.tool.send(dragStart([10, 5], [16, 9], on('e')))

    expect(s.draft()).toEqual([0, 0, 16, 10])
  })

  it('Alt anchors on the bbox centre', () => {
    const s = setup()

    startResize(s)
    s.tool.send(drag([12, 12], { mods: { alt: true } }))

    expect(s.draft()).toEqual([-2, -2, 14, 14])
  })

  it('Shift on a corner locks the aspect ratio', () => {
    const s = setup()

    startResize(s)
    s.tool.send(drag([15, 12], { mods: { shift: true } }))

    expect(s.draft()).toEqual([0, 0, 15, 15])
  })

  it('a multi-selection scales around the shared anchor', () => {
    const s = setup(['a', 'b'])

    s.tool.send(down([30, 30], on('se')))
    s.tool.send(dragStart([30, 30], [60, 60], on('se')))

    expect(s.draft('a')).toEqual([0, 0, 20, 20])
    expect(s.draft('b')).toEqual([40, 40, 20, 20])
  })
})

describe('resize: resizing ──up──► idle + resizeShape (S-33)', () => {
  it('commits one resize at the release point', () => {
    const s = setup()

    startResize(s)
    s.tool.send(drag([14, 12]))
    s.tool.send(up([16, 16], { wasDrag: true }))

    expect(s.tool.state()).toEqual({ s: 'idle' })
    expect(s.store.get(resizeDraftAtom)).toBeNull()
    expect(s.geometry()).toEqual([0, 0, 16, 16])
    expect(s.geometry('b')).toEqual([20, 20, 10, 10])
    expect(s.store.get(selectedIdsAtom)).toEqual(['a'])
    expect(s.newEntries()).toBe(1)
    expect(peekUndo(s.store).icon.shapes).toEqual([a, b])
  })

  it('the modifiers of the up apply', () => {
    const s = setup()

    startResize(s)
    s.tool.send(up([15, 12], { wasDrag: true, mods: { shift: true } }))

    expect(s.geometry()).toEqual([0, 0, 15, 15])
  })

  it('back to the start geometry writes no entry', () => {
    const s = setup()

    startResize(s)
    s.tool.send(up(SE, { wasDrag: true }))

    expect(s.geometry()).toEqual([0, 0, 10, 10])
    expect(s.newEntries()).toBe(0)
  })
})

describe('resize: cancel commits nothing and keeps the selection', () => {
  it.each(REASONS)('S-36: %s with a handle pressed', (reason) => {
    const s = setup()

    s.tool.send(down(SE, on('se')))
    s.tool.send(cancel(reason))

    expect(s.tool.state()).toEqual({ s: 'idle' })
    expect(s.store.get(selectedIdsAtom)).toEqual(['a'])
    expect(s.newEntries()).toBe(0)
  })

  it.each(REASONS)('S-34: %s while resizing', (reason) => {
    const s = setup()

    startResize(s)
    s.tool.send(drag([14, 12]))
    s.tool.send(cancel(reason))

    expect(s.tool.state()).toEqual({ s: 'idle' })
    expect(s.store.get(resizeDraftAtom)).toBeNull()
    expect(s.store.get(isFrozenAtom)).toBe(false)
    expect(s.geometry()).toEqual([0, 0, 10, 10])
    expect(s.store.get(selectedIdsAtom)).toEqual(['a'])
    expect(s.newEntries()).toBe(0)
  })

  it('the cursor goes back to default in idle', () => {
    const s = setup()

    startResize(s)
    s.tool.send(cancel())

    expect(selectTool.cursor(s.tool.state())).toBe('default')
  })
})

describe('resize: resizeGestureOf', () => {
  it('is null in pressing-handle', () => {
    const { tool } = setup()
    tool.send(down(SE, on('se')))
    expect(resizeGestureOf(tool.state())).toBeNull()
  })

  it('is a resize with the Geometry Override of each selected shape in resizing', () => {
    const s = setup(['a', 'b'])
    startResize(s, [40, 40])
    expect(resizeGestureOf(s.tool.state())).toEqual({
      kind: 'resize',
      shapes: {
        a: { ...a, x: 0, y: 0, width: 20, height: 20 },
        b: { ...b, x: 40, y: 40, width: 20, height: 20 },
      },
    })
  })
})
