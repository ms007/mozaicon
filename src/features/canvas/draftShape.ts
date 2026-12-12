import { selectAtom } from 'jotai/utils'

import { activeGestureAtom } from '@/store/atoms/gestures/registry'
import type { Shape } from '@/types/shapes'

function shapeEqual(a: Shape | null, b: Shape | null): boolean {
  if (a === b) return true
  if (a === null || b === null) return false
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]) as Set<keyof Shape>
  return [...keys].every((key) => a[key] === b[key])
}

// The draw case is rebuilt on every pointer frame. Equality here keeps
// DraftLayer from re-rendering on frames that leave the shape unchanged.
export const draftShapeAtom = selectAtom(
  activeGestureAtom,
  (gesture) => (gesture?.kind === 'draw' ? gesture.shape : null),
  shapeEqual,
)
