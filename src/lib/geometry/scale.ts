import { match } from 'ts-pattern'

import type { Shape } from '@/types/shapes'

import type { Vec2 } from './vec2'

export function scaleShape(shape: Shape, anchor: Vec2, sx: number, sy: number): Shape {
  if (sx === 1 && sy === 1) return shape

  return match(shape)
    .returnType<Shape>()
    .with({ type: 'rect' }, (rect) => {
      const newX = anchor.x + (rect.x - anchor.x) * sx
      const newY = anchor.y + (rect.y - anchor.y) * sy
      const newWidth = rect.width * Math.abs(sx)
      const newHeight = rect.height * Math.abs(sy)

      const x = sx < 0 ? newX - newWidth : newX
      const y = sy < 0 ? newY - newHeight : newY

      return { ...rect, x, y, width: newWidth, height: newHeight }
    })
    .exhaustive()
}
