import { atom } from 'jotai'
import { match, P } from 'ts-pattern'

import { getToolById, type ToolDescriptor } from '@/features/toolbar/registry'
import type { JotaiStore } from '@/features/toolbar/tools/registry'
import type { Read } from '@/features/toolbar/tools/types'
import { activeToolAtom } from '@/store/atoms/tool'

import { resetToolState, sendToolEvent, toolStateAtom } from './applyTransition'
import type { CancelReason, CanvasEvent, Hit } from './events'

// Until Select is a tool, `null` is Select and runs on the old hooks.
export type ActiveToolId = string | null

export function activeToolDescriptor(read: Read): ToolDescriptor | undefined {
  const id = read(activeToolAtom)
  return id === null ? undefined : getToolById(id)
}

// Migration seam (spec §5.11): a press the dispatcher owns never reaches the
// old pointer hooks. Each Select slice widens it; the resize slice deletes it.
export function owns(toolId: ActiveToolId, hit: Hit): boolean {
  return match(hit)
    .with({ kind: P.union('empty', 'shape', 'handle') }, () => toolId === 'rect')
    .exhaustive()
}

export function isDescriptorBusy(read: Read, descriptor: ToolDescriptor): boolean {
  return descriptor.tool.isBusy(read(toolStateAtom(descriptor.tool)))
}

export function isActiveToolBusy(read: Read): boolean {
  const descriptor = activeToolDescriptor(read)
  return descriptor !== undefined && isDescriptorBusy(read, descriptor)
}

export function sendToTool(store: JotaiStore, descriptor: ToolDescriptor, ev: CanvasEvent): void {
  let completed: boolean
  try {
    ;({ completed } = sendToolEvent(store, descriptor.tool, ev, {
      oneShot: descriptor.mode === 'oneShot',
    }))
  } catch (error) {
    resetToolState(store, descriptor.tool)
    throw error
  }
  if (completed) switchTool(store, null)
}

export function cancelActiveTool(store: JotaiStore, reason: CancelReason): boolean {
  const descriptor = activeToolDescriptor(store.get)
  if (!descriptor || !isDescriptorBusy(store.get, descriptor)) return false
  sendToTool(store, descriptor, { type: 'cancel', reason })
  return true
}

export function switchTool(store: JotaiStore, id: ActiveToolId): void {
  cancelActiveTool(store, 'deactivate')
  store.set(activeToolAtom, id)
}

export const canvasCursorAtom = atom((get) => {
  const descriptor = activeToolDescriptor(get)
  return descriptor ? descriptor.tool.cursor(get(toolStateAtom(descriptor.tool))) : undefined
})
