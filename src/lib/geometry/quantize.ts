import { match } from 'ts-pattern'

import { quantize } from '@/lib/util/number'
import type { RectShape, Shape } from '@/types/shapes'

import type { Rect } from './rect'

export function quantizeRect(rect: Rect): Rect {
  return {
    x: quantize(rect.x),
    y: quantize(rect.y),
    width: quantize(rect.width),
    height: quantize(rect.height),
  }
}

export function quantizeRectShape(rect: RectShape): RectShape {
  return {
    ...rect,
    x: quantize(rect.x),
    y: quantize(rect.y),
    width: quantize(rect.width),
    height: quantize(rect.height),
  }
}

export function quantizeShape(shape: Shape): Shape {
  return match(shape).returnType<Shape>().with({ type: 'rect' }, quantizeRectShape).exhaustive()
}
