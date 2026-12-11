import type { HandlePosition } from '@/features/canvas/resizeGeometry'

import type { Hit } from './events'

const HANDLE_POSITIONS: readonly HandlePosition[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']

const EMPTY: Hit = { kind: 'empty' }

function isHandlePosition(value: string | null): value is HandlePosition {
  return HANDLE_POSITIONS.some((pos) => pos === value)
}

export function isCanvasTarget(
  target: EventTarget | null,
  artboard: Element,
  svg: Element | null,
): target is Element {
  if (!(target instanceof Element)) return false
  return target === artboard || svg?.contains(target) === true
}

export function hitTest(target: Element): Hit {
  const el = target.closest('[data-hit]')
  if (!el) return EMPTY
  const kind = el.getAttribute('data-hit')
  if (kind === 'shape') {
    const id = el.getAttribute('data-id')
    return id ? { kind: 'shape', id } : EMPTY
  }
  if (kind === 'handle') {
    const position = el.getAttribute('data-handle-hit')
    return isHandlePosition(position) ? { kind: 'handle', position } : EMPTY
  }
  return EMPTY
}
