import type { JotaiStore } from '@/features/toolbar/tools/registry'
import { moveDraftAtom } from '@/store/atoms/gestures/move'
import { anyGestureDraftActiveAtom, cancelGesturesAtom } from '@/store/atoms/gestures/registry'
import { selectedIdsAtom } from '@/store/atoms/selection'
import { activeToolAtom } from '@/store/atoms/tool'
import { clearSelectionCommand, selectShapesCommand } from '@/store/commands/selectionCommands'

import { cancelActiveTool, switchTool } from './activeTool'

// Interim rung (spec §5.11): drafts written by the old Select hooks and Nudge.
// It goes once the keyboard router drives nudge.
function cancelOldPathDrafts(store: JotaiStore): boolean {
  if (!store.get(anyGestureDraftActiveAtom)) return false
  const pendingSelection = store.get(moveDraftAtom)?.selection
  store.set(cancelGesturesAtom)
  if (pendingSelection) store.set(selectShapesCommand, pendingSelection)
  return true
}

// The Escape Ladder (docs/tools.md): the first matching rung runs, the press ends there.
export function runEscapeLadder(store: JotaiStore): void {
  if (cancelActiveTool(store, 'escape')) return
  if (cancelOldPathDrafts(store)) return
  if (store.get(activeToolAtom) !== null) {
    switchTool(store, null)
    return
  }
  if (store.get(selectedIdsAtom).length > 0) {
    store.set(clearSelectionCommand, undefined)
  }
}
