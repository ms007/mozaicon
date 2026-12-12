import { match } from 'ts-pattern'

import type { CanvasEvent, PointerInfo } from '@/features/canvas/input/events'
import { pointerInfo } from '@/features/canvas/input/events'
import { RESIZE_CURSOR } from '@/features/canvas/resizeCursors'
import {
  anchorForHandle,
  computeResizeDraft,
  type HandlePosition,
} from '@/features/canvas/resizeGeometry'
import type { Rect } from '@/lib/geometry/rect'
import type { ActiveGesture } from '@/store/atoms/gestures/activeGesture'
import { isAnyGestureActiveAtom } from '@/store/atoms/gestures/registry'
import { selectedShapesAtom, visibleSelectionBboxAtom } from '@/store/atoms/selection'
import { resizeShapeCommand } from '@/store/commands/resizeShape'
import type { Shape } from '@/types/shapes'

import { commit, type Read, stay, to, type Transition } from './types'

// Figma starts a resize later than a move (spec O6), so a click on a handle
// that wobbles a little never resizes.
export const RESIZE_THRESHOLD_PX = 5

export type ResizeState =
  | { s: 'pressing-handle'; origin: PointerInfo; handle: HandlePosition }
  | {
      s: 'resizing'
      origin: PointerInfo
      current: PointerInfo
      handle: HandlePosition
      startBox: Rect
      shapes: readonly Shape[]
    }

const IDLE = { s: 'idle' } as const

type Idle = typeof IDLE
type Out = Transition<ResizeState | Idle>
type Resizing = Extract<ResizeState, { s: 'resizing' }>

function geometryAt(st: Resizing, at: PointerInfo): Record<string, Rect> {
  return computeResizeDraft(
    st.handle,
    st.origin.point,
    at.point,
    st.startBox,
    anchorForHandle(st.handle, st.startBox),
    st.shapes,
    at.mods,
  )
}

function isResizingState(state: { s: string }): state is Resizing {
  return state.s === 'resizing'
}

function isResizeState(state: { s: string }): state is ResizeState {
  return state.s === 'resizing' || state.s === 'pressing-handle'
}

export function resizeDraftOf(state: { s: string }): Record<string, Rect> | null {
  return isResizingState(state) ? geometryAt(state, state.current) : null
}

export function resizeGestureOf(state: { s: string }): ActiveGesture | null {
  return isResizingState(state) ? { kind: 'resize', rects: geometryAt(state, state.current) } : null
}

export function resizeCursorOf(state: { s: string }): string | null {
  return isResizeState(state) ? RESIZE_CURSOR[state.handle] : null
}

export function startHandlePress(
  ev: CanvasEvent & { type: 'down' },
  handle: HandlePosition,
): ResizeState {
  return { s: 'pressing-handle', origin: pointerInfo(ev), handle }
}

function reducePressing(
  st: Extract<ResizeState, { s: 'pressing-handle' }>,
  ev: CanvasEvent,
  read: Read,
): Out {
  return match(ev)
    .with({ type: 'drag-start' }, (e): Out => {
      // Another gesture's draft (a nudge) owns the store: a second draft would
      // fork, and whichever commits second is swallowed by the freeze.
      if (read(isAnyGestureActiveAtom)) return stay(st)
      const shapes = read(selectedShapesAtom)
      const startBox = read(visibleSelectionBboxAtom)
      if (shapes.length === 0 || !startBox) return stay(st)
      return to({ ...st, s: 'resizing', current: pointerInfo(e), startBox, shapes })
    })
    .with({ type: 'up' }, { type: 'cancel' }, (): Out => to(IDLE))
    .otherwise(() => stay(st))
}

function reduceResizing(st: Resizing, ev: CanvasEvent): Out {
  return match(ev)
    .with({ type: 'drag' }, (e): Out => to({ ...st, current: pointerInfo(e) }))
    .with({ type: 'up' }, (e): Out => to(IDLE, commit(resizeShapeCommand, geometryAt(st, e))))
    .with({ type: 'cancel' }, (): Out => to(IDLE))
    .otherwise(() => stay(st))
}

export function reduceResize(state: ResizeState, ev: CanvasEvent, read: Read): Out {
  return match<ResizeState, Out>(state)
    .with({ s: 'pressing-handle' }, (st) => reducePressing(st, ev, read))
    .with({ s: 'resizing' }, (st) => reduceResizing(st, ev))
    .exhaustive()
}
