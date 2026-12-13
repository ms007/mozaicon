import { createStore } from 'jotai'
import { describe, expect, it } from 'vitest'

import { switchTool } from '@/features/canvas/input/activeTool'
import type { Modifiers } from '@/features/canvas/input/events'
import { quantizeRect } from '@/lib/geometry/quantize'
import { isFrozenAtom } from '@/store/atoms/gestures/registry'
import { activeHistoryAtom } from '@/store/atoms/history'
import { activeIconAtom } from '@/store/atoms/project'
import { snapToPixelGridAtom } from '@/store/atoms/snapToPixelGrid'
import { makeIcon } from '@/test/fixtures/shapes'
import { drawDraftAtom } from '@/test/gestureViews'
import { cancel, down, drag, dragStart, drive, up } from '@/test/toolEvents'
import type { Shape } from '@/types/shapes'

import { rectTool } from './rect'

type Point = [number, number]

function setup(snap = true) {
  const store = createStore()
  store.set(activeIconAtom, makeIcon([]))
  store.set(snapToPixelGridAtom, snap)
  switchTool(store, rectTool.id)
  const driver = drive(rectTool, store, { oneShot: true })
  return {
    store,
    ...driver,
    shapes: () => store.get(activeIconAtom).shapes,
    entries: () => store.get(activeHistoryAtom).undo.length,
    draft: () => store.get(drawDraftAtom),
  }
}

function box(shape: Shape | null | undefined) {
  if (!shape) return null
  return quantizeRect({ x: shape.x, y: shape.y, width: shape.width, height: shape.height })
}

function draw(t: ReturnType<typeof setup>, from: Point, to: Point, mods: Partial<Modifiers> = {}) {
  t.send(down(from, { mods }))
  t.send(dragStart(from, to, { mods }))
  t.send(drag(to, { mods }))
  const draft = box(t.draft())
  t.send(up(to, { wasDrag: true, mods }))
  return { draft, committed: box(t.shapes().at(-1)) }
}

const rect = (x: number, y: number, width: number, height: number) => ({ x, y, width, height })

describe('createDragTool (rect): Snap to Pixel Grid on', () => {
  it.each<[string, Point, Point, Partial<Modifiers>, ReturnType<typeof rect>]>([
    ['draw', [3.4, 5.7], [10.1, 9.9], {}, rect(3, 6, 7, 4)],
    ['draw up and left', [10.3, 10.4], [7.2, 8.1], {}, rect(7, 8, 3, 2)],
    ['draw with Shift', [2.2, 2.2], [7.6, 5.1], { shift: true }, rect(2, 2, 6, 6)],
    ['draw with Alt', [10.3, 10.4], [13.2, 12.6], { alt: true }, rect(7, 7, 6, 6)],
  ])('%s: the draft and the commit land on the grid', (_name, from, to, mods, expected) => {
    const t = setup()
    const { draft, committed } = draw(t, from, to, mods)
    expect(committed).toEqual(expected)
    expect(draft).toEqual(committed)
    expect(t.entries()).toBe(1)
  })

  it('a click places the default rectangle on the nearest grid point', () => {
    const t = setup()
    t.send(down([5.6, 3.2]))
    t.send(up([5.6, 3.2]))
    expect(box(t.shapes().at(-1))).toEqual(rect(6, 3, 4, 4))
  })

  it('a tiny drag still draws a rectangle at least 1 wide and 1 high', () => {
    const t = setup()
    const { draft, committed } = draw(t, [3.1, 3.1], [3.3, 3.4])
    expect(committed).toEqual(rect(3, 3, 1, 1))
    expect(draft).toEqual(committed)
  })

  it('a tiny drag with Alt still draws a rectangle at least 1 wide and 1 high', () => {
    const t = setup()
    expect(draw(t, [3.1, 3.1], [3.3, 3.4], { alt: true }).committed).toEqual(rect(3, 3, 1, 1))
  })

  it('the draft follows the grid point nearest to the pointer while dragging', () => {
    const t = setup()
    t.send(down([3.4, 5.7]))
    t.send(dragStart([3.4, 5.7], [6.2, 7.2]))
    expect(box(t.draft())).toEqual(rect(3, 6, 3, 1))
    t.send(drag([8.6, 9.4]))
    expect(box(t.draft())).toEqual(rect(3, 6, 6, 3))
  })

  it('turning the setting off during a drag does not affect that drag', () => {
    const t = setup()
    t.send(down([3.4, 5.7]))
    t.send(dragStart([3.4, 5.7], [6.2, 7.2]))
    t.store.set(snapToPixelGridAtom, false)
    t.send(drag([10.1, 9.9]))
    expect(box(t.draft())).toEqual(rect(3, 6, 7, 4))
    t.send(up([10.1, 9.9], { wasDrag: true }))
    expect(box(t.shapes().at(-1))).toEqual(rect(3, 6, 7, 4))
  })

  it('turning the setting on during a drag does not affect that drag', () => {
    const t = setup(false)
    t.send(down([3.4, 5.7]))
    t.send(dragStart([3.4, 5.7], [6.2, 7.2]))
    t.store.set(snapToPixelGridAtom, true)
    t.send(up([10.1, 9.9], { wasDrag: true }))
    expect(box(t.shapes().at(-1))).toEqual(rect(3.4, 5.7, 6.7, 4.2))
  })

  it('a click reads the setting at the up', () => {
    const t = setup(false)
    t.send(down([5.6, 3.2]))
    t.store.set(snapToPixelGridAtom, true)
    t.send(up([5.6, 3.2]))
    expect(box(t.shapes().at(-1))).toEqual(rect(6, 3, 4, 4))
  })

  it('Escape cancels a snapped draw without adding a shape', () => {
    const t = setup()
    t.send(down([3.4, 5.7]))
    t.send(dragStart([3.4, 5.7], [10.1, 9.9]))
    t.send(cancel('escape'))
    expect(t.state()).toEqual({ s: 'idle' })
    expect(t.draft()).toBeNull()
    expect(t.store.get(isFrozenAtom)).toBe(false)
    expect(t.shapes()).toHaveLength(0)
    expect(t.entries()).toBe(0)
  })
})

describe('createDragTool (rect): Snap to Pixel Grid off', () => {
  it('draws through the exact pointer positions', () => {
    const t = setup(false)
    const { draft, committed } = draw(t, [3.4, 5.7], [10.1, 9.9])
    expect(committed).toEqual(rect(3.4, 5.7, 6.7, 4.2))
    expect(draft).toEqual(committed)
  })

  it('a click places the default rectangle at the exact press point', () => {
    const t = setup(false)
    t.send(down([5.6, 3.2]))
    t.send(up([5.6, 3.2]))
    expect(box(t.shapes().at(-1))).toEqual(rect(5.6, 3.2, 4, 4))
  })
})
