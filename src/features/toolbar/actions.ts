import type { createStore } from 'jotai'

import { switchTool } from '@/features/canvas/input/activeTool'

import { isToolId } from './registry'

export function createToolbarActions(store: ReturnType<typeof createStore>) {
  return {
    handleChange: (value: string) => {
      if (isToolId(value)) switchTool(store, value)
    },
  }
}
