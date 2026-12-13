import type { createStore } from 'jotai'

import { activeToolDescriptor, sendToTool, switchTool } from '@/features/canvas/input/activeTool'
import { sendToolEvent, toolStateAtom } from '@/features/canvas/input/applyTransition'
import type {
  CancelReason,
  CanvasEvent,
  Hit,
  KeyInput,
  PointerInfo,
} from '@/features/canvas/input/events'
import type { Modifiers } from '@/features/canvas/input/events'
import type { Tool, ToolId } from '@/features/toolbar/tools/types'

type Store = ReturnType<typeof createStore>

export const NO_MODS: Modifiers = { shift: false, alt: false, meta: false, ctrl: false }

type PointerOpts = { mods?: Partial<Modifiers>; pointerId?: number; screen?: [number, number] }

export function pointer(at: [number, number], opts: PointerOpts = {}): PointerInfo {
  const [x, y] = at
  const [sx, sy] = opts.screen ?? [x * 10, y * 10]
  return {
    point: { x, y },
    screen: { x: sx, y: sy },
    mods: { ...NO_MODS, ...opts.mods },
    pointerId: opts.pointerId ?? 1,
  }
}

export const EMPTY: Hit = { kind: 'empty' }

export function down(
  at: [number, number],
  opts: PointerOpts & { hit?: Hit; heldKeys?: readonly KeyInput[] } = {},
): CanvasEvent {
  return {
    type: 'down',
    hit: opts.hit ?? EMPTY,
    heldKeys: opts.heldKeys ?? [],
    ...pointer(at, opts),
  }
}

export function dragStart(
  origin: [number, number],
  at: [number, number],
  opts: PointerOpts & { hit?: Hit } = {},
): CanvasEvent {
  return {
    type: 'drag-start',
    origin: pointer(origin),
    hit: opts.hit ?? EMPTY,
    ...pointer(at, opts),
  }
}

export function drag(at: [number, number], opts: PointerOpts = {}): CanvasEvent {
  return { type: 'drag', ...pointer(at, opts) }
}

export function up(
  at: [number, number],
  opts: PointerOpts & { wasDrag?: boolean } = {},
): CanvasEvent {
  return { type: 'up', wasDrag: opts.wasDrag ?? false, ...pointer(at, opts) }
}

export function hover(at: [number, number], hit: Hit = EMPTY): CanvasEvent {
  return { type: 'hover', hit, ...pointer(at) }
}

type KeyOpts = { code?: string; mods?: Partial<Modifiers>; repeat?: boolean }

export function keyDown(key: string, opts: KeyOpts = {}): CanvasEvent {
  return {
    type: 'key-down',
    key,
    code: opts.code ?? '',
    repeat: opts.repeat ?? false,
    mods: { ...NO_MODS, ...opts.mods },
  }
}

export function keyUp(key: string, opts: KeyOpts = {}): CanvasEvent {
  return { type: 'key-up', key, code: opts.code ?? '', mods: { ...NO_MODS, ...opts.mods } }
}

export function cancel(reason: CancelReason = 'escape'): CanvasEvent {
  return { type: 'cancel', reason }
}

export function drive<S extends { s: string }>(
  tool: Tool<S>,
  store: Store,
  { oneShot = false }: { oneShot?: boolean } = {},
) {
  return {
    send: (ev: CanvasEvent) => sendToolEvent(store, tool, ev, { oneShot }),
    state: () => store.get(toolStateAtom(tool)),
  }
}

// Switches to the tool and sends each event the way the dispatcher does, so
// what the tool reaches is the active gesture.
export function driveActive(store: Store, id: ToolId) {
  switchTool(store, id)
  return {
    send: (...events: CanvasEvent[]) => {
      for (const ev of events) {
        const descriptor = activeToolDescriptor(store.get)
        if (!descriptor) throw new Error(`no active tool for ${id}`)
        sendToTool(store, descriptor, ev)
      }
    },
  }
}
