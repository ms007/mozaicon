import type { createStore } from 'jotai'

import { applyTransition } from '@/features/canvas/input/applyTransition'
import { selectTool } from '@/features/toolbar/tools/select'
import { to } from '@/features/toolbar/tools/types'
import { type Rect, unionRects } from '@/lib/geometry/rect'
import { makeRect } from '@/test/fixtures/shapes'
import { pointer } from '@/test/toolEvents'

import { activateTool } from './activate'

type Store = ReturnType<typeof createStore>

// Puts the Select tool into its resizing state, whose derive is the resize draft.
// The shapes snapshot holds the target rects with the pointer on the se handle,
// so the bboxes of the derived Geometry Overrides equal `draft`. `null` returns the tool to idle.
export function seedResize(store: Store, draft: Record<string, Rect> | null): void {
  activateTool(store, selectTool.id)
  if (draft === null) {
    applyTransition(store, selectTool, to(selectTool.initial), { oneShot: false })
    return
  }
  const shapes = Object.entries(draft).map(([id, rect]) => makeRect({ id, ...rect }))
  const startBox = unionRects(Object.values(draft))
  if (!startBox) throw new Error('seedResize needs at least one rect')
  const corner = pointer([startBox.x + startBox.width, startBox.y + startBox.height])
  applyTransition(
    store,
    selectTool,
    to({
      s: 'resizing',
      origin: corner,
      current: corner,
      handle: 'se',
      startBox,
      shapes,
      snap: false,
      invertSnap: false,
    }),
    { oneShot: false },
  )
}
