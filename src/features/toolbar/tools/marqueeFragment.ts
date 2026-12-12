import { match } from 'ts-pattern'

import type { CanvasEvent, PointerInfo } from '@/features/canvas/input/events'
import { pointerInfo } from '@/features/canvas/input/events'
import { rectFromPoints } from '@/lib/geometry/rect'
import { rectsIntersect } from '@/lib/geometry/rectsIntersect'
import type { Vec2 } from '@/lib/geometry/vec2'
import { isSelectable, symmetricDifference } from '@/lib/selection'
import { bboxOf } from '@/lib/svg/bbox'
import type { ActiveGesture } from '@/store/atoms/gestures/activeGesture'
import { activeIconAtom } from '@/store/atoms/project'
import { selectedIdsAtom } from '@/store/atoms/selection'
import { clearSelectionCommand, selectShapesCommand } from '@/store/commands/selectionCommands'
import type { Shape } from '@/types/shapes'

import { commit, type Read, stay, to, type Transition } from './types'

export type MarqueeState =
  | { s: 'pressing-empty'; origin: PointerInfo }
  | {
      s: 'marquee'
      origin: PointerInfo
      current: PointerInfo
      additive: boolean
      base: readonly string[]
    }

export const MARQUEE_IDLE = { s: 'idle' } as const

type Idle = typeof MARQUEE_IDLE

export type MarqueeDraft = {
  pointerId: number
  startScreen: Vec2
  startViewBox: Vec2
  current: Vec2
  additive: boolean
  baseSelection: readonly string[]
}

export function marqueeDraftOf(state: { s: string }): MarqueeDraft | null {
  if (!isMarqueeState(state)) return null
  return {
    pointerId: state.origin.pointerId,
    startScreen: state.origin.screen,
    startViewBox: state.origin.point,
    current: state.current.point,
    additive: state.additive,
    baseSelection: state.base,
  }
}

function isMarqueeState(state: { s: string }): state is Extract<MarqueeState, { s: 'marquee' }> {
  return state.s === 'marquee'
}

// The selection a marquee from `start` to `end` would commit.
export function marqueeSelection(
  shapes: readonly Shape[],
  start: Vec2,
  end: Vec2,
  additive: boolean,
  base: readonly string[],
): string[] {
  const rect = rectFromPoints(start, end)
  const hits = shapes
    .filter((shape) => isSelectable(shape) && rectsIntersect(rect, bboxOf(shape)))
    .map((shape) => shape.id)
  return additive ? symmetricDifference(base, hits) : hits
}

// The store may not import this fragment, so the preview ids travel with the gesture.
export function marqueeGestureOf(state: { s: string }, read: Read): ActiveGesture | null {
  if (!isMarqueeState(state)) return null
  const { origin, current, additive, base } = state
  return {
    kind: 'marquee',
    rect: rectFromPoints(origin.point, current.point),
    previewIds: marqueeSelection(
      read(activeIconAtom).shapes,
      origin.point,
      current.point,
      additive,
      base,
    ),
    additive,
  }
}

export function startMarqueePress(ev: CanvasEvent & { type: 'down' }): MarqueeState {
  return { s: 'pressing-empty', origin: pointerInfo(ev) }
}

export function reduceMarquee(
  state: MarqueeState,
  ev: CanvasEvent,
  read: Read,
): Transition<MarqueeState | Idle> {
  return match<MarqueeState, Transition<MarqueeState | Idle>>(state)
    .with({ s: 'pressing-empty' }, (st) =>
      match(ev)
        .with({ type: 'drag-start' }, (e) => {
          const additive = st.origin.mods.shift
          return to<MarqueeState | Idle>({
            s: 'marquee',
            origin: st.origin,
            current: pointerInfo(e),
            additive,
            base: additive ? read(selectedIdsAtom) : [],
          })
        })
        .with({ type: 'up' }, () =>
          st.origin.mods.shift
            ? to(MARQUEE_IDLE)
            : to(MARQUEE_IDLE, commit(clearSelectionCommand, undefined)),
        )
        .with({ type: 'cancel' }, () => to(MARQUEE_IDLE))
        .otherwise(() => stay<MarqueeState | Idle>(st)),
    )
    .with({ s: 'marquee' }, (st) =>
      match(ev)
        .with({ type: 'drag' }, (e) => to<MarqueeState | Idle>({ ...st, current: pointerInfo(e) }))
        .with({ type: 'up' }, (e) => {
          const ids = marqueeSelection(
            read(activeIconAtom).shapes,
            st.origin.point,
            e.point,
            st.additive,
            st.base,
          )
          return to(MARQUEE_IDLE, commit(selectShapesCommand, ids))
        })
        .with({ type: 'cancel' }, () => to(MARQUEE_IDLE))
        .otherwise(() => stay<MarqueeState | Idle>(st)),
    )
    .exhaustive()
}
