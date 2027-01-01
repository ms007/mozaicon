import { fitShapeToBox } from '@/lib/geometry/fitShapeToBox'
import { quantizeRect, quantizeShape } from '@/lib/geometry/quantize'
import type { Rect } from '@/lib/geometry/rect'
import { shapeEqual } from '@/lib/geometry/shapeEqual'

import { createCommand } from './createCommand'

export type SetBboxPayload = Record<string, Rect>

export const setBboxCommand = createCommand<SetBboxPayload>('Set geometry', (doc, targetById) => {
  const nextShapes = doc.shapes.map((shape) => {
    const target = targetById[shape.id] as Rect | undefined
    if (!target) return shape
    const fitted = quantizeShape(fitShapeToBox(shape, quantizeRect(target)))
    return shapeEqual(shape, fitted) ? shape : fitted
  })

  const changed = nextShapes.some((s, i) => s !== doc.shapes[i])
  if (!changed) return {}
  return { icon: { ...doc, shapes: nextShapes } }
})
