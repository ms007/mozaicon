import { createStore } from 'jotai'
import { describe, expect, it } from 'vitest'

import { activeIconAtom } from '@/store/atoms/project'
import { selectShapesCommand } from '@/store/commands/selectionCommands'
import { seedMove } from '@/test/fixtures/move'
import { makeIcon, makeRect } from '@/test/fixtures/shapes'
import { down, drag, dragStart, driveActive, keyDown } from '@/test/toolEvents'

import { paintPreviewDraftAtom } from './paintPreview'
import {
  activeGestureAtom,
  canStartNudgeAtom,
  displayedSelectionBboxAtom,
  isFrozenAtom,
  renderedShapeAtom,
} from './registry'

const R1 = { x: 2, y: 2, width: 4, height: 4 }
const R2 = { x: 10, y: 10, width: 6, height: 6 }

function setup(selection: string[] = ['r1']) {
  const store = createStore()
  store.set(
    activeIconAtom,
    makeIcon([
      makeRect({ id: 'r1', ...R1 }),
      makeRect({ id: 'r2', ...R2 }),
      makeRect({ id: 'hidden', x: 30, y: 30, width: 2, height: 2, visible: false }),
    ]),
  )
  if (selection.length > 0) store.set(selectShapesCommand, selection)
  return store
}

type Store = ReturnType<typeof setup>

const onShape = (id: string) => ({ hit: { kind: 'shape' as const, id } })

function move(store: Store, to: [number, number]) {
  const select = driveActive(store, 'select')
  select.send(down([3, 3], onShape('r1')), dragStart([3, 3], to, onShape('r1')))
  return select
}

function nudge(store: Store, tool: 'select' | 'rect' = 'select') {
  driveActive(store, tool).send(keyDown('ArrowRight'))
}

function resize(store: Store) {
  const handle = { hit: { kind: 'handle' as const, position: 'se' as const } }
  const select = driveActive(store, 'select')
  select.send(down([6, 6], handle), dragStart([6, 6], [10, 10], handle))
  return select
}

function draw(store: Store) {
  driveActive(store, 'rect').send(down([3, 5]), dragStart([3, 5], [10, 14]))
}

function marquee(store: Store, from: [number, number], to: [number, number], shift = false) {
  const mods = { shift }
  driveActive(store, 'select').send(down(from, { mods }), dragStart(from, to, { mods }))
}

describe('displayedSelectionBboxAtom per gesture kind', () => {
  it('no gesture: the visible selection bbox', () => {
    const store = setup(['r1', 'hidden'])
    expect(store.get(activeGestureAtom)).toBeNull()
    expect(store.get(displayedSelectionBboxAtom)).toEqual(R1)
  })

  it('move: the bbox of the moved shapes, translated', () => {
    const store = setup()
    move(store, [8, 6])
    expect(store.get(activeGestureAtom)?.kind).toBe('move')
    expect(store.get(displayedSelectionBboxAtom)).toEqual({ x: 7, y: 5, width: 4, height: 4 })
  })

  it('move: hidden when none of the frozen ids is a visible shape', () => {
    const store = setup([])
    seedMove(store, { ids: ['hidden'], dx: 1, dy: 1 })
    expect(store.get(displayedSelectionBboxAtom)).toBeNull()
  })

  it.each(['select', 'rect'] as const)(
    'nudge in %s: the bbox of the nudged shapes, translated',
    (tool) => {
      const store = setup()
      nudge(store, tool)
      expect(store.get(activeGestureAtom)?.kind).toBe('nudge')
      expect(store.get(displayedSelectionBboxAtom)).toEqual({ x: 3, y: 2, width: 4, height: 4 })
    },
  )

  it('resize: the union of the bboxes of the Geometry Overrides', () => {
    const store = setup()
    resize(store)
    expect(store.get(activeGestureAtom)?.kind).toBe('resize')
    expect(store.get(displayedSelectionBboxAtom)).toEqual({ x: 2, y: 2, width: 8, height: 8 })
  })

  it('draw: the bbox of the draft shape', () => {
    const store = setup()
    draw(store)
    expect(store.get(activeGestureAtom)?.kind).toBe('draw')
    expect(store.get(displayedSelectionBboxAtom)).toEqual({ x: 3, y: 5, width: 7, height: 9 })
  })

  it('marquee: the bbox of the preview selection', () => {
    const store = setup()
    marquee(store, [9, 9], [17, 17])
    expect(store.get(activeGestureAtom)?.kind).toBe('marquee')
    expect(store.get(displayedSelectionBboxAtom)).toEqual(R2)
  })

  it('marquee without hits falls through to the selection bbox', () => {
    const store = setup()
    marquee(store, [40, 40], [41, 41])
    expect(store.get(displayedSelectionBboxAtom)).toEqual(R1)
  })

  it('additive marquee without a preview hides the bbox', () => {
    const store = setup([])
    marquee(store, [40, 40], [41, 41], true)
    expect(store.get(activeGestureAtom)).toMatchObject({ kind: 'marquee', additive: true })
    expect(store.get(displayedSelectionBboxAtom)).toBeNull()
  })

  it('paint preview leaves the selection bbox; a gesture wins over it', () => {
    const store = setup()
    store.set(paintPreviewDraftAtom, { r1: { fill: '#ff0000' } })
    expect(store.get(displayedSelectionBboxAtom)).toEqual(R1)

    move(store, [8, 6])
    expect(store.get(displayedSelectionBboxAtom)).toEqual({ x: 7, y: 5, width: 4, height: 4 })
    expect(store.get(renderedShapeAtom('r1'))).toMatchObject({
      shape: { fill: '#ff0000' },
      offset: { dx: 5, dy: 3 },
    })
  })

  it('keeps its value by reference while the bbox does not change', () => {
    const store = setup()
    const select = move(store, [8, 6])
    const first = store.get(displayedSelectionBboxAtom)
    select.send(drag([8, 6]))
    expect(store.get(displayedSelectionBboxAtom)).toBe(first)
  })
})

describe('isFrozenAtom', () => {
  it.each([
    ['move', (s: Store) => move(s, [8, 6])],
    [
      'nudge',
      (s: Store) => {
        nudge(s)
      },
    ],
    ['resize', (s: Store) => void resize(s)],
    ['draw', draw],
  ])('is true during a %s', (_kind, start) => {
    const store = setup()
    start(store)
    expect(store.get(isFrozenAtom)).toBe(true)
  })

  it('is false without a gesture, during a marquee and during a paint preview', () => {
    const store = setup()
    expect(store.get(isFrozenAtom)).toBe(false)

    store.set(paintPreviewDraftAtom, { r1: { fill: '#ff0000' } })
    expect(store.get(isFrozenAtom)).toBe(false)
    store.set(paintPreviewDraftAtom, null)

    marquee(store, [9, 9], [17, 17])
    expect(store.get(isFrozenAtom)).toBe(false)
  })

  it('is false during a press below the threshold', () => {
    const store = setup()
    driveActive(store, 'select').send(down([3, 3], onShape('r1')))
    expect(store.get(isFrozenAtom)).toBe(false)
  })
})

describe('canStartNudgeAtom', () => {
  it('is true with no gesture and no paint preview', () => {
    expect(setup().get(canStartNudgeAtom)).toBe(true)
  })

  it.each([
    ['move', (s: Store) => move(s, [8, 6])],
    [
      'marquee',
      (s: Store) => {
        marquee(s, [9, 9], [17, 17])
      },
    ],
    ['resize', (s: Store) => void resize(s)],
    ['draw', draw],
    [
      'nudge',
      (s: Store) => {
        nudge(s)
      },
    ],
  ])('is false during a %s', (_kind, start) => {
    const store = setup()
    start(store)
    expect(store.get(canStartNudgeAtom)).toBe(false)
  })

  it('is false while a paint preview is open', () => {
    const store = setup()
    store.set(paintPreviewDraftAtom, { r1: { fill: '#ff0000' } })
    expect(store.get(canStartNudgeAtom)).toBe(false)
  })
})

describe('renderedShapeAtom', () => {
  it('is the stored shape without a gesture', () => {
    const store = setup()
    const r1 = store.get(activeIconAtom).shapes[0]
    expect(store.get(renderedShapeAtom('r1'))).toEqual({ shape: r1, offset: null })
    expect(store.get(renderedShapeAtom('missing'))).toBeUndefined()
  })

  it('applies the resize geometry', () => {
    const store = setup()
    resize(store)
    expect(store.get(renderedShapeAtom('r1'))).toMatchObject({
      shape: { id: 'r1', x: 2, y: 2, width: 8, height: 8 },
      offset: null,
    })
  })

  it('renders a Geometry Override whole, in place of the stored shape', () => {
    const store = setup()
    resize(store)
    // The freeze rules this out in the app. It shows that nothing of the stored shape is merged in.
    store.set(activeIconAtom, makeIcon([makeRect({ id: 'r1', ...R1, fill: '#123456' })]))
    expect(store.get(renderedShapeAtom('r1'))?.shape).toEqual(
      makeRect({ id: 'r1', x: 2, y: 2, width: 8, height: 8 }),
    )
  })

  it('merges the paint preview on top of a Geometry Override', () => {
    const store = setup()
    store.set(paintPreviewDraftAtom, { r1: { fill: '#ff0000' } })
    resize(store)
    expect(store.get(renderedShapeAtom('r1'))).toMatchObject({
      shape: { id: 'r1', x: 2, y: 2, width: 8, height: 8, fill: '#ff0000' },
      offset: null,
    })
  })

  it('is undefined when the stored shape of a Geometry Override is gone', () => {
    const store = setup()
    resize(store)
    store.set(activeIconAtom, makeIcon([]))
    expect(store.get(renderedShapeAtom('r1'))).toBeUndefined()
  })

  it('keeps an untouched shape, and an override that did not change, by reference', () => {
    const store = setup()
    const untouched = store.get(renderedShapeAtom('r2'))
    const select = resize(store)
    const resized = store.get(renderedShapeAtom('r1'))
    select.send(drag([10, 10]))
    expect(store.get(renderedShapeAtom('r1'))).toBe(resized)
    select.send(drag([12, 12]))
    expect(store.get(renderedShapeAtom('r1'))).not.toBe(resized)
    expect(store.get(renderedShapeAtom('r2'))).toBe(untouched)
  })

  it('applies the paint preview', () => {
    const store = setup()
    store.set(paintPreviewDraftAtom, { r1: { fill: '#ff0000', stroke: '#00ff00' } })
    expect(store.get(renderedShapeAtom('r1'))).toMatchObject({
      shape: { id: 'r1', ...R1, fill: '#ff0000', stroke: '#00ff00' },
      offset: null,
    })
  })

  it('carries the offset of a move that includes the shape', () => {
    const store = setup()
    move(store, [8, 6])
    expect(store.get(renderedShapeAtom('r1'))).toMatchObject({
      shape: { ...R1 },
      offset: { dx: 5, dy: 3 },
    })
    expect(store.get(renderedShapeAtom('r2'))?.offset).toBeNull()
  })

  it('carries the offset of a nudge that includes the shape', () => {
    const store = setup()
    nudge(store, 'rect')
    expect(store.get(renderedShapeAtom('r1'))?.offset).toEqual({ dx: 1, dy: 0 })
  })

  it('keeps an unaffected shape by reference while another shape moves', () => {
    const store = setup()
    const before = store.get(renderedShapeAtom('r2'))
    const select = move(store, [8, 6])
    select.send(drag([9, 7]))
    expect(store.get(renderedShapeAtom('r1'))?.offset).toEqual({ dx: 6, dy: 4 })
    expect(store.get(renderedShapeAtom('r2'))).toBe(before)
  })
})
