import type { Vec2 } from './vec2'

export function snapToGrid(value: number): number {
  return Math.round(value) + 0
}

export function snapPoint(point: Vec2): Vec2 {
  return { x: snapToGrid(point.x), y: snapToGrid(point.y) }
}

export function snapDragPoint(reference: Vec2, origin: Vec2, current: Vec2): Vec2 {
  const axis = (ref: number, from: number, to: number) =>
    from + snapToGrid(ref + to - from) - ref + 0
  return { x: axis(reference.x, origin.x, current.x), y: axis(reference.y, origin.y, current.y) }
}
