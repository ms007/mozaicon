import { type Atom, atom } from 'jotai'
import { selectAtom } from 'jotai/utils'
import { match } from 'ts-pattern'

import { toolStateAtom } from '@/features/canvas/input/applyTransition'
import type { Modifiers } from '@/features/canvas/input/events'
import { pointerInfo } from '@/features/canvas/input/events'
import { DRAG_THRESHOLD_PX } from '@/lib/geometry/distance'
import type { Vec2 } from '@/lib/geometry/vec2'
import { DRAFT_SHAPE_ID } from '@/store/atoms/gestures/draw'
import { type StyleDefaults, styleDefaultsAtom } from '@/store/atoms/style-defaults'
import { type AddShapePayload, materializeShape } from '@/store/commands/addShape'
import type { Shape } from '@/types/shapes'

import { DRAW_IDLE, drawGeometry, drawGestureOf, type DrawState, reduceDraw } from './drawFragment'
import {
  nudgeCapturesKey,
  nudgeGestureOf,
  type NudgeState,
  reduceNudge,
  startNudge,
} from './nudgeFragment'
import { stay, to, type Tool, type ToolId, type Transition } from './types'

export type DragToolConfig<G> = {
  toolId: ToolId
  geometryFromDrag: (start: Vec2, end: Vec2, modifiers: Modifiers) => G
  clickFallbackGeometry: (point: Vec2) => G
  geometryEquals: (a: G, b: G) => boolean
  buildShape: (geometry: G, styles: StyleDefaults) => Omit<AddShapePayload, 'id'>
}

export type DragToolState = DrawState | NudgeState

export type DragTool = Tool<DragToolState> & {
  draftAtom: Atom<Shape | null>
}

export function createDragTool<G>(config: DragToolConfig<G>): DragTool {
  const tool: Tool<DragToolState> = {
    id: config.toolId,
    initial: DRAW_IDLE,
    reduce(state, ev, read): Transition<DragToolState> {
      return match<DragToolState, Transition<DragToolState>>(state)
        .with({ s: 'idle' }, (st) =>
          match(ev)
            .with({ type: 'down' }, (e) =>
              to<DragToolState>({ s: 'pressing', origin: pointerInfo(e) }),
            )
            .with({ type: 'key-down' }, (e) => {
              const nudging = startNudge(e, read)
              return nudging ? to<DragToolState>(nudging) : stay<DragToolState>(st)
            })
            .otherwise(() => stay<DragToolState>(st)),
        )
        .with({ s: 'pressing' }, { s: 'drawing' }, (st) => reduceDraw(config, st, ev, read))
        .with({ s: 'nudging' }, (st) => reduceNudge(st, ev, { s: 'idle' } as const))
        .exhaustive()
    },
    isBusy: (state) => state.s !== 'idle',
    gesture: (state, read) =>
      match(state)
        .with({ s: 'idle' }, () => null)
        .with({ s: 'pressing' }, { s: 'drawing' }, (st) => drawGestureOf(config, st, read))
        .with({ s: 'nudging' }, (st) => nudgeGestureOf(st))
        .exhaustive(),
    capturesKey: nudgeCapturesKey,
    dragThreshold: () => DRAG_THRESHOLD_PX,
    cursor: () => 'crosshair',
  }

  const geometryAtom = selectAtom(
    toolStateAtom(tool),
    (state) => drawGeometry(config, state),
    (a, b) => a === b || (a !== null && b !== null && config.geometryEquals(a, b)),
  )

  const draftAtom = atom((get) => {
    const geometry = get(geometryAtom)
    if (geometry === null) return null
    const shape = config.buildShape(geometry, get(styleDefaultsAtom))
    return materializeShape({ ...shape, id: DRAFT_SHAPE_ID })
  })

  return Object.assign(tool, { draftAtom })
}
