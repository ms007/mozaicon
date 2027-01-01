import { fitShapeToBox } from '@/lib/geometry/fitShapeToBox'
import { quantizeRect } from '@/lib/geometry/quantize'
import type { Rect } from '@/lib/geometry/rect'
import { replaceShapes } from '@/lib/geometry/replaceShapes'
import type { Shape } from '@/types/shapes'

import { createCommand } from './createCommand'

export type SetBboxPayload = Record<string, Rect>

export const setBboxCommand = createCommand<SetBboxPayload>('Set geometry', (icon, targetById) => {
  const fitted: Record<string, Shape> = {}
  for (const shape of icon.shapes) {
    const target = targetById[shape.id] as Rect | undefined
    if (target) fitted[shape.id] = fitShapeToBox(shape, quantizeRect(target))
  }
  return { icon: replaceShapes(icon, fitted) }
})
