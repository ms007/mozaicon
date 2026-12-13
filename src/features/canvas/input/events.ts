import type { HandlePosition } from '@/features/canvas/resizeGeometry'
import type { Vec2 } from '@/lib/geometry/vec2'

export type Modifiers = {
  shift: boolean
  alt: boolean
  meta: boolean
  ctrl: boolean
}

export type Hit =
  | { kind: 'empty' }
  | { kind: 'shape'; id: string }
  | { kind: 'handle'; position: HandlePosition }

export type PointerInfo = {
  point: Vec2
  screen: Vec2
  mods: Modifiers
  pointerId: number
}

// `code` is the physical key: on macOS, Option turns `key` into another character.
export type KeyInput = { key: string; code: string; mods: Modifiers }

export type CancelReason = 'escape' | 'pointercancel' | 'deactivate' | 'blur'

export type CanvasEvent =
  | ({ type: 'down'; hit: Hit; heldKeys: readonly KeyInput[] } & PointerInfo)
  | ({ type: 'drag-start'; origin: PointerInfo; hit: Hit } & PointerInfo)
  | ({ type: 'drag' } & PointerInfo)
  | ({ type: 'up'; wasDrag: boolean } & PointerInfo)
  | ({ type: 'hover'; hit: Hit } & PointerInfo)
  | { type: 'leave' }
  | ({ type: 'key-down'; repeat: boolean } & KeyInput)
  | ({ type: 'key-up' } & KeyInput)
  | { type: 'cancel'; reason: CancelReason }

export function pointerInfo({ point, screen, mods, pointerId }: PointerInfo): PointerInfo {
  return { point, screen, mods, pointerId }
}
