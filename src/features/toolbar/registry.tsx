import type { ReactNode } from 'react'

import type { ToolOption } from '@/components/ToolPalette'
import type { ToolMode } from '@/features/toolbar/tools/types'
import { Pointer, Rect } from '@/icons'

import { rectTool } from './tools/rect'
import { selectTool } from './tools/select'
import type { AnyTool, ToolId } from './tools/types'

export type ToolDescriptor = {
  id: ToolId
  label: string
  icon: ReactNode
  mode: ToolMode
  hotkey: string
  tool: AnyTool
}

export const TOOL_REGISTRY: readonly ToolDescriptor[] = [
  {
    id: 'select',
    label: 'Select',
    icon: <Pointer className="size-3.5" />,
    mode: 'sticky',
    hotkey: 'V',
    tool: selectTool,
  },
  {
    id: 'rect',
    label: 'Rectangle',
    icon: <Rect className="size-3.5" />,
    mode: 'oneShot',
    hotkey: 'R',
    tool: rectTool,
  },
]

export const TOOL_OPTIONS: ToolOption[] = TOOL_REGISTRY.map((t) => ({
  value: t.id,
  icon: t.icon,
  label: t.label,
  shortcut: t.hotkey,
}))

export function getToolDescriptors(): readonly ToolDescriptor[] {
  return TOOL_REGISTRY
}

export function getToolById(id: string): ToolDescriptor | undefined {
  return TOOL_REGISTRY.find((t) => t.id === id)
}

export function isToolId(value: string): value is ToolId {
  return getToolById(value) !== undefined
}
