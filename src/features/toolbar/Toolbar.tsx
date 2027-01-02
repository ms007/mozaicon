import { useAtomValue, useStore } from 'jotai'
import { useMemo } from 'react'

import { ToolPalette } from '@/components/ToolPalette'
import { activeToolAtom } from '@/features/canvas/input/activeTool'

import { createToolbarActions } from './actions'
import { TOOL_OPTIONS } from './registry'

export function Toolbar() {
  const store = useStore()
  const activeTool = useAtomValue(activeToolAtom)
  const actions = useMemo(() => createToolbarActions(store), [store])

  return (
    <div className="absolute inset-x-0 bottom-4 z-(--z-chrome) mx-auto w-fit">
      <ToolPalette
        options={TOOL_OPTIONS}
        value={activeTool}
        onChange={actions.handleChange}
        aria-label="Drawing tools"
      />
    </div>
  )
}
