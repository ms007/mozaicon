import type { createStore } from 'jotai'

import { applyTransition } from '@/features/canvas/input/applyTransition'
import { rectTool } from '@/features/toolbar/tools/rect'
import { to } from '@/features/toolbar/tools/types'
import type { Rect } from '@/lib/geometry/rect'
import { pointer } from '@/test/toolEvents'

import { activateTool } from './activate'

type Store = ReturnType<typeof createStore>

export const SOME_DRAW: Rect = { x: 0, y: 0, width: 4, height: 4 }

// Puts the Rect tool into its drawing state, whose derive is the draw draft.
// Origin and pointer span `rect`, so the draft has its geometry (width and
// height at least 1). `null` returns the tool to idle.
export function seedDraw(store: Store, rect: Rect | null): void {
  activateTool(store, rectTool.id)
  if (rect === null) {
    applyTransition(store, rectTool, to(rectTool.initial), { oneShot: false })
    return
  }
  applyTransition(
    store,
    rectTool,
    to({
      s: 'drawing',
      origin: pointer([rect.x, rect.y]),
      current: pointer([rect.x + rect.width, rect.y + rect.height]),
      snap: false,
      invertSnap: false,
    }),
    { oneShot: false },
  )
}
