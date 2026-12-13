import { match } from 'ts-pattern'

import { quantizeRect } from '@/lib/geometry/quantize'
import type { Rect } from '@/lib/geometry/rect'
import { scaleShape } from '@/lib/geometry/scale'
import { snapDragPoint } from '@/lib/geometry/snap'
import type { Vec2 } from '@/lib/geometry/vec2'
import { bboxOf } from '@/lib/svg/bbox'
import { roundToPrecision } from '@/lib/util/number'
import type { Shape } from '@/types/shapes'

export type HandlePosition = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w'

export function anchorForHandle(handle: HandlePosition, bbox: Rect): Vec2 {
  const { x, y, width, height } = bbox
  return match(handle)
    .returnType<Vec2>()
    .with('nw', () => ({ x: x + width, y: y + height }))
    .with('n', () => ({ x: x + width / 2, y: y + height }))
    .with('ne', () => ({ x, y: y + height }))
    .with('e', () => ({ x, y: y + height / 2 }))
    .with('se', () => ({ x, y }))
    .with('s', () => ({ x: x + width / 2, y }))
    .with('sw', () => ({ x: x + width, y }))
    .with('w', () => ({ x: x + width, y: y + height / 2 }))
    .exhaustive()
}

export function bboxCenter(bbox: Rect): Vec2 {
  return { x: bbox.x + bbox.width / 2, y: bbox.y + bbox.height / 2 }
}

export function isCornerHandle(handle: HandlePosition): boolean {
  return handle === 'nw' || handle === 'ne' || handle === 'se' || handle === 'sw'
}

export function scaleFactors(
  handle: HandlePosition,
  startPoint: Vec2,
  currentPoint: Vec2,
  bbox: Rect,
  useCenter = false,
): { sx: number; sy: number } {
  const dx = currentPoint.x - startPoint.x
  const dy = currentPoint.y - startPoint.y

  let sx = 1
  let sy = 1

  const isHorizontal = handle === 'e' || handle === 'w'
  const isVertical = handle === 'n' || handle === 's'

  const effWidth = useCenter ? bbox.width / 2 : bbox.width
  const effHeight = useCenter ? bbox.height / 2 : bbox.height

  if (!isVertical && effWidth !== 0) {
    const sign = handle === 'nw' || handle === 'w' || handle === 'sw' ? -1 : 1
    sx = (effWidth + sign * dx) / effWidth
  }

  if (!isHorizontal && effHeight !== 0) {
    const sign = handle === 'nw' || handle === 'n' || handle === 'ne' ? -1 : 1
    sy = (effHeight + sign * dy) / effHeight
  }

  return { sx, sy }
}

type Modifiers = { shift: boolean; alt: boolean }
type Scale = { sx: number; sy: number }

// The one place of the minimum, so it can go once zero-size shapes are shown.
export const MIN_SNAPPED_SIZE = 1

const sign = (value: number) => (value < 0 ? -1 : 1)

export function handlePoint(handle: HandlePosition, bbox: Rect): Vec2 {
  const center = bboxCenter(bbox)
  const anchor = anchorForHandle(handle, bbox)
  return { x: 2 * center.x - anchor.x, y: 2 * center.y - anchor.y }
}

function proportional({ sx, sy }: Scale): Scale {
  const absMax = Math.max(Math.abs(sx), Math.abs(sy))
  return { sx: sign(sx) * absMax, sy: sign(sy) * absMax }
}

// One axis the handle changes: the fixed edge (or centre), the distance to the
// dragged edge at scale 1 and the side the dragged edge lies on.
type Axis = { fixed: number; reach: number; dir: 1 | -1 }

function axesOf(handle: HandlePosition, bbox: Rect, anchor: Vec2, useCenter: boolean) {
  const reach = (size: number) => (useCenter ? size / 2 : size)
  const axis = (fixed: number, size: number, dir: 1 | -1, changes: boolean): Axis | null =>
    changes && size !== 0 ? { fixed, reach: reach(size), dir } : null
  const vertical = handle === 'n' || handle === 's'
  const horizontal = handle === 'e' || handle === 'w'
  return {
    x: axis(anchor.x, bbox.width, handle.includes('w') ? -1 : 1, !vertical),
    y: axis(anchor.y, bbox.height, handle.includes('n') ? -1 : 1, !horizontal),
  }
}

const cleanDrift = (value: number) => roundToPrecision(value, 9)

// Below the minimum scale the dragged edge takes the nearest grid position
// that reaches it, on the side of the fixed edge the raw pointer is on.
function atLeast(axis: Axis | null, snapped: number, raw: number, minScale: number): number {
  if (axis === null || Math.abs(snapped) >= cleanDrift(minScale)) return snapped
  const minDistance = axis.reach * minScale
  const edge =
    sign(raw) * axis.dir > 0
      ? Math.ceil(cleanDrift(axis.fixed + minDistance))
      : Math.floor(cleanDrift(axis.fixed - minDistance))
  return (edge - axis.fixed) / (axis.dir * axis.reach)
}

type ScaleInput = {
  handle: HandlePosition
  start: Vec2
  current: Vec2
  bbox: Rect
  anchor: Vec2
  modifiers: Modifiers
}

// The dragged edge lands on the grid; Shift's dominant axis is chosen on the raw values.
function snappedScale({ handle, start, current, bbox, anchor, modifiers }: ScaleInput): Scale {
  const useCenter = modifiers.alt
  const raw = scaleFactors(handle, start, current, bbox, useCenter)
  const pointer = snapDragPoint(handlePoint(handle, bbox), start, current)
  const snapped = scaleFactors(handle, start, pointer, bbox, useCenter)
  const axes = axesOf(handle, bbox, anchor, useCenter)
  if (!(modifiers.shift && isCornerHandle(handle))) {
    const minScale = (size: number) => MIN_SNAPPED_SIZE / size
    return {
      sx: atLeast(axes.x, snapped.sx, raw.sx, minScale(bbox.width)),
      sy: atLeast(axes.y, snapped.sy, raw.sy, minScale(bbox.height)),
    }
  }
  const minScale = Math.min(1, MIN_SNAPPED_SIZE / Math.min(bbox.width, bbox.height))
  const xDominant = Math.abs(raw.sx) >= Math.abs(raw.sy)
  if (xDominant ? axes.x === null : axes.y === null) return proportional(raw)
  const scale = xDominant
    ? atLeast(axes.x, snapped.sx, raw.sx, minScale)
    : atLeast(axes.y, snapped.sy, raw.sy, minScale)
  const other = Math.abs(scale) * sign(xDominant ? raw.sy : raw.sx)
  return xDominant ? { sx: scale, sy: other } : { sx: other, sy: scale }
}

function freeScale({ handle, start, current, bbox, modifiers }: ScaleInput): Scale {
  const raw = scaleFactors(handle, start, current, bbox, modifiers.alt)
  return modifiers.shift && isCornerHandle(handle) ? proportional(raw) : raw
}

export function computeResizeDraft(
  handle: HandlePosition,
  startPoint: Vec2,
  currentPoint: Vec2,
  startBbox: Rect,
  cornerAnchor: Vec2,
  shapes: readonly Shape[],
  modifiers: Modifiers,
  snap = false,
): Record<string, Rect> {
  const anchor = modifiers.alt ? bboxCenter(startBbox) : cornerAnchor
  const input = {
    handle,
    start: startPoint,
    current: currentPoint,
    bbox: startBbox,
    anchor,
    modifiers,
  }
  const { sx, sy } = snap ? snappedScale(input) : freeScale(input)

  const draft: Record<string, Rect> = {}
  for (const shape of shapes) {
    const scaled = scaleShape(shape, anchor, sx, sy)
    draft[shape.id] = quantizeRect(bboxOf(scaled))
  }
  return draft
}
