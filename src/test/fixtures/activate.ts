import type { createStore } from 'jotai'

import { activeToolAtom, switchTool } from '@/features/canvas/input/activeTool'
import type { ToolId } from '@/features/toolbar/tools/types'

type Store = ReturnType<typeof createStore>

// A seed is the active gesture only in the active tool. Re-activating the
// active tool would cancel its own busy state, so an active tool stays put.
export function activateTool(store: Store, id: ToolId): void {
  if (store.get(activeToolAtom) !== id) switchTool(store, id)
}
