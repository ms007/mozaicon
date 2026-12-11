import type { createStore } from 'jotai'

import { cancelActiveTool, switchTool } from '@/features/canvas/input/activeTool'
import type { ShortcutBinding } from '@/features/shortcuts/registry'
import { moveDraftAtom } from '@/store/atoms/gestures/move'
import {
  anyGestureDraftActiveAtom,
  cancelGesturesAtom as cancelDraftAtom,
} from '@/store/atoms/gestures/registry'
import { selectedIdsAtom } from '@/store/atoms/selection'
import { activeToolAtom } from '@/store/atoms/tool'
import { deleteShapesCommand } from '@/store/commands/deleteShapes'
import { clearSelectionCommand, selectShapesCommand } from '@/store/commands/selectionCommands'

export function createCanvasBindings(store: ReturnType<typeof createStore>): ShortcutBinding[] {
  const deleteSelected = () => {
    const ids = store.get(selectedIdsAtom)
    if (ids.length === 0) return
    store.set(deleteShapesCommand, { ids })
  }

  return [
    {
      id: 'canvas.escape',
      key: 'Escape',
      label: 'Cancel / deselect',
      hint: 'Esc',
      run: () => {
        if (cancelActiveTool(store, 'escape')) return
        if (store.get(anyGestureDraftActiveAtom)) {
          const pendingSelection = store.get(moveDraftAtom)?.selection
          store.set(cancelDraftAtom)
          if (pendingSelection) store.set(selectShapesCommand, pendingSelection)
          return
        }
        if (store.get(activeToolAtom) !== null) {
          switchTool(store, null)
          return
        }
        if (store.get(selectedIdsAtom).length > 0) {
          store.set(clearSelectionCommand, undefined)
        }
      },
    },
    {
      id: 'canvas.delete',
      key: 'Delete',
      label: 'Delete selected',
      hint: 'Del',
      run: deleteSelected,
    },
    {
      id: 'canvas.backspace',
      key: 'Backspace',
      label: 'Delete selected',
      hint: '⌫',
      run: deleteSelected,
    },
  ]
}
