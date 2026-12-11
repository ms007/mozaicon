import type { createStore } from 'jotai'

import { applyTransition } from '@/features/canvas/input/applyTransition'
import type { NudgeDraft } from '@/features/toolbar/tools/nudgeFragment'
import type { AnyTool } from '@/features/toolbar/tools/types'
import { to } from '@/features/toolbar/tools/types'

type Store = ReturnType<typeof createStore>

// Puts `tool` into its nudging state, whose derive is the nudge draft. Pick a tool
// other than the one a test drives, so the seed does not replace its state.
export function seedNudge(store: Store, tool: AnyTool, { ids, dx, dy }: NudgeDraft): void {
  applyTransition(
    store,
    tool,
    to({ s: 'nudging', ids, delta: { x: dx, y: dy }, held: ['ArrowRight'] }),
    { oneShot: false },
  )
}
