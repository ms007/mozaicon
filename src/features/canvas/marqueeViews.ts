import { atom } from 'jotai'
import { selectAtom } from 'jotai/utils'

import { rectEqual } from '@/lib/geometry/rect'
import { activeGestureAtom } from '@/store/atoms/gestures/registry'
import { selectionEqual } from '@/store/atoms/selection'

const EMPTY_IDS: readonly string[] = []

const marqueeGestureAtom = atom((get) => {
  const gesture = get(activeGestureAtom)
  return gesture?.kind === 'marquee' ? gesture : null
})

export const marqueeRectAtom = selectAtom(
  marqueeGestureAtom,
  (gesture) => gesture?.rect ?? null,
  rectEqual,
)

export const highlightedShapeIdsAtom = selectAtom(
  marqueeGestureAtom,
  (gesture) => gesture?.previewIds ?? EMPTY_IDS,
  selectionEqual,
)
