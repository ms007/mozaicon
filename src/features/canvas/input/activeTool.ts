import { type Atom, atom } from 'jotai'
import { match, P } from 'ts-pattern'

import { getToolById, type ToolDescriptor } from '@/features/toolbar/registry'
import type { JotaiStore } from '@/features/toolbar/tools/registry'
import type { Read, ToolId } from '@/features/toolbar/tools/types'

import { resetToolState, sendToolEvent, toolStateAtom } from './applyTransition'
import type { CancelReason, CanvasEvent, Hit } from './events'

// Private to the dispatcher module (I10): everything else calls switchTool.
const writableActiveToolAtom = atom<ToolId>('select')
writableActiveToolAtom.debugLabel = 'activeTool'

export const activeToolAtom: Atom<ToolId> = atom((get) => get(writableActiveToolAtom))

export function activeToolDescriptor(read: Read): ToolDescriptor | undefined {
  return getToolById(read(activeToolAtom))
}

// Migration seam (spec §5.11): a press the dispatcher owns never reaches the
// old pointer hooks. Each Select slice widens it; the resize slice deletes it.
export function owns(toolId: ToolId, hit: Hit): boolean {
  return match(hit)
    .with({ kind: P.union('empty', 'shape') }, () => true)
    .with({ kind: 'handle' }, () => toolId === 'rect')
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
  if (completed) switchTool(store, 'select')
}

export function cancelActiveTool(store: JotaiStore, reason: CancelReason): boolean {
  const descriptor = activeToolDescriptor(store.get)
  if (!descriptor || !isDescriptorBusy(store.get, descriptor)) return false
  sendToTool(store, descriptor, { type: 'cancel', reason })
  return true
}

export function switchTool(store: JotaiStore, id: ToolId): void {
  cancelActiveTool(store, 'deactivate')
  store.set(writableActiveToolAtom, id)
}

export const canvasCursorAtom = atom((get) => {
  const descriptor = activeToolDescriptor(get)
  return descriptor ? descriptor.tool.cursor(get(toolStateAtom(descriptor.tool))) : undefined
})
