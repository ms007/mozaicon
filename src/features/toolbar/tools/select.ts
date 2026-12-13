import { match } from 'ts-pattern'

import type { Hit } from '@/features/canvas/input/events'
import { DRAG_THRESHOLD_PX } from '@/lib/geometry/distance'

import {
  type ClickMoveState,
  moveGestureOf,
  reduceClickMove,
  startShapePress,
} from './clickMoveFragment'
import { IDLE } from './idle'
import { invertSnapCapturesKey } from './invertSnap'
import {
  marqueeGestureOf,
  type MarqueeState,
  reduceMarquee,
  startMarqueePress,
} from './marqueeFragment'
import {
  nudgeCapturesKey,
  nudgeGestureOf,
  type NudgeState,
  reduceNudge,
  startNudge,
} from './nudgeFragment'
import {
  reduceResize,
  RESIZE_THRESHOLD_PX,
  resizeCursorOf,
  resizeGestureOf,
  type ResizeState,
  startHandlePress,
} from './resizeFragment'
import { stay, to, type Tool, type Transition } from './types'

export type SelectIdle = { s: 'idle'; hover?: string }

export type SelectState = SelectIdle | ClickMoveState | MarqueeState | ResizeState | NudgeState

// Hover is not a gesture: an unchanged value keeps the state object, so a move
// across one shape stores and renders nothing.
function withHover(st: SelectIdle, hit: Hit | null): Transition<SelectState> {
  const hover = hit?.kind === 'shape' ? hit.id : undefined
  if (st.hover === hover) return stay<SelectState>(st)
  return to<SelectState>(hover === undefined ? IDLE : { s: 'idle', hover })
}

export const selectTool: Tool<SelectState> = {
  id: 'select',
  initial: IDLE,
  reduce(state, ev, read) {
    return match(state)
      .with({ s: 'idle' }, (st) =>
        match(ev)
          .with({ type: 'down', hit: { kind: 'empty' } }, (e) =>
            to<SelectState>(startMarqueePress(e)),
          )
          .with({ type: 'down', hit: { kind: 'shape' } }, (e) =>
            to<SelectState>(startShapePress(e, e.hit.id)),
          )
          .with({ type: 'down', hit: { kind: 'handle' } }, (e) =>
            to<SelectState>(startHandlePress(e, e.hit.position)),
          )
          .with({ type: 'hover' }, (e) => withHover(st, e.hit))
          .with({ type: 'leave' }, () => withHover(st, null))
          .with({ type: 'key-down' }, (e) => {
            const nudging = startNudge(e, read)
            return nudging ? to<SelectState>(nudging) : stay<SelectState>(st)
          })
          .otherwise(() => stay<SelectState>(st)),
      )
      .with({ s: 'pressing-shape' }, { s: 'moving' }, (st) => reduceClickMove(st, ev, read))
      .with({ s: 'pressing-empty' }, { s: 'marquee' }, (st) => reduceMarquee(st, ev, read))
      .with({ s: 'pressing-handle' }, { s: 'resizing' }, (st) => reduceResize(st, ev, read))
      .with({ s: 'nudging' }, (st) => reduceNudge(st, ev, IDLE))
      .exhaustive()
  },
  isBusy: (state) => state.s !== 'idle',
  gesture: (state, read) =>
    match(state)
      .with({ s: 'idle' }, () => null)
      .with({ s: 'pressing-shape' }, { s: 'moving' }, (st) => moveGestureOf(st))
      .with({ s: 'pressing-empty' }, { s: 'marquee' }, (st) => marqueeGestureOf(st, read))
      .with({ s: 'pressing-handle' }, { s: 'resizing' }, (st) => resizeGestureOf(st))
      .with({ s: 'nudging' }, (st) => nudgeGestureOf(st))
      .exhaustive(),
  capturesKey: (state, input) =>
    nudgeCapturesKey(state, input) || invertSnapCapturesKey(state, input),
  dragThreshold: (state) =>
    state.s === 'pressing-handle' ? RESIZE_THRESHOLD_PX : DRAG_THRESHOLD_PX,
  cursor: (state) => resizeCursorOf(state) ?? 'default',
  // A pressed shape stays hovered until the press selects or moves it, so the
  // highlight does not flicker between hover and selection.
  hoveredId: (state) =>
    match(state)
      .with({ s: 'idle' }, (st) => st.hover ?? null)
      .with({ s: 'pressing-shape' }, (st) => st.id)
      .otherwise(() => null),
}
