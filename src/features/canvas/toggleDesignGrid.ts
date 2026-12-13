import type { createStore } from 'jotai'

import { showDesignGridAtom } from '@/store/atoms/designGrid'

export const SHOW_DESIGN_GRID_LABEL = 'Show design grid'
export const SHOW_DESIGN_GRID_HINT = 'Shift+K'

export function toggleDesignGrid(store: ReturnType<typeof createStore>): void {
  store.set(showDesignGridAtom, !store.get(showDesignGridAtom))
}
