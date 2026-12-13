import { createStore } from 'jotai'
import { describe, expect, it } from 'vitest'

import { switchTool } from '@/features/canvas/input/activeTool'
import type { CanvasEvent, Hit, KeyInput, Modifiers } from '@/features/canvas/input/events'
import { quantizeRect } from '@/lib/geometry/quantize'
import { quantize } from '@/lib/util/number'
import { renderedShapeAtom } from '@/store/atoms/gestures/registry'
import { activeIconAtom } from '@/store/atoms/project'
import { snapToPixelGridAtom } from '@/store/atoms/snapToPixelGrid'
import { makeIcon, makeRect } from '@/test/fixtures/shapes'
import { drawDraftAtom, resizeDraftAtom } from '@/test/gestureViews'
import { countUndoSteps } from '@/test/history'
import { seedSelection } from '@/test/seedSelection'
import { down, drag, dragStart, drive, keyDown, keyUp, NO_MODS, up } from '@/test/toolEvents'
import type { Shape } from '@/types/shapes'

import { rectTool } from './rect'
import { selectTool } from './select'

type Point = [number, number]
type Box = [number, number, number, number]

const G = keyDown('g', { code: 'KeyG' })
const G_UP = keyUp('g', { code: 'KeyG' })

const boxOf = (s: { x: number; y: number; width: number; height: number } | null | undefined) => {
  if (!s) return null
  const { x, y, width, height } = quantizeRect(s)
  return [x, y, width, height]
}

function drawSetup(snap: boolean) {
  const store = createStore()
  store.set(activeIconAtom, makeIcon([]))
  store.set(snapToPixelGridAtom, snap)
  switchTool(store, rectTool.id)
  const t = drive(rectTool, store, { oneShot: true })
  return {
    store,
    ...t,
    draft: () => boxOf(store.get(drawDraftAtom)),
    committed: () => boxOf(store.get(activeIconAtom).shapes.at(-1)),
  }
}

function beginDraw(
  t: ReturnType<typeof drawSetup>,
  from: Point,
  to: Point,
  mods: Partial<Modifiers> = {},
  between: CanvasEvent[] = [],
) {
  t.send(down(from, { mods }))
  for (const ev of between) t.send(ev)
  t.send(dragStart(from, to, { mods }))
  t.send(drag(to, { mods }))
}

describe('holding G while drawing', () => {
  it('inverts snapping for the end point while the setting is on, without pointer movement', () => {
    const t = drawSetup(true)
    beginDraw(t, [3.4, 5.7], [10.1, 9.9])
    expect(t.draft()).toEqual([3, 6, 7, 4])

    t.send(G)
    expect(t.draft()).toEqual([3, 6, 7.1, 3.9])

    t.send(G_UP)
    expect(t.draft()).toEqual([3, 6, 7, 4])

    t.send(G)
    const draft = t.draft()
    t.send(up([10.1, 9.9], { wasDrag: true }))
    expect(t.committed()).toEqual(draft)
    expect(t.store.get(snapToPixelGridAtom)).toBe(true)
  })

  it('inverts snapping for the end point while the setting is off; the start stays put', () => {
    const t = drawSetup(false)
    beginDraw(t, [3.4, 5.7], [10.1, 9.9])
    expect(t.draft()).toEqual([3.4, 5.7, 6.7, 4.2])

    t.send(G)
    expect(t.draft()).toEqual([3.4, 5.7, 6.6, 4.3])

    t.send(up([10.1, 9.9], { wasDrag: true }))
    expect(t.committed()).toEqual([3.4, 5.7, 6.6, 4.3])
    expect(t.store.get(snapToPixelGridAtom)).toBe(false)
  })

  it('counts a G pressed between the down and the drag-start', () => {
    const t = drawSetup(true)
    beginDraw(t, [3.4, 5.7], [10.1, 9.9], {}, [G])
    expect(t.draft()).toEqual([3, 6, 7.1, 3.9])
  })

  it('counts a G released between the down and the drag-start', () => {
    const t = drawSetup(true)
    beginDraw(t, [3.4, 5.7], [10.1, 9.9], {}, [G, G_UP])
    expect(t.draft()).toEqual([3, 6, 7, 4])
  })

  it('works with Shift held, as a capital G', () => {
    const t = drawSetup(true)
    beginDraw(t, [2.2, 2.2], [7.6, 5.1], { shift: true })
    expect(t.draft()).toEqual([2, 2, 6, 6])

    t.send(keyDown('G', { code: 'KeyG', mods: { shift: true } }))
    expect(t.draft()).toEqual([2, 2, 5.6, 5.6])

    t.send(keyUp('G', { code: 'KeyG', mods: { shift: true } }))
    expect(t.draft()).toEqual([2, 2, 6, 6])
  })

  it('works with Alt when macOS reports another character', () => {
    const t = drawSetup(true)
    beginDraw(t, [10.3, 10.4], [13.2, 12.6], { alt: true })
    expect(t.draft()).toEqual([7, 7, 6, 6])

    t.send(keyDown('©', { code: 'KeyG', mods: { alt: true } }))
    expect(t.draft()).toEqual([6.8, 7.4, 6.4, 5.2])

    t.send(keyUp('©', { code: 'KeyG', mods: { alt: true } }))
    expect(t.draft()).toEqual([7, 7, 6, 6])
  })

  it('a release with Ctrl held still ends the inversion', () => {
    const t = drawSetup(true)
    beginDraw(t, [3.4, 5.7], [10.1, 9.9])
    t.send(G)
    t.send(keyUp('g', { code: 'KeyG', mods: { ctrl: true } }))
    expect(t.draft()).toEqual([3, 6, 7, 4])
  })

  it.each<[string, Partial<Modifiers>]>([
    ['Ctrl+G', { ctrl: true }],
    ['Cmd+G', { meta: true }],
  ])('%s is not captured and changes nothing', (_name, mods) => {
    const t = drawSetup(true)
    beginDraw(t, [3.4, 5.7], [10.1, 9.9])
    const input: KeyInput = { key: 'g', code: 'KeyG', mods: { ...NO_MODS, ...mods } }
    expect(rectTool.capturesKey(t.state(), input)).toBe(false)
    t.send({ type: 'key-down', repeat: false, ...input })
    expect(t.draft()).toEqual([3, 6, 7, 4])
  })

  it('captures G from the press on, in either case and by code', () => {
    const t = drawSetup(true)
    const capture = (key: string, code: string, mods: Partial<Modifiers> = {}) =>
      rectTool.capturesKey(t.state(), { key, code, mods: { ...NO_MODS, ...mods } })
    expect(capture('g', 'KeyG')).toBe(false)

    t.send(down([3, 3]))
    expect(capture('g', 'KeyG')).toBe(true)
    expect(capture('G', '', { shift: true })).toBe(true)
    expect(capture('©', 'KeyG', { alt: true })).toBe(true)
    expect(capture('h', 'KeyH')).toBe(false)
  })

  it('a click ignores G and places the default rectangle by the setting', () => {
    const t = drawSetup(true)
    t.send(down([5.6, 3.2]))
    t.send(G)
    t.send(up([5.6, 3.2]))
    expect(t.committed()).toEqual([6, 3, 4, 4])
  })
})

const shapeHit = (id: string): { hit: Hit } => ({ hit: { kind: 'shape', id } })
const handleHit: { hit: Hit } = { hit: { kind: 'handle', position: 'se' } }

function selectSetup(shapes: Shape[], snap: boolean) {
  const store = createStore()
  store.set(activeIconAtom, makeIcon(shapes))
  store.set(snapToPixelGridAtom, snap)
  seedSelection(
    store,
    shapes.map((s) => s.id),
  )
  const t = drive(selectTool, store)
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
  const resized = (id: string): Box | null => {
    const rect = store.get(resizeDraftAtom)?.[id]
    return rect ? (boxOf(rect) as Box) : null
  }
  const size = (id: string): Box => {
    const shape = store.get(activeIconAtom).shapes.find((s) => s.id === id)
    if (!shape) throw new Error(`no shape ${id}`)
    return [shape.x, shape.y, shape.width, shape.height]
  }
  return {
    store,
    ...t,
    at,
    drawn,
    resized,
    size,
    newEntries: () => countUndoSteps(store) - entries,
  }
}

const square = (id: string, x: number, y: number) =>
  makeRect({ id, x, y, width: 4, height: 4, strokeWidth: 0 })

describe('holding G while moving', () => {
  function beginMove(t: ReturnType<typeof selectSetup>, between: CanvasEvent[] = []) {
    t.send(down([3, 3], shapeHit('a')))
    for (const ev of between) t.send(ev)
    t.send(dragStart([3, 3], [6.4, 4.6], shapeHit('a')))
    t.send(drag([6.4, 4.6]))
  }

  it('inverts snapping while the setting is on, without pointer movement', () => {
    const t = selectSetup([square('a', 2, 2)], true)
    beginMove(t)
    expect(t.drawn('a')).toEqual([5, 4])

    t.send(G)
    expect(t.drawn('a')).toEqual([5.4, 3.6])

    t.send(G_UP)
    expect(t.drawn('a')).toEqual([5, 4])

    t.send(G)
    t.send(up([6.4, 4.6], { wasDrag: true }))
    expect(t.at('a')).toEqual([5.4, 3.6])
    expect(t.newEntries()).toBe(1)
    expect(t.store.get(snapToPixelGridAtom)).toBe(true)
  })

  it('inverts snapping while the setting is off', () => {
    const t = selectSetup([square('a', 2, 2)], false)
    beginMove(t)
    expect(t.drawn('a')).toEqual([5.4, 3.6])

    t.send(G)
    expect(t.drawn('a')).toEqual([5, 4])

    t.send(up([6.4, 4.6], { wasDrag: true }))
    expect(t.at('a')).toEqual([5, 4])
  })

  it('counts a G pressed between the down and the drag-start', () => {
    const t = selectSetup([square('a', 2, 2)], false)
    beginMove(t, [G])
    expect(t.drawn('a')).toEqual([5, 4])
  })

  it('works with Shift: the locked axis stays exact', () => {
    const t = selectSetup([square('a', 2.3, 2.3)], false)
    t.send(down([3, 3], { ...shapeHit('a'), mods: { shift: true } }))
    t.send(dragStart([3, 3], [4, 3], { ...shapeHit('a'), mods: { shift: true } }))
    t.send(drag([4, 3], { mods: { shift: true } }))
    t.send(keyDown('G', { code: 'KeyG', mods: { shift: true } }))
    expect(t.drawn('a')).toEqual([3, 2.3])
    t.send(up([4, 3], { wasDrag: true, mods: { shift: true } }))
    expect(t.at('a')).toEqual([3, 2.3])
  })

  it('works with Alt when macOS reports another character', () => {
    const t = selectSetup([square('a', 2, 2)], true)
    beginMove(t)
    t.send(keyDown('©', { code: 'KeyG', mods: { alt: true } }))
    expect(t.drawn('a')).toEqual([5.4, 3.6])
  })

  it('a select-and-move snaps by the moved shape when G turns snapping on', () => {
    const t = selectSetup([square('a', 2.3, 2.3), square('b', 10.5, 10.5)], false)
    seedSelection(t.store, ['b'])
    t.send(down([3, 3], shapeHit('a')))
    t.send(G)
    t.send(dragStart([3, 3], [4, 3], shapeHit('a')))
    t.send(up([4, 3], { wasDrag: true }))
    expect(t.at('a')).toEqual([3, 2])
    expect(t.at('b')).toEqual([10.5, 10.5])
  })
})

describe('holding G while resizing', () => {
  function beginResize(t: ReturnType<typeof selectSetup>, between: CanvasEvent[] = []) {
    t.send(down([6, 6], handleHit))
    for (const ev of between) t.send(ev)
    t.send(dragStart([6, 6], [8.6, 7.3], handleHit))
    t.send(drag([8.6, 7.3]))
  }

  it('inverts snapping while the setting is on, without pointer movement', () => {
    const t = selectSetup([square('a', 2, 2)], true)
    beginResize(t)
    expect(t.resized('a')).toEqual([2, 2, 7, 5])

    t.send(G)
    expect(t.resized('a')).toEqual([2, 2, 6.6, 5.3])

    t.send(G_UP)
    expect(t.resized('a')).toEqual([2, 2, 7, 5])

    t.send(G)
    t.send(up([8.6, 7.3], { wasDrag: true }))
    expect(boxOf(toRect(t.size('a')))).toEqual([2, 2, 6.6, 5.3])
    expect(t.store.get(snapToPixelGridAtom)).toBe(true)
  })

  it('inverts snapping while the setting is off', () => {
    const t = selectSetup([square('a', 2, 2)], false)
    beginResize(t)
    expect(t.resized('a')).toEqual([2, 2, 6.6, 5.3])

    t.send(G)
    expect(t.resized('a')).toEqual([2, 2, 7, 5])

    t.send(up([8.6, 7.3], { wasDrag: true }))
    expect(t.size('a')).toEqual([2, 2, 7, 5])
  })

  it('counts a G pressed between the down and the drag-start', () => {
    const t = selectSetup([square('a', 2, 2)], false)
    beginResize(t, [G])
    expect(t.resized('a')).toEqual([2, 2, 7, 5])
  })

  it('works with Alt when macOS reports another character', () => {
    const t = selectSetup([square('a', 2, 2)], false)
    t.send(down([6, 6], { ...handleHit, mods: { alt: true } }))
    t.send(dragStart([6, 6], [8.6, 7.3], { ...handleHit, mods: { alt: true } }))
    t.send(drag([8.6, 7.3], { mods: { alt: true } }))
    t.send(keyDown('©', { code: 'KeyG', mods: { alt: true } }))
    expect(t.resized('a')).toEqual([-1, 1, 10, 6])
  })
})

describe('what does not capture G', () => {
  it('the marquee', () => {
    const t = selectSetup([square('a', 2, 2)], true)
    const input: KeyInput = { key: 'g', code: 'KeyG', mods: NO_MODS }
    t.send(down([20, 20]))
    expect(selectTool.capturesKey(t.state(), input)).toBe(false)
    t.send(dragStart([20, 20], [25, 25]))
    expect(t.state().s).toBe('marquee')
    expect(selectTool.capturesKey(t.state(), input)).toBe(false)
  })

  it('an idle tool', () => {
    const t = selectSetup([square('a', 2, 2)], true)
    expect(selectTool.capturesKey(t.state(), { key: 'g', code: 'KeyG', mods: NO_MODS })).toBe(false)
  })
})

function toRect([x, y, width, height]: Box) {
  return { x, y, width, height }
}
