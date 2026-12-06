import type { createStore } from 'jotai'

import { selectShapesCommand } from '@/store/commands/selectionCommands'

import { resetHistory } from './history'

export function seedSelection(store: ReturnType<typeof createStore>, ids: string[]): void {
  store.set(selectShapesCommand, ids)
  resetHistory(store)
}
