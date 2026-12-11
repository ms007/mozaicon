import type { JotaiStore } from '@/features/toolbar/tools/registry'
import { selectedIdsAtom } from '@/store/atoms/selection'
import { clearSelectionCommand } from '@/store/commands/selectionCommands'

import { activeToolAtom, cancelActiveTool, switchTool } from './activeTool'

// The Escape Ladder (docs/tools.md): the first matching rung runs, the press ends there.
export function runEscapeLadder(store: JotaiStore): void {
  if (cancelActiveTool(store, 'escape')) return
  if (store.get(activeToolAtom) !== 'select') {
    switchTool(store, 'select')
    return
  }
  if (store.get(selectedIdsAtom).length > 0) {
    store.set(clearSelectionCommand, undefined)
  }
}
