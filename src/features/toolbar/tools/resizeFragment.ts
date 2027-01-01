import { match } from 'ts-pattern'

import type { CanvasEvent, PointerInfo } from '@/features/canvas/input/events'
import { pointerInfo } from '@/features/canvas/input/events'
import { RESIZE_CURSOR } from '@/features/canvas/resizeCursors'
import { computeResizeDraft, type HandlePosition } from '@/features/canvas/resizeGeometry'
import type { Rect } from '@/lib/geometry/rect'
import { selectedShapesAtom, visibleSelectionBboxAtom } from '@/store/atoms/selection'
import { snapToPixelGridAtom } from '@/store/atoms/snapToPixelGrid'
import { resizeShapeCommand } from '@/store/commands/resizeShape'
import type { Shape } from '@/types/shapes'

import { IDLE, type Idle } from './idle'
import {
  effectiveSnap,
  type GestureSnap,
  type InvertSnap,
  isInvertSnapHeld,
  withInvertSnapKey,
} from './invertSnap'
import { type ActiveGesture, commit, type Read, stay, to, type Transition } from './types'

// Figma starts a resize later than a move (spec O6), so a click on a handle
// that wobbles a little never resizes.
export const RESIZE_THRESHOLD_PX = 5

export type ResizeState =
  | ({ s: 'pressing-handle'; origin: PointerInfo; handle: HandlePosition } & InvertSnap)
  | ({
      s: 'resizing'
      origin: PointerInfo
      current: PointerInfo
      handle: HandlePosition
      startBox: Rect
      shapes: readonly Shape[]
    } & GestureSnap)

type Out = Transition<ResizeState | Idle>
type Resizing = Extract<ResizeState, { s: 'resizing' }>

function overridesAt(st: Resizing, at: PointerInfo): Record<string, Shape> {
  return computeResizeDraft({
    handle: st.handle,
    start: st.origin.point,
    current: at.point,
    bbox: st.startBox,
    shapes: st.shapes,
    modifiers: at.mods,
    snap: effectiveSnap(st),
  })
}

function isResizingState(state: { s: string }): state is Resizing {
  return state.s === 'resizing'
}

function isResizeState(state: { s: string }): state is ResizeState {
  return state.s === 'resizing' || state.s === 'pressing-handle'
}

export function resizeGestureOf(state: { s: string }): ActiveGesture | null {
  return isResizingState(state)
    ? { kind: 'resize', shapes: overridesAt(state, state.current) }
    : null
}

export function resizeCursorOf(state: { s: string }): string | null {
  return isResizeState(state) ? RESIZE_CURSOR[state.handle] : null
}

export function startHandlePress(
  ev: CanvasEvent & { type: 'down' },
  handle: HandlePosition,
): ResizeState {
  const invertSnap = isInvertSnapHeld(ev.heldKeys)
  return { s: 'pressing-handle', origin: pointerInfo(ev), handle, invertSnap }
}

function reducePressing(
  st: Extract<ResizeState, { s: 'pressing-handle' }>,
  ev: CanvasEvent,
  read: Read,
): Out {
  return match(ev)
    .with({ type: 'drag-start' }, (e): Out => {
      const shapes = read(selectedShapesAtom)
      const startBox = read(visibleSelectionBboxAtom)
      if (shapes.length === 0 || !startBox) return stay(st)
      const snap = read(snapToPixelGridAtom)
      return to({ ...st, s: 'resizing', current: pointerInfo(e), startBox, shapes, snap })
    })
    .with({ type: 'key-down' }, { type: 'key-up' }, (e): Out => to(withInvertSnapKey(st, e)))
    .with({ type: 'up' }, { type: 'cancel' }, (): Out => to(IDLE))
    .otherwise(() => stay(st))
}

function reduceResizing(st: Resizing, ev: CanvasEvent): Out {
  return match(ev)
    .with({ type: 'drag' }, (e): Out => to({ ...st, current: pointerInfo(e) }))
    .with({ type: 'key-down' }, { type: 'key-up' }, (e): Out => to(withInvertSnapKey(st, e)))
    .with({ type: 'up' }, (e): Out => to(IDLE, commit(resizeShapeCommand, overridesAt(st, e))))
    .with({ type: 'cancel' }, (): Out => to(IDLE))
    .otherwise(() => stay(st))
}

export function reduceResize(state: ResizeState, ev: CanvasEvent, read: Read): Out {
  return match<ResizeState, Out>(state)
    .with({ s: 'pressing-handle' }, (st) => reducePressing(st, ev, read))
    .with({ s: 'resizing' }, (st) => reduceResizing(st, ev))
    .exhaustive()
}
