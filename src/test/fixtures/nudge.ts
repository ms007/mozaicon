import type { createStore } from 'jotai'

import { applyTransition } from '@/features/canvas/input/applyTransition'
import type { NudgeDraft } from '@/features/toolbar/tools/nudgeFragment'
import type { AnyTool } from '@/features/toolbar/tools/types'
import { to } from '@/features/toolbar/tools/types'

import { activateTool } from './activate'

type Store = ReturnType<typeof createStore>

// Activates `tool` and puts it into its nudging state, whose gesture is the nudge.
export function seedNudge(store: Store, tool: AnyTool, { ids, dx, dy }: NudgeDraft): void {
  activateTool(store, tool.id)
  applyTransition(
    store,
    tool,
    to({ s: 'nudging', ids, delta: { x: dx, y: dy }, held: ['ArrowRight'] }),
    { oneShot: false },
  )
}
