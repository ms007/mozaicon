import { match } from 'ts-pattern'

import type { Shape } from '@/types/shapes'

export function translateShape(shape: Shape, dx: number, dy: number): Shape {
  if (dx === 0 && dy === 0) return shape

  return match(shape)
    .returnType<Shape>()
    .with({ type: 'rect' }, (rect) => ({ ...rect, x: rect.x + dx, y: rect.y + dy }))
    .exhaustive()
}
