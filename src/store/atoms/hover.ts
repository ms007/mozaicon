import { atom } from 'jotai'
import { atomFamily } from 'jotai-family'

import { activeToolHoverAtom } from './gestures/activeGesture'
import { isAnyGestureActiveAtom } from './gestures/registry'
import { shapeAtom } from './project'
import { selectedIdsAtom } from './selection'

// The layers-panel half of the Hover Highlight; the canvas half derives from
// the active tool's state, read through the registered tool view.
export const hoveredShapeIdAtom = atom<string | null>(null)

export const effectiveHoveredShapeIdAtom = atom((get) => {
  const id = get(activeToolHoverAtom) ?? get(hoveredShapeIdAtom)
  if (id == null) return null

  if (get(isAnyGestureActiveAtom)) return null

  const selectedIds = get(selectedIdsAtom)
  if (selectedIds.includes(id)) return null

  const shape = get(shapeAtom(id))
  if (!shape?.visible || shape.locked) return null

  return id
})

export const isShapeHoveredAtom = atomFamily((id: string) =>
  atom((get) => get(effectiveHoveredShapeIdAtom) === id),
)
