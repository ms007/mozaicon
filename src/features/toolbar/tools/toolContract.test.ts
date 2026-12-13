import fc from 'fast-check'
import { createStore } from 'jotai'
import { describe, expect, it } from 'vitest'

import { sendToolEvent, toolStateAtom } from '@/features/canvas/input/applyTransition'
import type { CancelReason, CanvasEvent, Hit, PointerInfo } from '@/features/canvas/input/events'
import type { Modifiers } from '@/features/canvas/input/events'
import type { HandlePosition } from '@/features/canvas/resizeGeometry'
import { TOOL_REGISTRY } from '@/features/toolbar/registry'
import { screenDistance } from '@/lib/geometry/distance'
import { activeGestureAtom } from '@/store/atoms/gestures/registry'
import { activeHistoryAtom } from '@/store/atoms/history'
import { activeIconAtom } from '@/store/atoms/project'
import { snapToPixelGridAtom } from '@/store/atoms/snapToPixelGrid'
import { selectShapesCommand } from '@/store/commands/selectionCommands'
import { makeIcon, makeRect } from '@/test/fixtures/shapes'
import { cancel, down, drag, dragStart, keyDown, keyUp, NO_MODS, up } from '@/test/toolEvents'
import type { Shape } from '@/types/shapes'

import type { AnyTool } from './types'

type Store = ReturnType<typeof createStore>

const SHAPE_IDS = ['a', 'b', 'c']
const HANDLES: HandlePosition[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']
const REASONS: CancelReason[] = ['escape', 'pointercancel', 'deactivate', 'blur']

function seededStore(snap: boolean): Store {
  const store = createStore()
  store.set(snapToPixelGridAtom, snap)
  store.set(
    activeIconAtom,
    makeIcon([
      makeRect({ id: 'a', x: 0, y: 0 }),
      makeRect({ id: 'b', x: 12, y: 0 }),
      makeRect({ id: 'c', x: 0, y: 12, locked: true }),
    ]),
  )
  store.set(selectShapesCommand, ['a'])
  return store
}

function entries(store: Store) {
  return store.get(activeHistoryAtom).undo
}

function shapes(store: Store): Shape[] {
  return store.get(activeIconAtom).shapes
}

type Gesture = { shapes: Shape[]; entries: number }

// Checks I4 to I6 around every event the tool receives.
function contractProbe(tool: AnyTool, store: Store) {
  let gesture: Gesture | null = null
  return (ev: CanvasEvent) => {
    const wasBusy = tool.isBusy(store.get(toolStateAtom(tool)))
    if (!wasBusy) gesture = { shapes: shapes(store), entries: entries(store).length }

    sendToolEvent(store, tool, ev, { oneShot: false })

    const state = store.get(toolStateAtom(tool))
    const resting = state.s === 'idle' || state.s.startsWith('pressing')
    expect(tool.gesture(state, store.get) === null, 'a gesture exactly past a press').toBe(resting)

    const busy = tool.isBusy(state)
    if (!busy) expect(store.get(activeGestureAtom), 'I4: idle leaves no draft').toBeNull()
    if (busy || !gesture) return

    const written = entries(store).slice(gesture.entries)
    expect(written.length, 'I5: one gesture writes at most one entry').toBeLessThanOrEqual(1)
    if (ev.type === 'cancel') {
      expect(shapes(store), 'I6: cancel leaves the shapes unchanged').toEqual(gesture.shapes)
      for (const entry of written) {
        expect(entry.after.shapes, 'I6: a cancel entry changes only the selection').toEqual(
          entry.before.shapes,
        )
      }
    }
    gesture = null
  }
}

const shapeHit = (id: string): Hit => ({ kind: 'shape', id })
const handleHit = (position: HandlePosition): Hit => ({ kind: 'handle', position })
const HAND_HITS: Hit[] = [{ kind: 'empty' }, shapeHit('a'), shapeHit('b'), handleHit('se')]

const SNAP_SETTINGS = [false, true]

describe.each(
  TOOL_REGISTRY.flatMap((d) => SNAP_SETTINGS.map((snap) => [d.id, snap, d.tool] as const)),
)('tool contract: %s, Snap to Pixel Grid %s', (_id, snap, tool) => {
  it('I4: a tool starts in idle with no draft', () => {
    const store = seededStore(snap)
    expect(tool.isBusy(store.get(toolStateAtom(tool)))).toBe(false)
    expect(store.get(activeGestureAtom)).toBeNull()
    expect(tool.gesture(store.get(toolStateAtom(tool)), store.get)).toBeNull()
  })

  describe.each(
    HAND_HITS.map((hit) => [hit.kind === 'shape' ? `shape ${hit.id}` : hit.kind, hit] as const),
  )('press on %s', (_name, hit) => {
    it('I4, I5: a click returns to idle with at most one entry', () => {
      const store = seededStore(snap)
      const send = contractProbe(tool, store)
      send(down([2, 2], { hit }))
      send(up([2, 2]))
      expect(tool.isBusy(store.get(toolStateAtom(tool)))).toBe(false)
    })

    it('I4, I5: a drag returns to idle with at most one entry', () => {
      const store = seededStore(snap)
      const send = contractProbe(tool, store)
      send(down([2, 2], { hit }))
      send(dragStart([2, 2], [6, 5], { hit }))
      send(drag([9, 8]))
      send(up([9, 8], { wasDrag: true }))
      expect(tool.isBusy(store.get(toolStateAtom(tool)))).toBe(false)
    })

    it('a drag places every shape it repositions on the grid exactly when snapping is on', () => {
      const store = seededStore(snap)
      const before = new Map(shapes(store).map((shape) => [shape.id, shape]))
      const send = contractProbe(tool, store)
      send(down([2.3, 2.3], { hit }))
      send(dragStart([2.3, 2.3], [6.45, 5.1], { hit }))
      send(drag([9.65, 8.45]))
      send(up([9.65, 8.45], { wasDrag: true }))
      const repositioned = shapes(store).filter((shape) => {
        const old = before.get(shape.id)
        return old?.x !== shape.x || old.y !== shape.y
      })
      for (const shape of repositioned) {
        const onGrid = Number.isInteger(shape.x) && Number.isInteger(shape.y)
        expect(onGrid, `shape ${shape.id} at ${String(shape.x)}, ${String(shape.y)}`).toBe(snap)
      }
    })

    it('holding G places the repositioned shapes on the grid exactly when snapping is off', () => {
      const store = seededStore(snap)
      const before = new Map(shapes(store).map((shape) => [shape.id, shape]))
      const send = contractProbe(tool, store)
      send(down([2.3, 2.3], { hit }))
      send(keyDown('g', { code: 'KeyG' }))
      send(dragStart([2.3, 2.3], [6.45, 5.1], { hit }))
      send(drag([9.65, 8.45]))
      send(keyUp('g', { code: 'KeyG' }))
      send(keyDown('g', { code: 'KeyG' }))
      send(up([9.65, 8.45], { wasDrag: true }))
      expect(store.get(snapToPixelGridAtom), 'G leaves the setting alone').toBe(snap)
      for (const shape of shapes(store)) {
        const old = before.get(shape.id)
        // While drawing, G affects the end point only.
        const [x, y] = old ? [shape.x, shape.y] : [shape.x + shape.width, shape.y + shape.height]
        if (old?.x === shape.x && old.y === shape.y) continue
        const onGrid = Number.isInteger(x) && Number.isInteger(y)
        expect(onGrid, `shape ${shape.id} at ${String(x)}, ${String(y)}`).toBe(!snap)
      }
    })

    it.each(REASONS)(
      'I4, I6: cancel (%s) below the threshold leaves the shapes as they were',
      (reason) => {
        const store = seededStore(snap)
        const send = contractProbe(tool, store)
        send(down([2, 2], { hit }))
        send(cancel(reason))
        expect(tool.isBusy(store.get(toolStateAtom(tool)))).toBe(false)
      },
    )

    it.each(REASONS)(
      'I4, I6: cancel (%s) past the threshold leaves the shapes as they were',
      (reason) => {
        const store = seededStore(snap)
        const send = contractProbe(tool, store)
        send(down([2, 2], { hit }))
        send(dragStart([2, 2], [6, 5], { hit }))
        send(drag([9, 8]))
        send(cancel(reason))
        expect(tool.isBusy(store.get(toolStateAtom(tool)))).toBe(false)
      },
    )
  })

  it.each(HANDLES)(
    'a resize from %s puts the dragged edges on the grid exactly when snapping is on',
    (handle) => {
      const store = seededStore(snap)
      const send = contractProbe(tool, store)
      const start = shapes(store).find((shape) => shape.id === 'a')
      if (!start) throw new Error('no shape a')
      const from: [number, number] = [
        handle.includes('w') ? start.x : start.x + start.width,
        handle.includes('n') ? start.y : start.y + start.height,
      ]
      const to: [number, number] = [from[0] + 1.35, from[1] + 1.45]
      const hit = handleHit(handle)
      send(down(from, { hit }))
      send(dragStart(from, to, { hit }))
      send(drag(to))
      send(up(to, { wasDrag: true }))
      const resized = shapes(store).find((shape) => shape.id === 'a')
      if (!resized || resized === start) return
      const edges = [
        ...(handle.includes('w') ? [resized.x] : []),
        ...(handle.includes('e') ? [resized.x + resized.width] : []),
        ...(handle.includes('n') ? [resized.y] : []),
        ...(handle.includes('s') ? [resized.y + resized.height] : []),
      ]
      for (const edge of edges) expect(Number.isInteger(edge), `edge at ${String(edge)}`).toBe(snap)
    },
  )

  describe('arrow keys', () => {
    it('I4, I5: a nudge from the first key-down to the last key-up writes one entry', () => {
      const store = seededStore(snap)
      const send = contractProbe(tool, store)
      send(keyDown('ArrowRight'))
      expect(tool.isBusy(store.get(toolStateAtom(tool)))).toBe(true)
      send(keyDown('ArrowRight', { repeat: true }))
      send(keyDown('ArrowDown', { mods: { shift: true } }))
      send(keyUp('ArrowRight'))
      send(keyUp('ArrowDown'))
      expect(tool.isBusy(store.get(toolStateAtom(tool)))).toBe(false)
      expect(entries(store)).toHaveLength(2)
    })

    it.each(REASONS)(
      'I4, I6: cancel (%s) during a nudge leaves the shapes as they were',
      (reason) => {
        const store = seededStore(snap)
        const send = contractProbe(tool, store)
        send(keyDown('ArrowLeft'))
        send(keyDown('ArrowUp', { repeat: true }))
        send(cancel(reason))
        expect(tool.isBusy(store.get(toolStateAtom(tool)))).toBe(false)
        expect(entries(store)).toHaveLength(1)
      },
    )
  })

  it('I4 to I6 hold for random event sequences', () => {
    fc.assert(
      fc.property(fc.array(actionArb, { maxLength: 40 }), (actions) => {
        const store = seededStore(snap)
        const send = contractProbe(tool, store)
        const dispatch = dispatcherModel(tool, store, send)
        for (const action of actions) dispatch(action)
      }),
      { numRuns: 200 },
    )
  })
})

type Action =
  | { kind: 'press'; screen: [number, number]; hit: Hit; mods: Modifiers; pointerId: number }
  | { kind: 'move'; screen: [number, number]; mods: Modifiers }
  | { kind: 'release'; screen: [number, number]; mods: Modifiers }
  | { kind: 'hover'; screen: [number, number]; hit: Hit }
  | { kind: 'leave' }
  | { kind: 'cancel'; reason: CancelReason }
  | { kind: 'key'; key: [string, string]; up: boolean; repeat: boolean; mods: Modifiers }

const screenArb = fc.tuple(fc.integer({ min: 0, max: 300 }), fc.integer({ min: 0, max: 300 }))
const modsArb = fc.record({
  shift: fc.boolean(),
  alt: fc.boolean(),
  meta: fc.boolean(),
  ctrl: fc.boolean(),
})
const hitArb: fc.Arbitrary<Hit> = fc.oneof(
  fc.constant<Hit>({ kind: 'empty' }),
  fc.constantFrom(...SHAPE_IDS).map(shapeHit),
  fc.constantFrom(...HANDLES).map(handleHit),
)

const actionArb: fc.Arbitrary<Action> = fc.oneof(
  fc.record({
    kind: fc.constant('press' as const),
    screen: screenArb,
    hit: hitArb,
    mods: modsArb,
    pointerId: fc.constantFrom(1, 2),
  }),
  fc.record({ kind: fc.constant('move' as const), screen: screenArb, mods: modsArb }),
  fc.record({ kind: fc.constant('release' as const), screen: screenArb, mods: modsArb }),
  fc.record({ kind: fc.constant('hover' as const), screen: screenArb, hit: hitArb }),
  fc.constant<Action>({ kind: 'leave' }),
  fc.record({ kind: fc.constant('cancel' as const), reason: fc.constantFrom(...REASONS) }),
  fc.record({
    kind: fc.constant('key' as const),
    key: fc.constantFrom<[string, string]>(
      ['ArrowLeft', 'ArrowLeft'],
      ['ArrowUp', 'ArrowUp'],
      ['ArrowRight', 'ArrowRight'],
      ['ArrowDown', 'ArrowDown'],
      ['Enter', 'Enter'],
      ['Backspace', 'Backspace'],
      ['a', 'KeyA'],
      ['g', 'KeyG'],
      ['G', 'KeyG'],
      ['©', 'KeyG'],
    ),
    up: fc.boolean(),
    repeat: fc.boolean(),
    mods: modsArb,
  }),
)

function info(screen: [number, number], mods: Modifiers, pointerId = 1): PointerInfo {
  const [x, y] = screen
  return { point: { x: x / 10, y: y / 10 }, screen: { x, y }, mods, pointerId }
}

// The event protocol of spec §5.2, so sequences only hold what the dispatcher can deliver.
function dispatcherModel(tool: AnyTool, store: Store, send: (ev: CanvasEvent) => void) {
  let press: { origin: PointerInfo; hit: Hit; dragging: boolean; dropped: boolean } | null = null
  const busy = () => tool.isBusy(store.get(toolStateAtom(tool)))
  const state = () => store.get(toolStateAtom(tool))

  return (action: Action) => {
    if (action.kind === 'press') {
      if (press || busy()) return
      const origin = info(action.screen, action.mods, action.pointerId)
      press = { origin, hit: action.hit, dragging: false, dropped: false }
      send({ type: 'down', hit: action.hit, heldKeys: [], ...origin })
    } else if (action.kind === 'move') {
      if (!press || press.dropped) return
      const at = info(action.screen, action.mods, press.origin.pointerId)
      if (press.dragging) {
        send({ type: 'drag', ...at })
      } else if (screenDistance(press.origin.screen, at.screen) >= tool.dragThreshold(state())) {
        press.dragging = true
        send({ type: 'drag-start', origin: press.origin, hit: press.hit, ...at })
      }
    } else if (action.kind === 'release') {
      if (!press) return
      const { dropped, dragging, origin } = press
      press = null
      if (!dropped)
        send({
          type: 'up',
          wasDrag: dragging,
          ...info(action.screen, action.mods, origin.pointerId),
        })
    } else if (action.kind === 'hover') {
      if (!press) send({ type: 'hover', hit: action.hit, ...info(action.screen, NO_MODS) })
    } else if (action.kind === 'leave') {
      if (!press) send({ type: 'leave' })
    } else if (action.kind === 'cancel') {
      if (!busy()) return
      if (press) press.dropped = true
      send({ type: 'cancel', reason: action.reason })
    } else {
      const [key, code] = action.key
      const input = { key, code, mods: action.mods }
      if (!tool.capturesKey(state(), input)) return
      send(
        action.up
          ? { type: 'key-up', ...input }
          : { type: 'key-down', repeat: action.repeat, ...input },
      )
    }
  }
}
