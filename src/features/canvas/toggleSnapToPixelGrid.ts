import type { createStore } from 'jotai'

import { snapToPixelGridAtom } from '@/store/atoms/snapToPixelGrid'

export const SNAP_TO_PIXEL_GRID_LABEL = 'Snap to pixel grid'
export const SNAP_TO_PIXEL_GRID_HINT = 'Shift+G'

export function toggleSnapToPixelGrid(store: ReturnType<typeof createStore>): void {
  store.set(snapToPixelGridAtom, !store.get(snapToPixelGridAtom))
}
