import { atom } from 'jotai'

import type { Rect } from '@/lib/geometry/rect'
import { bboxOf } from '@/lib/svg/bbox'
import type { ActiveGesture } from '@/store/atoms/gestures/activeGesture'
import { activeGestureAtom } from '@/store/atoms/gestures/registry'

function caseAtom<K extends ActiveGesture['kind']>(kind: K) {
  return atom((get) => {
    const gesture = get(activeGestureAtom)
    return gesture?.kind === kind ? (gesture as Extract<ActiveGesture, { kind: K }>) : null
  })
}

const moveCase = caseAtom('move')
const nudgeCase = caseAtom('nudge')
const resizeCase = caseAtom('resize')
const drawCase = caseAtom('draw')

// Test views over one case of the Active Gesture: null while another or none is active.
export const moveDraftAtom = atom((get) => get(moveCase)?.draft ?? null)
export const nudgeDraftAtom = atom((get) => get(nudgeCase)?.draft ?? null)
export const geometryOverridesAtom = atom((get) => get(resizeCase)?.shapes ?? null)
export const resizeDraftAtom = atom((get): Record<string, Rect> | null => {
  const overrides = get(geometryOverridesAtom)
  if (overrides === null) return null
  return Object.fromEntries(Object.entries(overrides).map(([id, shape]) => [id, bboxOf(shape)]))
})
export const drawDraftAtom = atom((get) => get(drawCase)?.shape ?? null)
export const marqueeGestureAtom = caseAtom('marquee')
