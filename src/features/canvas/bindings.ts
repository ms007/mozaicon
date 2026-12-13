import type { createStore } from 'jotai'

import { runEscapeLadder } from '@/features/canvas/input/escapeLadder'
import {
  SHOW_DESIGN_GRID_HINT,
  SHOW_DESIGN_GRID_LABEL,
  toggleDesignGrid,
} from '@/features/canvas/toggleDesignGrid'
import {
  SNAP_TO_PIXEL_GRID_HINT,
  SNAP_TO_PIXEL_GRID_LABEL,
  toggleSnapToPixelGrid,
} from '@/features/canvas/toggleSnapToPixelGrid'
import type { ShortcutBinding } from '@/features/shortcuts/registry'
import { selectedIdsAtom } from '@/store/atoms/selection'
import { deleteShapesCommand } from '@/store/commands/deleteShapes'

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
        runEscapeLadder(store)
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
    {
      id: 'canvas.toggleSnapToPixelGrid',
      key: 'g',
      code: 'KeyG',
      modifiers: ['shift'],
      label: SNAP_TO_PIXEL_GRID_LABEL,
      hint: SNAP_TO_PIXEL_GRID_HINT,
      run: () => {
        toggleSnapToPixelGrid(store)
      },
    },
    {
      id: 'canvas.toggleDesignGrid',
      key: 'k',
      code: 'KeyK',
      modifiers: ['shift'],
      label: SHOW_DESIGN_GRID_LABEL,
      hint: SHOW_DESIGN_GRID_HINT,
      run: () => {
        toggleDesignGrid(store)
      },
    },
  ]
}
