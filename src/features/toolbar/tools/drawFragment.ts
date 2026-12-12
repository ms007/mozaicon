import { match } from 'ts-pattern'

import type { CanvasEvent, PointerInfo } from '@/features/canvas/input/events'
import { pointerInfo } from '@/features/canvas/input/events'
import type { ActiveGesture } from '@/store/atoms/gestures/activeGesture'
import { DRAFT_SHAPE_ID } from '@/store/atoms/gestures/draw'
import { styleDefaultsAtom } from '@/store/atoms/style-defaults'
import { addShapeCommand, materializeShape } from '@/store/commands/addShape'

import type { DragToolConfig } from './createDragTool'
import { commit, type Read, stay, to, type Transition } from './types'

export type DrawState =
  | { s: 'idle' }
  | { s: 'pressing'; origin: PointerInfo }
  | { s: 'drawing'; origin: PointerInfo; current: PointerInfo }

export type DrawFragmentState = Exclude<DrawState, { s: 'idle' }>

export const DRAW_IDLE: DrawState = { s: 'idle' }

function isDrawing(state: { s: string }): state is Extract<DrawState, { s: 'drawing' }> {
  return state.s === 'drawing'
}

export function drawGeometry<G>(config: DragToolConfig<G>, state: { s: string }): G | null {
  if (!isDrawing(state)) return null
  return config.geometryFromDrag(state.origin.point, state.current.point, state.current.mods)
}

export function drawGestureOf<G>(
  config: DragToolConfig<G>,
  state: { s: string },
  read: Read,
): ActiveGesture | null {
  const geometry = drawGeometry(config, state)
  if (geometry === null) return null
  const shape = config.buildShape(geometry, read(styleDefaultsAtom))
  return { kind: 'draw', shape: materializeShape({ ...shape, id: DRAFT_SHAPE_ID }) }
}

function commitShape<G>(config: DragToolConfig<G>, geometry: G, read: Read): Transition<DrawState> {
  return to(
    DRAW_IDLE,
    commit(addShapeCommand, config.buildShape(geometry, read(styleDefaultsAtom))),
  )
}

export function reduceDraw<G>(
  config: DragToolConfig<G>,
  state: DrawFragmentState,
  ev: CanvasEvent,
  read: Read,
): Transition<DrawState> {
  return match<DrawFragmentState, Transition<DrawState>>(state)
    .with({ s: 'pressing' }, (st) =>
      match(ev)
        .with({ type: 'drag-start' }, (e) =>
          to<DrawState>({ s: 'drawing', origin: st.origin, current: pointerInfo(e) }),
        )
        .with({ type: 'up' }, () =>
          commitShape(config, config.clickFallbackGeometry(st.origin.point), read),
        )
        .with({ type: 'cancel' }, () => to(DRAW_IDLE))
        .otherwise(() => stay<DrawState>(st)),
    )
    .with({ s: 'drawing' }, (st) =>
      match(ev)
        .with({ type: 'drag' }, (e) => to<DrawState>({ ...st, current: pointerInfo(e) }))
        .with({ type: 'up' }, (e) =>
          commitShape(config, config.geometryFromDrag(st.origin.point, e.point, e.mods), read),
        )
        .with({ type: 'cancel' }, () => to(DRAW_IDLE))
        .otherwise(() => stay<DrawState>(st)),
    )
    .exhaustive()
}
