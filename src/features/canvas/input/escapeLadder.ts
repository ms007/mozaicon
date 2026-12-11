import type { JotaiStore } from '@/features/toolbar/tools/registry'
import { anyGestureDraftActiveAtom, cancelGesturesAtom } from '@/store/atoms/gestures/registry'
import { selectedIdsAtom } from '@/store/atoms/selection'
import { clearSelectionCommand } from '@/store/commands/selectionCommands'

import { activeToolAtom, cancelActiveTool, switchTool } from './activeTool'

// Interim rung (spec §5.11): drafts written by the old resize hook and Nudge.
// It goes once the keyboard router drives nudge.
function cancelOldPathDrafts(store: JotaiStore): boolean {
  if (!store.get(anyGestureDraftActiveAtom)) return false
  store.set(cancelGesturesAtom)
  return true
}

// The Escape Ladder (docs/tools.md): the first matching rung runs, the press ends there.
export function runEscapeLadder(store: JotaiStore): void {
  if (cancelActiveTool(store, 'escape')) return
  if (cancelOldPathDrafts(store)) return
  if (store.get(activeToolAtom) !== 'select') {
    switchTool(store, 'select')
    return
  }
  if (store.get(selectedIdsAtom).length > 0) {
    store.set(clearSelectionCommand, undefined)
  }
}
