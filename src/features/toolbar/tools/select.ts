import { match } from 'ts-pattern'

import { DRAG_THRESHOLD_PX } from '@/lib/geometry/distance'

import { type ClickMoveState, reduceClickMove, startShapePress } from './clickMoveFragment'
import { type MarqueeState, reduceMarquee, startMarqueePress } from './marqueeFragment'
import { stay, to, type Tool } from './types'

export type SelectState = { s: 'idle' } | ClickMoveState | MarqueeState

// Local, not the fragments' idle: selection → move draft → this module is an
// import cycle, and an imported constant may still be undefined here.
const SELECT_IDLE: SelectState = { s: 'idle' }

// Presses on a handle stay with the old resize hook until its slice migrates
// (owns() in the dispatcher never hands them to Select).
export const selectTool: Tool<SelectState> = {
  id: 'select',
  initial: SELECT_IDLE,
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
          .otherwise(() => stay<SelectState>(st)),
      )
      .with({ s: 'pressing-shape' }, { s: 'moving' }, (st) => reduceClickMove(st, ev, read))
      .with({ s: 'pressing-empty' }, { s: 'marquee' }, (st) => reduceMarquee(st, ev, read))
      .exhaustive()
  },
  isBusy: (state) => state.s !== 'idle',
  capturesKey: () => false,
  dragThreshold: () => DRAG_THRESHOLD_PX,
  cursor: () => 'default',
}
