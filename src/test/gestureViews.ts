import { atom } from 'jotai'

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
export const resizeDraftAtom = atom((get) => get(resizeCase)?.rects ?? null)
export const drawDraftAtom = atom((get) => get(drawCase)?.shape ?? null)
export const marqueeGestureAtom = caseAtom('marquee')
