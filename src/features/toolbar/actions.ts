import type { createStore } from 'jotai'

import { switchTool } from '@/features/canvas/input/activeTool'

export function createToolbarActions(store: ReturnType<typeof createStore>) {
  return {
    handleChange: (value: string) => {
      switchTool(store, value)
    },
  }
}
