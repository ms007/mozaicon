import { type Atom, atom } from 'jotai'

import { getToolById, type ToolDescriptor } from '@/features/toolbar/registry'
import type { Read, ToolId } from '@/features/toolbar/tools/types'
import type { JotaiStore } from '@/store/types'

import { resetToolState, sendToolEvent, toolStateAtom } from './applyTransition'
import type { CancelReason, CanvasEvent } from './events'

export type KeyEvent = Extract<CanvasEvent, { type: 'key-down' | 'key-up' }>

// Private to the dispatcher module (I10): everything else calls switchTool.
const writableActiveToolAtom = atom<ToolId>('select')
writableActiveToolAtom.debugLabel = 'activeTool'

export const activeToolAtom: Atom<ToolId> = atom((get) => get(writableActiveToolAtom))

export function activeToolDescriptor(read: Read): ToolDescriptor | undefined {
  return getToolById(read(activeToolAtom))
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

// Router step 2 (docs/tools.md § Keyboard Router). A key-down goes to a tool that
// captures it, a key-up only to a busy one. True when the tool took the key: it
// changed state or stays busy, so the key goes no further.
export function sendKeyToActiveTool(store: JotaiStore, ev: KeyEvent): boolean {
  const descriptor = activeToolDescriptor(store.get)
  if (!descriptor) return false
  const stateAtom = toolStateAtom(descriptor.tool)
  const before = store.get(stateAtom)
  if (!descriptor.tool.capturesKey(before, ev)) return false
  if (ev.type === 'key-up' && !descriptor.tool.isBusy(before)) return false
  sendToTool(store, descriptor, ev)
  return store.get(stateAtom) !== before || isDescriptorBusy(store.get, descriptor)
}

export function switchTool(store: JotaiStore, id: ToolId): void {
  cancelActiveTool(store, 'deactivate')
  // The outgoing tool is idle now; its initial state drops what idle still
  // holds (a hover), so switching back shows no stale highlight.
  const outgoing = activeToolDescriptor(store.get)
  if (outgoing && outgoing.id !== id) resetToolState(store, outgoing.tool)
  store.set(writableActiveToolAtom, id)
}

export const canvasCursorAtom = atom((get) => {
  const descriptor = activeToolDescriptor(get)
  return descriptor ? descriptor.tool.cursor(get(toolStateAtom(descriptor.tool))) : undefined
})

// The Hover Highlight's canvas half: the hovered shape a tool keeps in `idle`,
// or the pressed shape until the press selects or moves it, so the highlight
// does not flicker between hover and selection. Drag tools have neither.
export const canvasHoverAtom = atom((get) => {
  const descriptor = activeToolDescriptor(get)
  if (!descriptor) return null
  const state = get(toolStateAtom(descriptor.tool))
  if (state.s === 'pressing-shape' && 'id' in state) {
    return typeof state.id === 'string' ? state.id : null
  }
  if (state.s !== 'idle' || !('hover' in state)) return null
  return typeof state.hover === 'string' ? state.hover : null
})
