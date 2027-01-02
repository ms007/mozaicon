import type { createStore } from 'jotai'

import type { ShortcutBinding } from '@/features/shortcuts/registry'
import { toggleAllIslandsAtom } from '@/store/atoms/islands'

export function createIslandBindings(store: ReturnType<typeof createStore>): ShortcutBinding[] {
  return [
    {
      id: 'islands.toggleAll',
      key: '.',
      label: 'Shrink or expand both panels',
      hint: '.',
      run: () => {
        store.set(toggleAllIslandsAtom)
      },
    },
  ]
}
