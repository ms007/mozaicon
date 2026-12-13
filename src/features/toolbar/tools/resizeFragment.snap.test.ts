import { createStore } from 'jotai'
import { describe, expect, it } from 'vitest'

import type { Hit, Modifiers } from '@/features/canvas/input/events'
import type { HandlePosition } from '@/features/canvas/resizeGeometry'
import { quantize } from '@/lib/util/number'
import { isFrozenAtom } from '@/store/atoms/gestures/registry'
import { activeIconAtom } from '@/store/atoms/project'
import { snapToPixelGridAtom } from '@/store/atoms/snapToPixelGrid'
import { makeIcon, makeRect } from '@/test/fixtures/shapes'
import { resizeDraftAtom } from '@/test/gestureViews'
import { countUndoSteps } from '@/test/history'
import { seedSelection } from '@/test/seedSelection'
import { cancel, down, drag, dragStart, drive, up } from '@/test/toolEvents'
import type { Shape } from '@/types/shapes'

import { selectTool } from './select'

type Point = [number, number]
type Box = [number, number, number, number]

const on = (position: HandlePosition): { hit: Hit } => ({ hit: { kind: 'handle', position } })

const box = (id: string, [x, y, width, height]: Box): Shape => makeRect({ id, x, y, width, height })

function setup(shapes: Shape[], snap = true) {
  const store = createStore()
  store.set(activeIconAtom, makeIcon(shapes))
  store.set(snapToPixelGridAtom, snap)
  seedSelection(
    store,
    shapes.map((s) => s.id),
  )
  const tool = drive(selectTool, store)
  const entries = countUndoSteps(store)
  const at = (id: string): Box => {
    const shape = store.get(activeIconAtom).shapes.find((s) => s.id === id)
    if (!shape) throw new Error(`no shape ${id}`)
    return [shape.x, shape.y, shape.width, shape.height]
  }
  const drawn = (id: string): Box | null => {
    const rect = store.get(resizeDraftAtom)?.[id]
    if (!rect) return null
    return [quantize(rect.x), quantize(rect.y), quantize(rect.width), quantize(rect.height)]
  }
  return { store, tool, at, drawn, newEntries: () => countUndoSteps(store) - entries }
}

type Setup = ReturnType<typeof setup>

function begin(s: Setup, handle: HandlePosition, from: Point, to: Point, mods = {}) {
  s.tool.send(down(from, { ...on(handle), mods }))
  s.tool.send(dragStart(from, to, { ...on(handle), mods }))
}

function resize(
  s: Setup,
  id: string,
  handle: HandlePosition,
  from: Point,
  by: Point,
  mods: Partial<Modifiers> = {},
) {
  const to: Point = [from[0] + by[0], from[1] + by[1]]
  begin(s, handle, from, to, mods)
  s.tool.send(drag(to, { mods }))
  const draft = s.drawn(id)
  s.tool.send(up(to, { wasDrag: true, mods }))
  return { draft, committed: s.at(id) }
}

// The pointer starts on the dragged handle of the box.
function handlePoint(handle: HandlePosition, [x, y, w, h]: Box): Point {
  const px = handle.includes('w') ? x : handle.includes('e') ? x + w : x + w / 2
  const py = handle.includes('n') ? y : handle.includes('s') ? y + h : y + h / 2
  return [px, py]
}

function resizeOne(
  start: Box,
  handle: HandlePosition,
  by: Point,
  mods: Partial<Modifiers> = {},
  snap = true,
) {
  const s = setup([box('a', start)], snap)
  return { ...resize(s, 'a', handle, handlePoint(handle, start), by, mods), s }
}

describe('resize: Snap to Pixel Grid on', () => {
  it.each<[string, Box, HandlePosition, Point, Partial<Modifiers>, Box]>([
    ['se', [2, 2, 4, 4], 'se', [2.6, 1.3], {}, [2, 2, 7, 5]],
    ['e, off-grid', [2.3, 0, 4, 4], 'e', [0.8, 0], {}, [2.3, 0, 4.7, 4]],
    ['e, off-grid, with Alt', [2.3, 0, 4, 4], 'e', [0.8, 0], { alt: true }, [1.6, 0, 5.4, 4]],
    ['se with Shift', [0, 0, 4, 3], 'se', [1.1, 0.2], { shift: true }, [0, 0, 5, 3.75]],
    ['e near zero', [2, 0, 4, 4], 'e', [-3.7, 0], {}, [2, 0, 1, 4]],
    ['e past the edge', [2, 0, 4, 4], 'e', [-4.8, 0], {}, [1, 0, 1, 4]],
    ['nw', [2.3, 2.3, 4, 4], 'nw', [-1.1, 0.4], {}, [1, 3, 5.3, 3.3]],
  ])('%s: the draft and the commit land as expected', (_name, start, handle, by, mods, want) => {
    const { draft, committed, s } = resizeOne(start, handle, by, mods)
    expect(committed).toEqual(want)
    expect(draft).toEqual(committed)
    expect(s.newEntries()).toBe(1)
  })

  it('two shapes: only the shared frame snaps, so equal sizes stay equal', () => {
    const s = setup([box('a', [0, 0, 4, 4]), box('b', [6, 0, 4, 4])])
    resize(s, 'b', 'e', [10, 2], [0.8, 0])
    expect(s.at('a')).toEqual([0, 0, 4.4, 4])
    expect(s.at('b')).toEqual([6.6, 0, 4.4, 4])
  })

  it('shapes inside a multi-selection may become smaller than 1', () => {
    const s = setup([box('a', [0, 0, 0.5, 4]), box('b', [3.5, 0, 0.5, 4])])
    resize(s, 'b', 'e', [4, 2], [-2.1, 0])
    expect(s.at('a')).toEqual([0, 0, 0.25, 4])
    expect(s.at('b')).toEqual([1.75, 0, 0.25, 4])
  })

  it('the draft follows the snapped edge while dragging', () => {
    const s = setup([box('a', [2, 2, 4, 4])])
    begin(s, 'se', [6, 6], [7.2, 6.1])
    expect(s.drawn('a')).toEqual([2, 2, 5, 4])
    s.tool.send(drag([8.6, 7.3]))
    expect(s.drawn('a')).toEqual([2, 2, 7, 5])
  })

  describe('minimum size', () => {
    it.each<[string, Box, HandlePosition, Point, Box]>([
      [
        'takes the nearest grid position past an off-grid fixed edge',
        [2.3, 0, 4, 4],
        'e',
        [-3.6, 0],
        [2.3, 0, 1.7, 4],
      ],
      ['flips past an off-grid fixed edge', [2.3, 0, 4, 4], 'e', [-4.1, 0], [1, 0, 1.3, 4]],
      ['applies to both axes of a corner', [2, 2, 4, 4], 'se', [-3.8, -3.9], [2, 2, 1, 1]],
      ['applies from the w edge', [2, 0, 4, 4], 'w', [3.7, 0], [5, 0, 1, 4]],
      [
        'leaves the axis the handle does not change alone',
        [2, 0, 4, 0.5],
        'e',
        [-3.7, 0],
        [2, 0, 1, 0.5],
      ],
    ])('%s', (_name, start, handle, by, want) => {
      const { draft, committed } = resizeOne(start, handle, by)
      expect(committed).toEqual(want)
      expect(draft).toEqual(committed)
    })

    it.each<[string, Point, Box]>([
      ["on the pointer's side of the centre", [-1.9, 0], [3.6, 0, 1.4, 4]],
      ['past the centre it flips', [-2.2, 0], [3, 0, 2.6, 4]],
    ])('with Alt, %s', (_name, by, want) => {
      const { draft, committed } = resizeOne([2.3, 0, 4, 4], 'e', by, { alt: true })
      expect(committed).toEqual(want)
      expect(draft).toEqual(committed)
    })

    it('with Shift, the shorter side stops at 1 and the dominant edge stays on the grid', () => {
      const { draft, committed } = resizeOne([0, 0, 4, 3], 'se', [-3.7, -2.7], { shift: true })
      expect(committed).toEqual([0, 0, 1.33, 1])
      expect(draft).toEqual(committed)
    })

    it('with Shift, the smallest size is the smallest snapped one with the shorter side at 1', () => {
      const { committed } = resizeOne([0.3, 0, 4, 2], 'se', [-3.8, -1.98], { shift: true })
      expect(committed).toEqual([0.3, 0, 2.7, 1.35])
    })

    it('with Shift, a shorter side that starts below 1 does not shrink further', () => {
      const { draft, committed } = resizeOne([0, 0, 4, 0.5], 'se', [-3.5, -0.45], {
        shift: true,
      })
      expect(committed).toEqual([0, 0, 4, 0.5])
      expect(draft).toEqual(committed)
    })
  })

  it('turning the setting off during the resize does not affect that resize', () => {
    const s = setup([box('a', [2, 2, 4, 4])])
    begin(s, 'se', [6, 6], [7, 6])
    s.store.set(snapToPixelGridAtom, false)
    s.tool.send(drag([8.6, 7.3]))
    expect(s.drawn('a')).toEqual([2, 2, 7, 5])
    s.tool.send(up([8.6, 7.3], { wasDrag: true }))
    expect(s.at('a')).toEqual([2, 2, 7, 5])
  })

  it('turning the setting on during the resize does not affect that resize', () => {
    const s = setup([box('a', [2, 2, 4, 4])], false)
    begin(s, 'se', [6, 6], [7, 6])
    s.store.set(snapToPixelGridAtom, true)
    s.tool.send(up([8.6, 7.3], { wasDrag: true }))
    expect(s.at('a')).toEqual([2, 2, 6.6, 5.3])
  })

  it('Escape cancels a snapped resize without changing anything', () => {
    const s = setup([box('a', [2.3, 2.3, 4, 4])])
    begin(s, 'se', [6.3, 6.3], [7, 7])
    s.tool.send(drag([8.6, 7.3]))
    s.tool.send(cancel('escape'))
    expect(s.tool.state()).toEqual({ s: 'idle' })
    expect(s.store.get(resizeDraftAtom)).toBeNull()
    expect(s.store.get(isFrozenAtom)).toBe(false)
    expect(s.at('a')).toEqual([2.3, 2.3, 4, 4])
    expect(s.newEntries()).toBe(0)
  })
})

describe('resize: Snap to Pixel Grid off', () => {
  it('resizes by the exact pointer delta', () => {
    const { draft, committed } = resizeOne([2.3, 0, 4, 4], 'e', [0.8, 0], {}, false)
    expect(committed).toEqual([2.3, 0, 4.8, 4])
    expect(draft).toEqual(committed)
  })

  it('has no minimum size', () => {
    const { committed } = resizeOne([2, 0, 4, 4], 'e', [-3.7, 0], {}, false)
    expect(committed).toEqual([2, 0, 0.3, 4])
  })

  it('Shift keeps the proportions of the larger scale', () => {
    const { committed } = resizeOne([0, 0, 4, 3], 'se', [1.1, 0.2], { shift: true }, false)
    expect(committed).toEqual([0, 0, 5.1, 3.83])
  })
})
