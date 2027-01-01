import { match } from 'ts-pattern'

import type { Modifiers } from '@/features/canvas/input/events'
import { pointerInfo } from '@/features/canvas/input/events'
import { DRAG_THRESHOLD_PX } from '@/lib/geometry/distance'
import type { Vec2 } from '@/lib/geometry/vec2'
import type { StyleDefaults } from '@/store/atoms/style-defaults'
import type { AddShapePayload } from '@/store/commands/addShape'
import type { DistributiveOmit } from '@/types/distributiveOmit'

import { fragmentsCaptureKey } from './capturesKey'
import { DRAW_IDLE, drawGestureOf, type DrawState, reduceDraw } from './drawFragment'
import { IDLE } from './idle'
import { isInvertSnapHeld } from './invertSnap'
import { nudgeGestureOf, type NudgeState, reduceNudge, startNudge } from './nudgeFragment'
import { stay, to, type Tool, type ToolId, type Transition } from './types'

export type DragToolConfig<G> = {
  toolId: ToolId
  geometryFromDrag: (start: Vec2, end: Vec2, modifiers: Modifiers) => G
  clickFallbackGeometry: (point: Vec2) => G
  buildShape: (geometry: G, styles: StyleDefaults) => DistributiveOmit<AddShapePayload, 'id'>
}

export type DragToolState = DrawState | NudgeState

export type DragTool = Tool<DragToolState>

export function createDragTool<G>(config: DragToolConfig<G>): DragTool {
  return {
    id: config.toolId,
    initial: DRAW_IDLE,
    reduce(state, ev, read): Transition<DragToolState> {
      return match<DragToolState, Transition<DragToolState>>(state)
        .with({ s: 'idle' }, (st) =>
          match(ev)
            .with({ type: 'down' }, (e) =>
              to<DragToolState>({
                s: 'pressing',
                origin: pointerInfo(e),
                invertSnap: isInvertSnapHeld(e.heldKeys),
              }),
            )
            .with({ type: 'key-down' }, (e) => {
              const nudging = startNudge(e, read)
              return nudging ? to<DragToolState>(nudging) : stay<DragToolState>(st)
            })
            .otherwise(() => stay<DragToolState>(st)),
        )
        .with({ s: 'pressing' }, { s: 'drawing' }, (st) => reduceDraw(config, st, ev, read))
        .with({ s: 'nudging' }, (st) => reduceNudge(st, ev, IDLE))
        .exhaustive()
    },
    isBusy: (state) => state.s !== 'idle',
    gesture: (state, read) =>
      match(state)
        .with({ s: 'idle' }, () => null)
        .with({ s: 'pressing' }, { s: 'drawing' }, (st) => drawGestureOf(config, st, read))
        .with({ s: 'nudging' }, (st) => nudgeGestureOf(st))
        .exhaustive(),
    capturesKey: fragmentsCaptureKey,
    dragThreshold: () => DRAG_THRESHOLD_PX,
    cursor: () => 'crosshair',
    hoveredId: () => null,
  }
}
