import type { Vec2 } from './vec2'

export function snapToGrid(value: number): number {
  return Math.round(value) + 0
}

export function snapPoint(point: Vec2): Vec2 {
  return { x: snapToGrid(point.x), y: snapToGrid(point.y) }
}
