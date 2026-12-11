import { match } from 'ts-pattern'

import type { Rect } from '@/lib/geometry/rect'
import { unionRects } from '@/lib/geometry/rect'
import type { Shape } from '@/types/shapes'

import { bboxOfRect } from './rect'

export function bboxOf(shape: Shape): Rect {
  return match(shape).with({ type: 'rect' }, bboxOfRect).exhaustive()
}

export function bboxOfMany(shapes: readonly Shape[]): Rect | null {
  return unionRects(shapes.map(bboxOf))
}
