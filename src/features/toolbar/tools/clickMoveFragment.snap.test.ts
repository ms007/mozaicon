import { createStore } from 'jotai'
import { describe, expect, it } from 'vitest'

import type { Hit, Modifiers } from '@/features/canvas/input/events'
import { quantize } from '@/lib/util/number'
import { isFrozenAtom, renderedShapeAtom } from '@/store/atoms/gestures/registry'
import { activeIconAtom } from '@/store/atoms/project'
import { snapToPixelGridAtom } from '@/store/atoms/snapToPixelGrid'
import { makeIcon, makeRect } from '@/test/fixtures/shapes'
import { moveDraftAtom } from '@/test/gestureViews'
import { countUndoSteps } from '@/test/history'
import { seedSelection } from '@/test/seedSelection'
import { cancel, down, drag, dragStart, drive, keyDown, keyUp, up } from '@/test/toolEvents'
import type { Shape } from '@/types/shapes'

import { selectTool } from './select'

type Point = [number, number]

const on = (id: string): { hit: Hit } => ({ hit: { kind: 'shape', id } })

function setup(shapes: Shape[], selection: string[] = [], snap = true) {
  const store = createStore()
  store.set(activeIconAtom, makeIcon(shapes))
  store.set(snapToPixelGridAtom, snap)
  seedSelection(store, selection)
  const tool = drive(selectTool, store)
  const entries = countUndoSteps(store)
  const at = (id: string): Point => {
    const shape = store.get(activeIconAtom).shapes.find((s) => s.id === id)
    if (!shape) throw new Error(`no shape ${id}`)
    return [shape.x, shape.y]
  }
  const drawn = (id: string): Point => {
    const rendered = store.get(renderedShapeAtom(id))
    if (!rendered) throw new Error(`no shape ${id}`)
    const { shape, offset } = rendered
    return [quantize(shape.x + (offset?.dx ?? 0)), quantize(shape.y + (offset?.dy ?? 0))]
  }
  return { store, tool, at, drawn, newEntries: () => countUndoSteps(store) - entries }
}

type Setup = ReturnType<typeof setup>

function move(s: Setup, id: string, from: Point, by: Point, mods: Partial<Modifiers> = {}) {
  const to: Point = [from[0] + by[0], from[1] + by[1]]
  s.tool.send(down(from, { ...on(id), mods }))
  s.tool.send(dragStart(from, to, { ...on(id), mods }))
  s.tool.send(drag(to, { mods }))
  const draft = s.drawn(id)
  s.tool.send(up(to, { wasDrag: true, mods }))
  return { draft, committed: s.at(id) }
}

const box = (id: string, x: number, y: number, extra: Partial<Shape> = {}) =>
  makeRect({ id, x, y, width: 4, height: 4, ...extra })

describe('click and move: Snap to Pixel Grid on', () => {
  it.each<[string, Point, Point, Partial<Modifiers>, Point]>([
    ['move', [2, 2], [3.4, 1.6], {}, [5, 4]],
    ['move an off-grid box', [2.3, 2.3], [1, 0], {}, [3, 2]],
    ['move an off-grid box with Shift', [2.3, 2.3], [1, 0], { shift: true }, [3, 2.3]],
  ])('%s: the draft and the commit land on the grid', (_name, start, by, mods, expected) => {
    const s = setup([box('a', ...start)], ['a'])
    const { draft, committed } = move(s, 'a', [start[0] + 1, start[1] + 1], by, mods)
    expect(committed).toEqual(expected)
    expect(draft).toEqual(committed)
    expect(s.newEntries()).toBe(1)
  })

  it('Shift keeps the locked axis exactly, chosen on the raw values', () => {
    const s = setup([box('a', 2, 2.4)], ['a'])
    const { draft, committed } = move(s, 'a', [3, 3], [0.4, 0.35], { shift: true })
    expect(committed).toEqual([2, 2.4])
    expect(draft).toEqual(committed)
    expect(s.newEntries()).toBe(0)
  })

  it('several shapes move together with their spacing unchanged', () => {
    const s = setup([box('a', 2.3, 2.3), box('b', 8.6, 5.25)], ['a', 'b'])
    move(s, 'b', [9, 6], [1.2, 0.4])
    expect(s.at('a')).toEqual([4, 3])
    expect(s.at('b')).toEqual([10.3, 5.95])
  })

  it('dragging an unselected shape snaps by that shape, not by the old selection', () => {
    const s = setup([box('a', 0.5, 0.5), box('b', 10.3, 10.3)], ['a'])
    const { draft, committed } = move(s, 'b', [11, 11], [1, 1])
    expect(committed).toEqual([11, 11])
    expect(draft).toEqual(committed)
    expect(s.at('a')).toEqual([0.5, 0.5])
  })

  it('a locked shape in the selection has no influence on where the moved shapes snap', () => {
    const shapes = [box('locked', 0.5, 0.5, { locked: true }), box('b', 10.3, 10.3)]
    const s = setup(shapes, ['locked', 'b'])
    const { draft, committed } = move(s, 'b', [11, 11], [1, 1])
    expect(committed).toEqual([11, 11])
    expect(draft).toEqual(committed)
    expect(s.at('locked')).toEqual([0.5, 0.5])
  })

  it('the draft follows the snapped position while dragging', () => {
    const s = setup([box('a', 2, 2)], ['a'])
    s.tool.send(down([3, 3], on('a')))
    s.tool.send(dragStart([3, 3], [4.2, 3], on('a')))
    expect(s.drawn('a')).toEqual([3, 2])
    s.tool.send(drag([5.6, 4.7]))
    expect(s.drawn('a')).toEqual([5, 4])
    expect(s.store.get(moveDraftAtom)).toMatchObject({ dx: 3, dy: 2 })
  })

  it('a drag back onto the start position commits nothing', () => {
    const s = setup([box('a', 2, 2)], ['a'])
    move(s, 'a', [3, 3], [0.3, -0.4])
    expect(s.at('a')).toEqual([2, 2])
    expect(s.newEntries()).toBe(0)
  })

  it('the delta is never -0', () => {
    const s = setup([box('a', 2, 2)], ['a'])
    s.tool.send(down([0.3, 0.3], on('a')))
    s.tool.send(dragStart([0.3, 0.3], [0.4, 0.4], on('a')))
    const draft = s.store.get(moveDraftAtom)
    expect(Object.is(draft?.dx, 0)).toBe(true)
    expect(Object.is(draft?.dy, 0)).toBe(true)
  })

  it('turning the setting off during the drag does not affect that drag', () => {
    const s = setup([box('a', 2, 2)], ['a'])
    s.tool.send(down([3, 3], on('a')))
    s.tool.send(dragStart([3, 3], [4, 3], on('a')))
    s.store.set(snapToPixelGridAtom, false)
    s.tool.send(drag([6.4, 4.6]))
    expect(s.drawn('a')).toEqual([5, 4])
    s.tool.send(up([6.4, 4.6], { wasDrag: true }))
    expect(s.at('a')).toEqual([5, 4])
  })

  it('turning the setting on during the drag does not affect that drag', () => {
    const s = setup([box('a', 2, 2)], ['a'], false)
    s.tool.send(down([3, 3], on('a')))
    s.tool.send(dragStart([3, 3], [4, 3], on('a')))
    s.store.set(snapToPixelGridAtom, true)
    s.tool.send(up([6.4, 4.6], { wasDrag: true }))
    expect(s.at('a')).toEqual([5.4, 3.6])
  })

  it('Escape cancels a snapped move without moving anything', () => {
    const s = setup([box('a', 2.3, 2.3)], ['a'])
    s.tool.send(down([3, 3], on('a')))
    s.tool.send(dragStart([3, 3], [4, 3], on('a')))
    s.tool.send(drag([6.4, 4.6]))
    s.tool.send(cancel('escape'))
    expect(s.tool.state()).toEqual({ s: 'idle' })
    expect(s.store.get(moveDraftAtom)).toBeNull()
    expect(s.store.get(isFrozenAtom)).toBe(false)
    expect(s.at('a')).toEqual([2.3, 2.3])
    expect(s.newEntries()).toBe(0)
  })

  it('arrow key nudges stay exact', () => {
    const s = setup([box('a', 2.3, 2.3)], ['a'])
    s.tool.send(keyDown('ArrowRight'))
    s.tool.send(keyUp('ArrowRight'))
    expect(s.at('a')).toEqual([3.3, 2.3])
  })
})

describe('click and move: Snap to Pixel Grid off', () => {
  it('moves by the exact pointer delta', () => {
    const s = setup([box('a', 2.3, 2.3)], ['a'], false)
    const { draft, committed } = move(s, 'a', [3, 3], [1.15, 0.4])
    expect(committed).toEqual([3.45, 2.7])
    expect(draft).toEqual(committed)
  })

  it('Shift quantizes before comparing the axes', () => {
    const s = setup([box('a', 2.3, 2.3)], ['a'], false)
    const { committed } = move(s, 'a', [3, 3], [0.501, 0.504], { shift: true })
    expect(committed).toEqual([2.8, 2.3])
  })

  it('arrow key nudges stay exact', () => {
    const s = setup([box('a', 2.3, 2.3)], ['a'], false)
    s.tool.send(keyDown('ArrowDown'))
    s.tool.send(keyUp('ArrowDown'))
    expect(s.at('a')).toEqual([2.3, 3.3])
  })
})
