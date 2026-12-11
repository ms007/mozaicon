import { match } from 'ts-pattern'

import { DRAG_THRESHOLD_PX } from '@/lib/geometry/distance'

import {
  MARQUEE_IDLE,
  type MarqueeState,
  reduceMarquee,
  startMarqueePress,
} from './marqueeFragment'
import { stay, to, type Tool } from './types'

export type SelectState = { s: 'idle' } | MarqueeState

const SELECT_IDLE: SelectState = MARQUEE_IDLE

// Presses on a shape or a handle stay with the old hooks until their slices
// migrate (owns() in the dispatcher never hands them to Select).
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
          .otherwise(() => stay<SelectState>(st)),
      )
      .with({ s: 'pressing-empty' }, { s: 'marquee' }, (st) => reduceMarquee(st, ev, read))
      .exhaustive()
  },
  isBusy: (state) => state.s !== 'idle',
  capturesKey: () => false,
  dragThreshold: () => DRAG_THRESHOLD_PX,
  cursor: () => 'default',
}
