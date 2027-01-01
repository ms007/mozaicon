import { selectAtom } from 'jotai/utils'

import { shapeEqual } from '@/lib/geometry/shapeEqual'
import { activeGestureAtom } from '@/store/atoms/gestures/registry'

// The draw case is rebuilt on every pointer frame. Equality here keeps
// DraftLayer from re-rendering on frames that leave the shape unchanged.
export const draftShapeAtom = selectAtom(
  activeGestureAtom,
  (gesture) => (gesture?.kind === 'draw' ? gesture.shape : null),
  shapeEqual,
)
