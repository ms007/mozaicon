import { match } from 'ts-pattern'

import type { Shape } from '@/types/shapes'

import type { Rect } from './rect'

export type Flip = { x: boolean; y: boolean }

// No shape type reads `flip` yet: a mirrored rect is the same rect. The first
// point-based shape adds the parameter to the implementation.
export const fitShapeToBox: (shape: Shape, to: Rect, flip?: Flip) => Shape = (shape, to) =>
  match(shape)
    .returnType<Shape>()
    .with({ type: 'rect' }, (rect) => ({
      ...rect,
      x: to.x,
      y: to.y,
      width: to.width,
      height: to.height,
    }))
    .exhaustive()
